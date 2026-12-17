// Shared helpers for M.Lyyn Netlify functions (pricing + private file delivery).
// Lives in a sub-folder so Netlify does not publish it as its own endpoint.

const PUBLIC_BUCKET = "mlyyn-files";
const PRIVATE_BUCKET = "mlyyn-private";

function env() {
  return {
    url: (process.env.SUPABASE_URL || "").replace(/\/$/, ""),
    key: process.env.SUPABASE_SERVICE_KEY || ""
  };
}

function sbHeaders() {
  const { key } = env();
  return { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` };
}

// ---------- Private file references ----------
// A private file is stored in the DB as a normal-looking https URL:
//   <SUPABASE_URL>/storage/v1/object/authenticated/mlyyn-private/<key>
// That URL does NOT work for visitors (bucket is private) - only the server can sign it.
function privateRefFromKey(key) {
  return `${env().url}/storage/v1/object/authenticated/${PRIVATE_BUCKET}/${key}`;
}

function parsePrivateKey(url) {
  const marker = `/storage/v1/object/authenticated/${PRIVATE_BUCKET}/`;
  const i = String(url || "").indexOf(marker);
  return i === -1 ? null : decodeURIComponent(String(url).slice(i + marker.length).split("?")[0]);
}

function parseOldPublicKey(url) {
  const marker = `/storage/v1/object/public/${PUBLIC_BUCKET}/`;
  const i = String(url || "").indexOf(marker);
  return i === -1 ? null : decodeURIComponent(String(url).slice(i + marker.length).split("?")[0]);
}

async function ensurePrivateBucket() {
  const { url } = env();
  const res = await fetch(`${url}/storage/v1/bucket`, {
    method: "POST",
    headers: sbHeaders(),
    body: JSON.stringify({ id: PRIVATE_BUCKET, name: PRIVATE_BUCKET, public: false })
  });
  if (!res.ok) {
    // Already exists -> make sure it is private
    await fetch(`${url}/storage/v1/bucket/${PRIVATE_BUCKET}`, {
      method: "PUT",
      headers: sbHeaders(),
      body: JSON.stringify({ public: false })
    });
  }
}

// Turn a stored file reference into a link the buyer can open.
// Private files -> temporary signed URL. Other links (e.g. Google Drive) are returned unchanged.
async function toDownloadUrl(stored, expiresInSeconds) {
  const key = parsePrivateKey(stored);
  if (!key) return stored;
  const { url } = env();
  // Ask Supabase to send the file as a download (Content-Disposition: attachment) with a clean file name.
  const fileName = key.split("/").pop().replace(/^\d+_/, "") || "file.pdf";
  const res = await fetch(
    `${url}/storage/v1/object/sign/${PRIVATE_BUCKET}/${key.split("/").map(encodeURIComponent).join("/")}`,
    { method: "POST", headers: sbHeaders(), body: JSON.stringify({ expiresIn: expiresInSeconds }) }
  );
  if (!res.ok) throw new Error("sign_failed");
  const data = await res.json();
  const rel = data.signedURL || data.signedUrl || "";
  if (!rel) throw new Error("sign_failed");
  const full = rel.startsWith("http") ? rel : `${url}/storage/v1${rel.startsWith("/") ? "" : "/"}${rel}`;
  return `${full}${full.includes("?") ? "&" : "?"}download=${encodeURIComponent(fileName)}`;
}

// ---------- Store data ----------
async function loadStore() {
  const { url } = env();
  const res = await fetch(`${url}/rest/v1/planners?select=id,data`, { headers: sbHeaders() });
  if (!res.ok) throw new Error("db_failed");
  const rows = await res.json();
  const planners = new Map();
  let config = {};
  for (const row of rows) {
    if (row.id === "__site_config__") config = (row.data && row.data.config) || {};
    else if (String(row.id).startsWith("__")) continue; // videos, reviews, other internal rows
    else if (row.data && !row.data.deleted) planners.set(row.id, row.data);
  }
  return { planners, config, rows };
}

function effectivePrice(p) {
  if (p.promoPrice !== undefined && p.promoPrice !== null && p.promoPrice !== "" &&
      Number(p.promoPrice) >= 0 && Number(p.promoPrice) < Number(p.price)) {
    return Number(p.promoPrice);
  }
  return Number(p.price) || 0;
}

function activePromos(config) {
  if (Array.isArray(config.promosList) && config.promosList.length) return config.promosList;
  const list = [];
  const pr = config.promos || {};
  if (pr.buyXGetYEnabled) list.push({ id: "legacy_bogo", type: "bogo", buyX: pr.buyX || 2, getY: pr.getY || 1, targetIds: [] });
  if (pr.bundlePctEnabled) list.push({ id: "legacy_pct", type: "pct", buyX: pr.bundleMinQty || 2, discountPct: pr.bundlePct || 15, targetIds: [] });
  return list;
}

function titleOf(t) {
  return (t && (t.en || t.ar)) || "Item";
}

// Same maths as the storefront, but using prices read from the database - never from the browser.
// cart = [{ kind: "item"|"multi"|"promo", id, variantIdx, promoId, qty }]
function priceCart(cart, planners, config) {
  if (!Array.isArray(cart) || !cart.length || cart.length > 30) throw new Error("Cart is empty or too large.");
  const promos = activePromos(config);
  const lines = [];
  const expanded = [];
  let subtotal = 0;

  for (const c of cart) {
    const qty = Math.min(20, Math.max(1, Math.floor(Number(c.qty) || 1)));
    let title, price, stored, targetId;

    if (c.kind === "promo") {
      const pr = promos.find((x) => x.id === c.promoId && x.type === "bundle");
      if (!pr) throw new Error("A promotion in your cart is no longer available.");
      const items = (pr.bundleItems || []).map((bi) => ({ ...bi, product: planners.get(bi.id) })).filter((bi) => bi.product);
      if (!items.length) throw new Error("A promotion in your cart is no longer available.");
      const paidSum = items.reduce((s, bi) => s + (bi.isFree ? 0 : (Number(bi.product.price) || 0)), 0);
      price = (pr.totalPrice !== undefined && pr.totalPrice !== null && pr.totalPrice !== "") ? Number(pr.totalPrice) : paidSum;
      stored = items.map((bi) => bi.product.driveUrl || "").filter(Boolean);
      title = titleOf(pr.title) + ": " + items.map((bi) => titleOf(bi.product.title)).join(" + ");
      targetId = pr.id;
    } else {
      const p = planners.get(String(c.id));
      if (!p) throw new Error("A product in your cart is no longer available.");
      const variants = Array.isArray(p.variants) ? p.variants : [];
      if (c.kind === "multi") {
        if (variants.length < 2 || p.multiModelPrice === undefined || p.multiModelPrice === null || p.multiModelPrice === "") {
          throw new Error("A bundle in your cart is no longer available.");
        }
        const need = Number(p.multiModelQty) || 2;
        price = Number(p.multiModelPrice);
        stored = variants.slice(0, need).map((v) => v.driveUrl || p.driveUrl || "").filter(Boolean);
        title = titleOf(p.title) + ` (${need} Models)`;
      } else {
        const vIdx = c.variantIdx === null || c.variantIdx === undefined ? null : Number(c.variantIdx);
        const v = vIdx !== null && variants[vIdx] ? variants[vIdx] : null;
        price = effectivePrice(p);
        stored = [(v && v.driveUrl) ? v.driveUrl : (p.driveUrl || "")].filter(Boolean);
        title = titleOf(p.title) + (v ? ` (${titleOf(v.name)})` : "");
      }
      targetId = p.id;
    }

    if (!Number.isFinite(price) || price < 0) throw new Error("Invalid price.");
    subtotal += price * qty;
    for (let i = 0; i < qty; i++) expanded.push({ id: targetId, price });
    lines.push({ title, stored });
  }

  let discount = 0;
  for (const pr of promos) {
    const targets = (Array.isArray(pr.targetIds) && pr.targetIds.length)
      ? expanded.filter((x) => pr.targetIds.includes(x.id)) : expanded;
    if (pr.type === "bogo") {
      const bx = Math.max(1, Number(pr.buyX) || 2);
      const gy = Math.max(1, Number(pr.getY) || 1);
      const freeCount = Math.floor(targets.length / (bx + gy)) * gy;
      if (freeCount > 0) {
        const sorted = targets.map((x) => x.price).sort((a, b) => a - b);
        discount += sorted.slice(0, freeCount).reduce((s, x) => s + x, 0);
      }
    } else if (pr.type === "pct") {
      const minQ = Math.max(2, Number(pr.buyX) || 2);
      if (targets.length >= minQ) {
        const pct = Math.min(90, Math.max(1, Number(pr.discountPct) || 15));
        discount += Math.round((targets.reduce((s, x) => s + x.price, 0) * pct) / 100);
      }
    }
  }
  discount = Math.min(subtotal, discount);
  return { lines, subtotal, discount, finalTotal: Math.max(0, subtotal - discount) };
}

module.exports = {
  PUBLIC_BUCKET, PRIVATE_BUCKET, env, sbHeaders, privateRefFromKey, parsePrivateKey,
  parseOldPublicKey, ensurePrivateBucket, toDownloadUrl, loadStore, effectivePrice, priceCart
};
