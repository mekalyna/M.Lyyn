const shared = require("./lib/shared");

// Public visitors must never receive file links. Only the owner (correct PIN header) gets them.
function stripFileLinks(p) {
  const out = { ...p, hasFile: !!p.driveUrl };
  delete out.driveUrl;
  if (Array.isArray(p.variants)) {
    out.variants = p.variants.map((v) => {
      const nv = { ...v, hasFile: !!v.driveUrl };
      delete nv.driveUrl;
      return nv;
    });
  }
  return out;
}

exports.handler = async (event) => {
  const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;
  const OWNER_PIN = process.env.OWNER_PIN || "";
  const BUCKET = "mlyyn-files";

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return { statusCode: 500, body: JSON.stringify({ ok: false, reason: "Supabase keys missing" }) };
  }

  const headers = {
    "Content-Type": "application/json",
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`
  };

  try {
    if (event.httpMethod === "GET") {
      const isOwner = !!OWNER_PIN && (event.headers["x-owner-pin"] || "") === OWNER_PIN;
      const [pRes, rRes] = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/planners?select=id,data`, { headers }),
        fetch(`${SUPABASE_URL}/rest/v1/reviews?select=id,planner_id,author,rating,text`, { headers })
      ]);
      const pRows = pRes.ok ? await pRes.json() : [];
      const rRows = rRes.ok ? await rRes.json() : [];

      let config = null;
      let videos = null;
      const planners = [];
      const storedReviews = [];

      if (Array.isArray(pRows)) {
        for (const row of pRows) {
          if (row.id === "__site_config__") {
            config = row.data && row.data.config ? row.data.config : null;
          } else if (row.id === "__videos__") {
            videos = row.data && Array.isArray(row.data.videos) ? row.data.videos : [];
          } else if (String(row.id).startsWith("__reviews__")) {
            const list = row.data && Array.isArray(row.data.reviews) ? row.data.reviews : [];
            list.forEach((r) => storedReviews.push(r));
          } else if (row.data) {
            planners.push(isOwner ? row.data : stripFileLinks(row.data));
          }
        }
      }

      return {
        statusCode: 200,
        body: JSON.stringify({
          ok: true,
          planners,
          reviews: [...storedReviews, ...(Array.isArray(rRows) ? rRows : [])],
          config,
          videos
        })
      };
    }

    if (event.httpMethod === "POST") {
      const body = JSON.parse(event.body || "{}");

      if (body.action === "add_review" && body.review) {
        const r = body.review;
        const author = String(r.author || "").trim().slice(0, 80);
        if (!author) {
          return { statusCode: 400, body: JSON.stringify({ ok: false, reason: "Name is required" }) };
        }
        const plannerId = String(r.planner_id || "").slice(0, 80);
        if (!plannerId) {
          return { statusCode: 400, body: JSON.stringify({ ok: false, reason: "Missing product" }) };
        }
        const review = {
          id: String(r.id || ("r_" + Date.now())).slice(0, 60),
          planner_id: plannerId,
          author,
          rating: Math.min(5, Math.max(1, Number(r.rating) || 5)),
          text: String(r.text || "").slice(0, 1000)
        };
        // Reviews live in the same table as products/config, one row per product.
        const rowId = "__reviews__" + plannerId;
        const getRes = await fetch(`${SUPABASE_URL}/rest/v1/planners?id=eq.${encodeURIComponent(rowId)}&select=data`, { headers });
        const rows = getRes.ok ? await getRes.json() : [];
        const existing = rows[0] && rows[0].data && Array.isArray(rows[0].data.reviews) ? rows[0].data.reviews : [];
        const next = [review, ...existing].slice(0, 300);
        const res = await fetch(`${SUPABASE_URL}/rest/v1/planners?on_conflict=id`, {
          method: "POST",
          headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ id: rowId, data: { id: rowId, deleted: false, reviews: next } })
        });
        if (!res.ok) {
          const errText = (await res.text()).slice(0, 200);
          return { statusCode: 500, body: JSON.stringify({ ok: false, reason: errText || "Could not save feedback" }) };
        }
        return { statusCode: 200, body: JSON.stringify({ ok: true }) };
      }

      if (!OWNER_PIN) {
        return { statusCode: 500, body: JSON.stringify({ ok: false, reason: "OWNER_PIN is not set in Netlify Environment Variables." }) };
      }

      if (body.pin !== OWNER_PIN) {
        return { statusCode: 403, body: JSON.stringify({ ok: false, reason: "Invalid Owner PIN" }) };
      }

      if (body.action === "check_pin") {
        return { statusCode: 200, body: JSON.stringify({ ok: true }) };
      }

      if (body.action === "save_planner" && body.planner) {
        const p = body.planner;
        const res = await fetch(`${SUPABASE_URL}/rest/v1/planners?on_conflict=id`, {
          method: "POST",
          headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ id: String(p.id), data: p })
        });
        return { statusCode: res.ok ? 200 : 500, body: JSON.stringify({ ok: res.ok }) };
      }

      if (body.action === "delete_planner" && body.id) {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/planners?on_conflict=id`, {
          method: "POST",
          headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ id: String(body.id), data: { id: String(body.id), deleted: true } })
        });
        return { statusCode: res.ok ? 200 : 500, body: JSON.stringify({ ok: res.ok }) };
      }

      if (body.action === "delete_review" && body.id) {
        let ok = true;
        // New storage (inside the planners table)
        if (body.planner_id) {
          const rowId = "__reviews__" + String(body.planner_id).slice(0, 80);
          const getRes = await fetch(`${SUPABASE_URL}/rest/v1/planners?id=eq.${encodeURIComponent(rowId)}&select=data`, { headers });
          const rows = getRes.ok ? await getRes.json() : [];
          const existing = rows[0] && rows[0].data && Array.isArray(rows[0].data.reviews) ? rows[0].data.reviews : null;
          if (existing) {
            const next = existing.filter((x) => String(x.id) !== String(body.id));
            const up = await fetch(`${SUPABASE_URL}/rest/v1/planners?on_conflict=id`, {
              method: "POST",
              headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
              body: JSON.stringify({ id: rowId, data: { id: rowId, deleted: false, reviews: next } })
            });
            ok = up.ok;
          }
        }
        // Old reviews table (older comments)
        await fetch(`${SUPABASE_URL}/rest/v1/reviews?id=eq.${encodeURIComponent(body.id)}`, { method: "DELETE", headers });
        return { statusCode: ok ? 200 : 500, body: JSON.stringify({ ok }) };
      }

      if (body.action === "save_config" && body.config) {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/planners?on_conflict=id`, {
          method: "POST",
          headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({
            id: "__site_config__",
            data: { id: "__site_config__", deleted: false, config: body.config }
          })
        });
        return { statusCode: res.ok ? 200 : 500, body: JSON.stringify({ ok: res.ok }) };
      }

      if (body.action === "save_videos" && Array.isArray(body.videos)) {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/planners?on_conflict=id`, {
          method: "POST",
          headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({
            id: "__videos__",
            data: { id: "__videos__", deleted: false, videos: body.videos }
          })
        });
        return { statusCode: res.ok ? 200 : 500, body: JSON.stringify({ ok: res.ok }) };
      }

      if (body.action === "get_upload_url" && body.fileName) {
        // Product PDFs go to the PRIVATE bucket. Videos/other media stay in the public one.
        const isPrivate = body.private === true;
        const uploadBucket = isPrivate ? shared.PRIVATE_BUCKET : BUCKET;
        if (isPrivate) {
          await shared.ensurePrivateBucket();
        } else {
          const bRes = await fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
            method: "POST",
            headers,
            body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true })
          });
          if (!bRes.ok) {
            await fetch(`${SUPABASE_URL}/storage/v1/bucket/${BUCKET}`, {
              method: "PUT",
              headers,
              body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true })
            });
          }
        }

        const cleanName = String(body.fileName)
          .replace(/[^a-zA-Z0-9._-]/g, "_")
          .slice(-80);
        const objectPath = `${Date.now()}_${cleanName}`;

        const signRes = await fetch(
          `${SUPABASE_URL}/storage/v1/object/upload/sign/${uploadBucket}/${objectPath}`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({})
          }
        );

        if (!signRes.ok) {
          const errText = await signRes.text();
          return { statusCode: 500, body: JSON.stringify({ ok: false, reason: "Could not create upload URL: " + errText }) };
        }

        const signData = await signRes.json();
        const relUrl = signData.url || "";
        const signedUrl = relUrl.startsWith("http")
          ? relUrl
          : `${SUPABASE_URL}/storage/v1${relUrl.startsWith("/") ? "" : "/"}${relUrl}`;
        const publicUrl = isPrivate
          ? shared.privateRefFromKey(objectPath)
          : `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${objectPath}`;

        return {
          statusCode: 200,
          body: JSON.stringify({ ok: true, signedUrl, publicUrl })
        };
      }

      if (body.action === "migrate_private") {
        // One-time (safe to repeat): move product PDFs from the public bucket to the private one.
        await shared.ensurePrivateBucket();
        const store = await shared.loadStore();
        let moved = 0;
        const errors = [];

        const moveOne = async (oldUrl) => {
          const key = shared.parseOldPublicKey(oldUrl);
          if (!key) return oldUrl; // external link (e.g. Google Drive) or already private
          const cp = await fetch(`${SUPABASE_URL}/storage/v1/object/copy`, {
            method: "POST",
            headers,
            body: JSON.stringify({ bucketId: BUCKET, sourceKey: key, destinationBucket: shared.PRIVATE_BUCKET, destinationKey: key })
          });
          if (!cp.ok && cp.status !== 409) {
            errors.push(key + ": " + (await cp.text()).slice(0, 120));
            return oldUrl;
          }
          moved++;
          return { newUrl: shared.privateRefFromKey(key), oldKey: key };
        };

        for (const [id, data] of store.planners) {
          let changed = false;
          const oldKeys = [];
          const next = { ...data };

          if (next.driveUrl) {
            const r = await moveOne(next.driveUrl);
            if (r && r.newUrl) { next.driveUrl = r.newUrl; oldKeys.push(r.oldKey); changed = true; }
          }
          if (Array.isArray(next.variants)) {
            next.variants = [];
            for (const v of data.variants) {
              const nv = { ...v };
              if (nv.driveUrl) {
                const r = await moveOne(nv.driveUrl);
                if (r && r.newUrl) { nv.driveUrl = r.newUrl; oldKeys.push(r.oldKey); changed = true; }
              }
              next.variants.push(nv);
            }
          }

          if (changed) {
            const up = await fetch(`${SUPABASE_URL}/rest/v1/planners?on_conflict=id`, {
              method: "POST",
              headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
              body: JSON.stringify({ id: String(id), data: next })
            });
            if (up.ok) {
              // Only delete the public copy once the database points to the private one.
              for (const k of oldKeys) {
                await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${k.split("/").map(encodeURIComponent).join("/")}`, { method: "DELETE", headers });
              }
            } else {
              errors.push(id + ": could not save new link");
            }
          }
        }
        return { statusCode: 200, body: JSON.stringify({ ok: true, moved, errors }) };
      }

      return { statusCode: 400, body: JSON.stringify({ ok: false, reason: "Unknown action" }) };
    }

    return { statusCode: 405, body: JSON.stringify({ ok: false, reason: "Method not allowed" }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ ok: false, reason: "Server error" }) };
  }
};
