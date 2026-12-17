const { env, sbHeaders, loadStore, priceCart, toDownloadUrl } = require("./lib/shared");

// Fallback RIP (the real one is managed from Owner Mode and stored in the site config).
const DEFAULT_RIP = "00799999004395164587";

const json = (statusCode, obj) => ({ statusCode, body: JSON.stringify(obj) });
const fail = (statusCode, reason) => json(statusCode, { ok: false, reason });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return fail(405, "Method not allowed");

  try {
    const { cart, imageBase64, mimeType, email } = JSON.parse(event.body || "{}");
    const { url: SUPABASE_URL, key: SUPABASE_KEY } = env();
    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    const RESEND_API_KEY = process.env.RESEND_API_KEY;

    if (!SUPABASE_URL || !SUPABASE_KEY) return fail(500, "Server keys not configured in Netlify Environment Variables.");

    // 1. The server decides what is being bought and how much it costs.
    const store = await loadStore();
    let priced;
    try {
      priced = priceCart(cart, store.planners, store.config);
    } catch (e) {
      return fail(400, e.message || "Invalid cart.");
    }
    const total = priced.finalTotal;
    // RIP is set by the owner from the site (Owner Mode -> Save RIP). Env var / default are only fallbacks.
    const EXPECTED_RIP = String(store.config.rip || process.env.BARIDI_RIP || DEFAULT_RIP).replace(/\D/g, "");

    let txId = "";

    // 2. Paid orders need a valid, unused BaridiMob receipt.
    if (total > 0) {
      if (!imageBase64) return fail(400, "Please upload your BaridiMob receipt screenshot.");
      if (!GEMINI_API_KEY) return fail(500, "Server keys not configured in Netlify Environment Variables.");

      const prompt = `Inspect this Algerian BaridiMob payment receipt screenshot. Return ONLY valid JSON with these exact keys:
{
  "is_receipt": boolean,
  "rip": "digits only of destination RIP if shown, else empty string",
  "amount_dzd": number (total amount in DZD, 0 if not found),
  "date_iso": "YYYY-MM-DD of transaction if shown, else empty string",
  "tx_id": "unique transaction/operation reference number if shown, else empty string",
  "status_ok": boolean (true if payment succeeded/validated)
}`;

      const gemRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: mimeType || "image/jpeg", data: imageBase64 } }] }],
            generationConfig: { responseMimeType: "application/json" }
          })
        }
      );
      const gemData = await gemRes.json();
      const parsed = JSON.parse(gemData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}");

      if (!parsed.is_receipt || !parsed.status_ok) return fail(400, "Could not confirm a valid BaridiMob payment receipt.");

      if (String(parsed.rip || "").replace(/\D/g, "") !== EXPECTED_RIP) {
        return fail(400, "Destination RIP in screenshot does not match M.Lyyn RIP.");
      }

      const paid = Number(parsed.amount_dzd);
      if (!(paid >= total)) {
        return fail(400, `Paid amount (${Number.isFinite(paid) ? paid : 0} DZD) is less than the order total (${total} DZD).`);
      }

      const todayAlgiers = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Algiers" }).format(new Date());
      if (parsed.date_iso && parsed.date_iso !== todayAlgiers) {
        return fail(400, `Receipt date (${parsed.date_iso}) is not from today (${todayAlgiers}).`);
      }

      txId = String(parsed.tx_id || "").replace(/\s+/g, "").toLowerCase();
      if (!txId) return fail(400, "Transaction ID not visible in screenshot.");

      // Record the receipt so it can never be used twice.
      const sbRes = await fetch(`${SUPABASE_URL}/rest/v1/used_receipts`, {
        method: "POST",
        headers: { ...sbHeaders(), Prefer: "return=minimal" },
        body: JSON.stringify({ tx_id: txId })
      });
      if (sbRes.status === 409) return fail(400, "This receipt has already been used.");
      if (!sbRes.ok) return fail(500, "Could not verify receipt uniqueness in database.");
    }

    // 3. Build the download links on the server (private files get temporary signed links).
    let links, emailLinks;
    try {
      links = [];
      emailLinks = [];
      for (const line of priced.lines) {
        links.push({ title: line.title, urls: await Promise.all(line.stored.map((u) => toDownloadUrl(u, 60 * 60 * 24))) });
        emailLinks.push({ title: line.title, urls: await Promise.all(line.stored.map((u) => toDownloadUrl(u, 60 * 60 * 24 * 7))) });
      }
    } catch (e) {
      // Do not burn the customer's receipt if we could not deliver the files.
      if (txId) {
        await fetch(`${SUPABASE_URL}/rest/v1/used_receipts?tx_id=eq.${encodeURIComponent(txId)}`, { method: "DELETE", headers: sbHeaders() });
      }
      return fail(500, "Could not prepare your download links. Please try again.");
    }

    // 4. Optional backup email (content built only from server-side data).
    const cleanEmail = String(email || "").trim();
    if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) && RESEND_API_KEY) {
      const itemListHtml = emailLinks
        .map((it) => `<li><strong>${esc(it.title)}</strong> — ${it.urls.length
          ? it.urls.map((u, i) => `<a href="${esc(u)}">Download PDF${it.urls.length > 1 ? " #" + (i + 1) : ""}</a>`).join(" | ")
          : "Link ready in your order screen"}</li>`)
        .join("");
      try {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${RESEND_API_KEY}` },
          body: JSON.stringify({
            from: "M.Lyyn Planners <onboarding@resend.dev>",
            to: [cleanEmail],
            subject: "Your M.Lyyn 2027 Digital Files Are Ready!",
            html: `<div style="font-family:sans-serif;max-width:560px;margin:auto;padding:20px;background:#FAF6F0;color:#2C221E;border-radius:16px;">
              <h2 style="color:#B85D3B;">Thank you for your M.Lyyn order!</h2>
              <p>${txId ? `Your BaridiMob receipt (Ref: <strong>${esc(txId)}</strong>) was verified. ` : ""}Here are your download links (valid for 7 days):</p>
              <ul>${itemListHtml}</ul>
              <p style="font-size:13px;color:#6E6259;">Thank you for planning 2027 with M.Lyyn.</p>
            </div>`
          })
        });
      } catch (e) { /* email is only a backup */ }
    }

    return json(200, { ok: true, txId, total, links });
  } catch (err) {
    return fail(500, "Verification error. Please try again.");
  }
};
