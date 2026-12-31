export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  const googleApiKey = process.env.GOOGLE_API_KEY?.trim();
  const apiKey =
    geminiApiKey && geminiApiKey !== "MY_GEMINI_API_KEY" ? geminiApiKey : googleApiKey;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY or GOOGLE_API_KEY missing in Vercel" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const message = body.message || body.prompt || body.text || "";
    const history = Array.isArray(body.history) ? body.history : [];

    const contents = [
      ...history.map((h) => ({
        role: h.role === "assistant" || h.role === "model" ? "model" : "user",
        parts: [{ text: h.content || h.text || "" }],
      })),
      { role: "user", parts: [{ text: message }] },
    ];

    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: "You are AlphaNova, a friendly AI assistant. Reply in the same language as the user." }],
          },
          contents,
        }),
      }
    );

    const data = await r.json();
    if (!r.ok) {
      return res.status(r.status).json({ error: data?.error?.message || "Gemini error" });
    }

    const reply =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "No reply";
    return res.status(200).json({ reply, text: reply, response: reply });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}