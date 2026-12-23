// api/saas/tenant.js — Server-Side Authenticated Tenant Provisioning & Authorization Gate
// Verifies Supabase JWT via /auth/v1/user — NEVER trusts client-supplied userId or role.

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

export async function verifyBearerUser(authHeader, supabaseUrl, anonKey) {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token || !supabaseUrl || !anonKey) return null;
  try {
    const res = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const user = await res.json();
    return user && user.id ? user : null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const supabaseUrl = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !anonKey || !serviceKey) {
    return sendJson(res, 503, { ok: false, error: "Supabase server configuration missing." });
  }

  const user = await verifyBearerUser(req.headers["authorization"] || "", supabaseUrl, anonKey);
  if (!user) {
    return sendJson(res, 401, { ok: false, error: "Unauthorized: valid Supabase user JWT required." });
  }

  const base = supabaseUrl.replace(/\/$/, "");

  if (req.method === "GET") {
    // Return only tenants where this verified user has an ACTIVE membership
    const memRes = await fetch(
      `${base}/rest/v1/tenant_memberships?user_id=eq.${encodeURIComponent(user.id)}&status=eq.ACTIVE&select=*,tenants(*)`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } },
    );
    if (!memRes.ok) return sendJson(res, 502, { ok: false, error: "Failed to query memberships." });
    const memberships = await memRes.json();
    return sendJson(res, 200, { ok: true, userId: user.id, email: user.email, memberships });
  }

  if (req.method === "POST") {
    const body = await parseBody(req);
    const businessName = String(body.businessName || "").trim();
    const businessType = String(body.businessType || "smb").trim();
    if (!businessName) return sendJson(res, 400, { ok: false, error: "businessName is required." });

    const tenantId = `ten_${businessType}_${Date.now()}`;
    const slug = `${businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`;

    // 1. Ensure platform_users row exists (never super_admin)
    await fetch(`${base}/rest/v1/platform_users`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates",
      },
      body: JSON.stringify({
        id: user.id,
        email: user.email,
        full_name: String(body.ownerName || user.user_metadata?.full_name || ""),
        is_super_admin: false,
        status: "ACTIVE",
      }),
    });

    // 2. Create tenant
    const tenRes = await fetch(`${base}/rest/v1/tenants`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        id: tenantId,
        name: businessName,
        slug,
        industry: String(body.industry || businessType),
        status: "ACTIVE",
        plan_id: String(body.planId || "starter"),
        owner_user_id: user.id,
      }),
    });
    if (!tenRes.ok) return sendJson(res, 502, { ok: false, error: "Failed to provision tenant." });

    // 3. Create BUSINESS_OWNER membership
    await fetch(`${base}/rest/v1/tenant_memberships`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: `mem_${tenantId}_${user.id}`,
        tenant_id: tenantId,
        user_id: user.id,
        role: "BUSINESS_OWNER",
        permissions: [],
        status: "ACTIVE",
      }),
    });

    // 4. Provision initial trial subscription
    await fetch(`${base}/rest/v1/tenant_subscriptions`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: `sub_${tenantId}`,
        tenant_id: tenantId,
        plan_id: String(body.planId || "starter"),
        billing_cycle: "monthly",
        status: "TRIALING",
        provider: "razorpay",
        mode: process.env.BILLING_MODE === "live" ? "live" : "test",
        current_period_end: new Date(Date.now() + 14 * 86400000).toISOString(),
      }),
    });

    return sendJson(res, 200, { ok: true, tenantId, slug, ownerUserId: user.id });
  }

  return sendJson(res, 405, { ok: false, error: "Method not allowed." });
}
