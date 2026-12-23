// api/knowledge/embed.js — Server-Side Embedding Provider Abstraction
// Supports OpenAI (OPENAI_API_KEY) or Google Gemini (GEMINI_API_KEY).
// Never exposes provider keys to the browser.

function sendJson(res, statusCode, data) {
  if (typeof res.status === "function" && typeof res.json === "function") {
    res.status(statusCode).json(data);
  } else {
    res.statusCode = statusCode;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(data));
  }
}

async function parseBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => { try { resolve(JSON.parse(raw)); } catch { resolve({}); } });
    req.on("error", () => resolve({}));
  });
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  if (req.method !== "POST") {
    return sendJson(res, 405, { ok: false, error: "Method not allowed. Use POST." });
  }

  const body = await parseBody(req);
  const text = String(body.text || "").trim();
  if (!text) return sendJson(res, 400, { ok: false, error: "Missing 'text' for embedding." });

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (openaiKey) {
    try {
      const resp = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "text-embedding-3-small", input: text.slice(0, 8000) }),
      });
      if (resp.ok) {
        const data = await resp.json();
        const embedding = data?.data?.[0]?.embedding;
        if (Array.isArray(embedding)) {
          return sendJson(res, 200, { ok: true, configured: true, provider: "openai", dimensions: embedding.length, embedding });
        }
      }
    } catch {}
  }

  if (geminiKey) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: { parts: [{ text: text.slice(0, 8000) }] } }),
        },
      );
      if (resp.ok) {
        const data = await resp.json();
        const embedding = data?.embedding?.values;
        if (Array.isArray(embedding)) {
          return sendJson(res, 200, { ok: true, configured: true, provider: "gemini", dimensions: embedding.length, embedding });
        }
      }
    } catch {}
  }

  return sendJson(res, 200, {
    ok: false,
    configured: false,
    reason: "No embedding provider key configured (OPENAI_API_KEY or GEMINI_API_KEY). Using local deterministic fallback.",
  });
}
