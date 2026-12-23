// api/billing/webhook.js — Server-Side Razorpay / Billing Webhook Verification
// Verifies HMAC-SHA256 signature using RAZORPAY_WEBHOOK_SECRET.
// Never activates paid entitlements without cryptographic signature verification.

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

export function verifyWebhookSignature(rawBody, signature, secret) {
  if (!rawBody || !signature || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(String(signature).trim(), "hex"));
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  if (req.method !== "POST") {
    return sendJson(res, 405, { ok: false, error: "Method not allowed. Use POST." });
  }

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
