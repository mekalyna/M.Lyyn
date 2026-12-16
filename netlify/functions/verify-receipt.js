exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ ok: false, reason: "Method not allowed" }) };
  }

  try {
    const { imageBase64, mimeType, expectedAmount, expectedRip, email, items } = JSON.parse(event.body || "{}");
    if (!imageBase64 || expectedAmount === undefined || expectedAmount === null || !expectedRip) {
      return { statusCode: 400, body: JSON.stringify({ ok: false, reason: "Missing required fields." }) };
    }

    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
    const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;
    const RESEND_API_KEY = process.env.RESEND_API_KEY;

    if (!GEMINI_API_KEY || !SUPABASE_URL || !SUPABASE_KEY) {
      return { statusCode: 500, body: JSON.stringify({ ok: false, reason: "Server keys not configured in Netlify Environment Variables." }) };
    }

    // 1. Read screenshot with Gemini Vision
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
          contents: [{
            parts: [
              { text: prompt },
              { inlineData: { mimeType: mimeType || "image/jpeg", data: imageBase64 } }
            ]
          }],
          generationConfig: { responseMimeType: "application/json" }
        })
      }
    );

    const gemData = await gemRes.json();
    const rawText = gemData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const parsed = JSON.parse(rawText);

    if (!parsed.is_receipt || !parsed.status_ok) {
      return { statusCode: 400, body: JSON.stringify({ ok: false, reason: "Could not confirm a valid BaridiMob payment receipt." }) };
    }

    const cleanRip = String(parsed.rip || "").replace(/\D/g, "");
    if (cleanRip !== String(expectedRip).replace(/\D/g, "")) {
      return { statusCode: 400, body: JSON.stringify({ ok: false, reason: "Destination RIP in screenshot does not match M.Lyyn RIP." }) };
    }

    if (Number(parsed.amount_dzd) < Number(expectedAmount)) {
      return { statusCode: 400, body: JSON.stringify({ ok: false, reason: `Paid amount (${parsed.amount_dzd} DZD) is less than ${expectedAmount} DZD.` }) };
    }

    const todayAlgiers = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Algiers" }).format(new Date());
    if (parsed.date_iso && parsed.date_iso !== todayAlgiers) {
      return { statusCode: 400, body: JSON.stringify({ ok: false, reason: `Receipt date (${parsed.date_iso}) is not from today (${todayAlgiers}).` }) };
    }

    const txId = String(parsed.tx_id || "").trim();
    if (!txId) {
      return { statusCode: 400, body: JSON.stringify({ ok: false, reason: "Transaction ID not visible in screenshot." }) };
    }

    // 2. Check & record tx_id in Supabase used_receipts
    const sbRes = await fetch(`${SUPABASE_URL}/rest/v1/used_receipts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        Prefer: "return=minimal"
      },
      body: JSON.stringify({ tx_id: txId })
    });

    if (sbRes.status === 409) {
      return { statusCode: 400, body: JSON.stringify({ ok: false, reason: "This receipt has already been used." }) };
    }
    if (!sbRes.ok) {
      return { statusCode: 500, body: JSON.stringify({ ok: false, reason: "Could not verify receipt uniqueness in database." }) };
    }

    // 3. Send automatic email via Resend if email was provided
    if (email && RESEND_API_KEY) {
      const itemListHtml = (items || [])
        .map((it) => `<li><strong>${it.title}</strong> — ${it.driveUrl ? `<a href="${it.driveUrl}">Download PDF / Open Link</a>` : "Link ready in your order screen"}</li>`)
        .join("");

      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${RESEND_API_KEY}`
        },
        body: JSON.stringify({
          from: "M.Lyyn Planners <onboarding@resend.dev>",
          to: [email],
          subject: "Your M.Lyyn 2027 Digital Files Are Ready!",
          html: `<div style="font-family:sans-serif;max-width:560px;margin:auto;padding:20px;background:#FAF6F0;color:#2C221E;border-radius:16px;">
            <h2 style="color:#B85D3B;">Thank you for your M.Lyyn order!</h2>
            <p>Your BaridiMob receipt (Ref: <strong>${txId}</strong>) was verified. Here are your download links:</p>
            <ul>${itemListHtml}</ul>
            <p style="font-size:13px;color:#6E6259;">Thank you for planning 2027 with M.Lyyn.</p>
          </div>`
        })
      });
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ ok: true, txId })
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ ok: false, reason: "Verification error. Please try again." }) };
  }
};
