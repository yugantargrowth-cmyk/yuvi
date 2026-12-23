// api/billing/verify.js — Server-Side Razorpay Payment Signature Verification
// Never activates paid entitlements from unverified frontend callbacks.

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

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  if (req.method !== "POST") {
    return sendJson(res, 405, { ok: false, error: "Method not allowed. Use POST." });
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keySecret) {
    return sendJson(res, 503, { ok: false, error: "RAZORPAY_KEY_SECRET is not configured." });
  }

  const body = typeof req.body === "object" && req.body ? req.body : {};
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
