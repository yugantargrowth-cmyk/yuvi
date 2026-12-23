// api/billing/checkout.js — Razorpay Sandbox/Live Order Creation (Server-Side)
// Requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET. Fails closed if unconfigured.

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

  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    return sendJson(res, 503, {
      ok: false,
      configured: false,
      error: "Razorpay checkout unavailable: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not configured.",
    });
  }

  const isLiveKey = keyId.startsWith("rzp_live_");
  const billingMode = process.env.BILLING_MODE === "live" ? "live" : "test";
  if (isLiveKey && billingMode !== "live") {
    return sendJson(res, 403, {
      ok: false,
      error: "Safety Gate: Live Razorpay key rejected while BILLING_MODE is not 'live'.",
    });
  }

  const body = await parseBody(req);
  const amountInr = Number(body.amountInr || 0);
  const tenantId = String(body.tenantId || "").trim();
  const planId = String(body.planId || "starter").trim();
  if (!tenantId || amountInr <= 0) {
    return sendJson(res, 400, { ok: false, error: "Valid tenantId and positive amountInr required." });
  }

  try {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: Math.round(amountInr * 100),
        currency: "INR",
        receipt: `yuvi_${tenantId}_${Date.now()}`.slice(0, 40),
        notes: { tenantId, planId, mode: billingMode },
      }),
    });

    const data = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok) {
      return sendJson(res, rzpRes.status, { ok: false, error: data.error?.description || "Razorpay order creation failed." });
    }

    return sendJson(res, 200, {
      ok: true,
      configured: true,
      mode: billingMode,
      orderId: data.id,
      amountPaise: data.amount,
      currency: data.currency,
      keyId,
    });
  } catch (err) {
    return sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
  }
}
