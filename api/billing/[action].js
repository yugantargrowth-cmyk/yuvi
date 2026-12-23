// api/billing/[action].js — Unified Razorpay Billing Endpoint (/api/billing/checkout, /verify, /webhook)
// Consolidated into a single Vercel Serverless Function to stay within Vercel Hobby's 12-function limit.

import crypto from "node:crypto";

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

export function verifyRazorpayPaymentSignature(orderId, paymentId, signature, keySecret) {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(String(signature).trim(), "hex"));
  } catch {
    return false;
  }
}

export function verifyWebhookSignature(rawBody, signature, secret) {
  if (!rawBody || !signature || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(String(signature).trim(), "hex"));
  } catch {
    return false;
  }
}

export async function handleCheckout(req, res) {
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

export async function handleVerify(req, res) {
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keySecret) {
    return sendJson(res, 503, { ok: false, error: "RAZORPAY_KEY_SECRET is not configured." });
  }

  const body = await parseBody(req);
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;

  if (!verifyRazorpayPaymentSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature, keySecret)) {
    return sendJson(res, 401, { ok: false, verified: false, error: "Invalid payment signature. Entitlement NOT activated." });
  }

  return sendJson(res, 200, {
    ok: true,
    verified: true,
    paymentId: razorpay_payment_id,
    orderId: razorpay_order_id,
  });
}

export async function handleWebhook(req, res) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return sendJson(res, 503, {
      ok: false,
      error: "Billing webhook verification unavailable: RAZORPAY_WEBHOOK_SECRET not configured.",
    });
  }

  const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
  const signature = req.headers["x-razorpay-signature"] || "";

  if (!verifyWebhookSignature(rawBody, signature, webhookSecret)) {
    return sendJson(res, 401, {
      ok: false,
      error: "Invalid webhook signature. Entitlements NOT activated.",
    });
  }

  let parsed = {};
  try {
    parsed = typeof req.body === "object" && req.body ? req.body : JSON.parse(rawBody);
  } catch {
    return sendJson(res, 400, { ok: false, error: "Invalid JSON payload." });
  }

  const mode = process.env.BILLING_MODE === "live" ? "live" : "test";
  return sendJson(res, 200, {
    ok: true,
    verified: true,
    mode,
    event: parsed.event || "unknown",
  });
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  if (req.method !== "POST") {
    return sendJson(res, 405, { ok: false, error: "Method not allowed. Use POST." });
  }

  const action = String(req.query?.action || req.url?.split("?")[0]?.split("/").pop() || "").toLowerCase();
  if (action === "checkout") return handleCheckout(req, res);
  if (action === "verify") return handleVerify(req, res);
  if (action === "webhook") return handleWebhook(req, res);
  return sendJson(res, 404, { ok: false, error: `Unknown billing action '${action}'.` });
}
