// api/admin/bootstrap.js — Secure Initial Super Admin Bootstrap Endpoint
// Never hardcodes credentials. Requires server-side SUPER_ADMIN_BOOTSTRAP_SECRET.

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

  const expectedSecret = process.env.SUPER_ADMIN_BOOTSTRAP_SECRET?.trim();
  if (!expectedSecret) {
    return sendJson(res, 503, {
      ok: false,
      error: "Super Admin bootstrap is disabled: SUPER_ADMIN_BOOTSTRAP_SECRET is not configured on the server.",
    });
  }

  const authHeader = req.headers["authorization"] || "";
  const provided = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : String(req.headers["x-bootstrap-secret"] || "").trim();

  if (!provided || provided !== expectedSecret) {
    return sendJson(res, 401, {
      ok: false,
      error: "Unauthorized: Invalid Super Admin bootstrap secret.",
    });
  }

  const body = await parseBody(req);
  const email = String(body.email || process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return sendJson(res, 400, { ok: false, error: "Valid Super Admin email is required." });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    return sendJson(res, 200, {
      ok: true,
      mode: "local_verified",
      superAdminEmail: email,
      message: "Super Admin bootstrap secret verified. Configure SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY to persist in Postgres.",
    });
  }

  try {
    // Check if a SUPER_ADMIN already exists (strictly one initial platform owner)
    const checkRes = await fetch(`${supabaseUrl}/rest/v1/platform_users?is_super_admin=eq.true&select=id,email`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    });
    if (checkRes.ok) {
      const existing = await checkRes.json();
      if (Array.isArray(existing) && existing.length > 0) {
        return sendJson(res, 409, {
          ok: false,
          error: "A Super Admin account is already bootstrapped. Additional Super Admins cannot be created via bootstrap.",
        });
      }
    }

    const upsertRes = await fetch(`${supabaseUrl}/rest/v1/platform_users`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=representation",
      },
      body: JSON.stringify({
        id: `sa_${Date.now()}`,
        email,
        full_name: String(body.fullName || "Platform Owner").trim(),
        is_super_admin: true,
        status: "ACTIVE",
      }),
    });

    if (!upsertRes.ok) {
      const errText = await upsertRes.text().catch(() => "");
      return sendJson(res, 502, { ok: false, error: `Database bootstrap error: ${errText.slice(0, 200)}` });
    }

    return sendJson(res, 200, {
      ok: true,
      mode: "supabase_persisted",
      superAdminEmail: email,
    });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
  }
}
