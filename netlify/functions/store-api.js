exports.handler = async (event) => {
  const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;
  const OWNER_PIN = "0107";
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
      const [pRes, rRes] = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/planners?select=id,data`, { headers }),
        fetch(`${SUPABASE_URL}/rest/v1/reviews?select=id,planner_id,author,rating,text`, { headers })
      ]);
      const pRows = pRes.ok ? await pRes.json() : [];
      const rRows = rRes.ok ? await rRes.json() : [];

      let config = null;
      let videos = null;
      const planners = [];

      if (Array.isArray(pRows)) {
        for (const row of pRows) {
          if (row.id === "__site_config__") {
            config = row.data && row.data.config ? row.data.config : null;
          } else if (row.id === "__videos__") {
            videos = row.data && Array.isArray(row.data.videos) ? row.data.videos : [];
          } else if (row.data) {
            planners.push(row.data);
          }
        }
      }

      return {
        statusCode: 200,
        body: JSON.stringify({
          ok: true,
          planners,
          reviews: Array.isArray(rRows) ? rRows : [],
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
        const res = await fetch(`${SUPABASE_URL}/rest/v1/reviews`, {
          method: "POST",
          headers: { ...headers, Prefer: "return=minimal" },
          body: JSON.stringify({
            id: String(r.id),
            planner_id: String(r.planner_id),
            author,
            rating: Math.min(5, Math.max(1, Number(r.rating) || 5)),
            text: String(r.text || "").slice(0, 1000)
          })
        });
        return { statusCode: res.ok ? 200 : 500, body: JSON.stringify({ ok: res.ok }) };
      }

      if (body.pin !== OWNER_PIN) {
        return { statusCode: 403, body: JSON.stringify({ ok: false, reason: "Invalid Owner PIN" }) };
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
        const res = await fetch(`${SUPABASE_URL}/rest/v1/reviews?id=eq.${encodeURIComponent(body.id)}`, {
          method: "DELETE",
          headers
        });
        return { statusCode: res.ok ? 200 : 500, body: JSON.stringify({ ok: res.ok }) };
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
        // Ensure public bucket exists and is set to public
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

        const cleanName = String(body.fileName)
          .replace(/[^a-zA-Z0-9._-]/g, "_")
          .slice(-80);
        const objectPath = `${Date.now()}_${cleanName}`;

        const signRes = await fetch(
          `${SUPABASE_URL}/storage/v1/object/upload/sign/${BUCKET}/${objectPath}`,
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
        const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${objectPath}`;

        return {
          statusCode: 200,
          body: JSON.stringify({ ok: true, signedUrl, publicUrl })
        };
      }

      return { statusCode: 400, body: JSON.stringify({ ok: false, reason: "Unknown action" }) };
    }

    return { statusCode: 405, body: JSON.stringify({ ok: false, reason: "Method not allowed" }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ ok: false, reason: "Server error" }) };
  }
};
