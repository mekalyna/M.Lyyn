exports.handler = async (event) => {
  const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;
  const OWNER_PIN = "0107";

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
      return {
        statusCode: 200,
        body: JSON.stringify({
          ok: true,
          planners: Array.isArray(pRows) ? pRows.map((x) => x.data) : [],
          reviews: Array.isArray(rRows) ? rRows : []
        })
      };
    }

    if (event.httpMethod === "POST") {
      const body = JSON.parse(event.body || "{}");

      if (body.action === "add_review" && body.review) {
        const r = body.review;
        const res = await fetch(`${SUPABASE_URL}/rest/v1/reviews`, {
          method: "POST",
          headers: { ...headers, Prefer: "return=minimal" },
          body: JSON.stringify({
            id: String(r.id),
            planner_id: String(r.planner_id),
            author: String(r.author).slice(0, 80),
            rating: Number(r.rating) || 5,
            text: String(r.text).slice(0, 1000)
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

      return { statusCode: 400, body: JSON.stringify({ ok: false, reason: "Unknown action" }) };
    }

    return { statusCode: 405, body: JSON.stringify({ ok: false, reason: "Method not allowed" }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ ok: false, reason: "Server error" }) };
  }
};
