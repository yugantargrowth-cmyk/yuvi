// api/integrations/[action].js — Server-Side Encrypted Integration & Credential Hub
// Stores credentials encrypted with AES-256-GCM in Supabase `integration_connections`.
// Enforces strict RBAC (SUPER_ADMIN for platform scope; active BUSINESS_OWNER/MANAGER for tenant scope).
// Never returns decrypted secrets to the browser. Performs real provider API validation.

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

export function sanitizeIntegrationError(msg) {
  return String(msg || "Integration error")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/gsk_[A-Za-z0-9_-]+/g, "gsk_[REDACTED]")
    .replace(/AIza[A-Za-z0-9_-]+/g, "AIza[REDACTED]")
    .replace(/sk-[A-Za-z0-9_-]+/g, "sk-[REDACTED]")
    .replace(/re_[A-Za-z0-9_-]+/g, "re_[REDACTED]")
    .replace(/eyJ[A-Za-z0-9._-]+/g, "eyJ[REDACTED]")
    .slice(0, 240);
}

function deriveEncryptionKey() {
  const material =
    process.env.INTEGRATION_MASTER_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "";
  if (!material) return null;
  return crypto.createHash("sha256").update(material).digest();
}

export function encryptCredentials(credentialsObj, masterKeyOverride) {
  const key = masterKeyOverride
    ? crypto.createHash("sha256").update(masterKeyOverride).digest()
    : deriveEncryptionKey();
  if (!key) throw new Error("Server encryption key unavailable.");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify(credentialsObj);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
}

export function decryptCredentials(blob, masterKeyOverride) {
  const key = masterKeyOverride
    ? crypto.createHash("sha256").update(masterKeyOverride).digest()
    : deriveEncryptionKey();
  if (!key) throw new Error("Server encryption key unavailable.");
  const [ivB64, tagB64, ctB64] = String(blob || "").split(".");
  if (!ivB64 || !tagB64 || !ctB64) throw new Error("Corrupted credential ciphertext.");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(ctB64, "base64")), decipher.final()]).toString("utf8");
  return JSON.parse(plain);
}

function buildKeyHint(credentials) {
  const firstSecret = credentials.apiKey || credentials.keySecret || credentials.keyId || "";
  if (!firstSecret || firstSecret.length < 4) return "••••";
  return `••••${firstSecret.slice(-4)}`;
}

/**
 * Performs genuine HTTP API validation against the selected provider.
 * Never returns fake connected states.
 */
export async function validateProviderCredentials(providerId, creds) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    if (providerId === "groq") {
      const r = await fetch("https://api.groq.com/openai/v1/models", {
        headers: { Authorization: `Bearer ${creds.apiKey}` },
        signal: controller.signal,
      });
      if (!r.ok) return { ok: false, status: "error", detail: `Groq rejected key (HTTP ${r.status})` };
      return { ok: true, status: "connected", detail: "Groq API key verified." };
    }
    if (providerId === "openai") {
      const r = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${creds.apiKey}` },
        signal: controller.signal,
      });
      if (!r.ok) return { ok: false, status: "error", detail: `OpenAI rejected key (HTTP ${r.status})` };
      return { ok: true, status: "connected", detail: "OpenAI API key verified." };
    }
    if (providerId === "gemini") {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(creds.apiKey)}`,
        { signal: controller.signal },
      );
      if (!r.ok) return { ok: false, status: "error", detail: `Gemini rejected key (HTTP ${r.status})` };
      return { ok: true, status: "connected", detail: "Gemini API key verified." };
    }
    if (providerId === "resend") {
      const r = await fetch("https://api.resend.com/domains", {
        headers: { Authorization: `Bearer ${creds.apiKey}` },
        signal: controller.signal,
      });
      if (!r.ok) return { ok: false, status: "error", detail: `Resend rejected key (HTTP ${r.status})` };
      return { ok: true, status: "connected", detail: "Resend API key verified." };
    }
    if (providerId === "razorpay_tenant") {
      const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString("base64");
      const r = await fetch("https://api.razorpay.com/v1/orders?count=1", {
        headers: { Authorization: `Basic ${auth}` },
        signal: controller.signal,
      });
      if (!r.ok) return { ok: false, status: "error", detail: `Razorpay rejected keys (HTTP ${r.status})` };
      return { ok: true, status: "connected", detail: "Razorpay tenant credentials verified." };
    }
    if (providerId === "tavily") {
      const r = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: creds.apiKey, query: "health check", max_results: 1 }),
        signal: controller.signal,
      });
      if (!r.ok) return { ok: false, status: "error", detail: `Tavily rejected key (HTTP ${r.status})` };
      return { ok: true, status: "connected", detail: "Tavily API key verified." };
    }
    if (providerId === "google_places") {
      const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": creds.apiKey,
          "X-Goog-FieldMask": "places.id",
        },
        body: JSON.stringify({ textQuery: "Ahmedabad", pageSize: 1 }),
        signal: controller.signal,
      });
      if (!r.ok) return { ok: false, status: "error", detail: `Google Places rejected key (HTTP ${r.status})` };
      return { ok: true, status: "connected", detail: "Google Places API key verified." };
    }
    if (providerId === "pagespeed") {
      const r = await fetch(
        `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=https://example.com&key=${encodeURIComponent(creds.apiKey)}`,
        { signal: controller.signal },
      );
      if (!r.ok) return { ok: false, status: "error", detail: `PageSpeed rejected key (HTTP ${r.status})` };
      return { ok: true, status: "connected", detail: "PageSpeed Insights API key verified." };
    }
    if (providerId === "activepieces") {
      if (!creds.baseUrl || !/^https?:\/\//i.test(creds.baseUrl)) {
        return { ok: false, status: "error", detail: "Valid Activepieces baseUrl required." };
      }
      const r = await fetch(`${creds.baseUrl.replace(/\/$/, "")}/api/v1/health`, {
        headers: creds.apiKey ? { Authorization: `Bearer ${creds.apiKey}` } : {},
        signal: controller.signal,
      });
      if (!r.ok) return { ok: false, status: "error", detail: `Activepieces unreachable (HTTP ${r.status})` };
      return { ok: true, status: "connected", detail: "Activepieces instance verified." };
    }
    return { ok: false, status: "error", detail: `Unsupported provider '${providerId}'.` };
  } catch (err) {
    return { ok: false, status: "error", detail: sanitizeIntegrationError(err?.message || String(err)) };
  } finally {
    clearTimeout(timeout);
  }
}

async function verifyCallerScope(req, scope, tenantId, supabaseUrl, anonKey, serviceKey) {
  const authHeader = req.headers["authorization"] || "";
  if (!authHeader.startsWith("Bearer ")) {
    return { ok: false, code: 401, error: "Unauthorized: valid user JWT required." };
  }
  const token = authHeader.slice(7).trim();
  const base = supabaseUrl.replace(/\/$/, "");
  const userRes = await fetch(`${base}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
  });
  if (!userRes.ok) return { ok: false, code: 401, error: "Unauthorized: invalid or expired session." };
  const user = await userRes.json();
  if (!user?.id) return { ok: false, code: 401, error: "Unauthorized: user identity missing." };

  if (scope === "platform") {
    const saRes = await fetch(
      `${base}/rest/v1/platform_users?id=eq.${encodeURIComponent(user.id)}&is_super_admin=eq.true&select=id`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } },
    );
    const rows = saRes.ok ? await saRes.json() : [];
    if (!Array.isArray(rows) || rows.length === 0) {
      return { ok: false, code: 403, error: "Forbidden: Platform integrations require SUPER_ADMIN." };
    }
    return { ok: true, user };
  }

  if (!tenantId) {
    return { ok: false, code: 400, error: "tenantId is required for tenant-scoped integrations." };
  }
  const memRes = await fetch(
    `${base}/rest/v1/tenant_memberships?user_id=eq.${encodeURIComponent(user.id)}&tenant_id=eq.${encodeURIComponent(tenantId)}&status=eq.ACTIVE&select=role`,
    { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } },
  );
  const memRows = memRes.ok ? await memRes.json() : [];
  if (!Array.isArray(memRows) || memRows.length === 0 || !["BUSINESS_OWNER", "BUSINESS_MANAGER"].includes(memRows[0].role)) {
    return { ok: false, code: 403, error: "Forbidden: Tenant integration management requires BUSINESS_OWNER or BUSINESS_MANAGER." };
  }
  return { ok: true, user };
}

function toSafeSummary(row) {
  return {
    id: row.id,
    scope: row.scope,
    tenantId: row.tenant_id || null,
    providerId: row.provider_id,
    status: row.status,
    billingAttribution: row.billing_attribution || "customer_byok",
    accountLabel: row.account_label || "",
    keyHint: row.key_hint || "••••",
    scopes: row.scopes || [],
    lastSyncedAt: row.last_synced_at || null,
    lastError: row.last_error || null,
    expiresAt: row.expires_at || null,
    updatedAt: row.updated_at,
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const supabaseUrl = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return sendJson(res, 503, { ok: false, error: "Supabase server configuration missing." });
  }

  const action = String(req.query?.action || req.url?.split("?")[0]?.split("/").pop() || "").toLowerCase();
  const body = req.method === "POST" ? await parseBody(req) : {};
  const scope = (req.query?.scope || body.scope) === "platform" ? "platform" : "tenant";
  const tenantId = String(req.query?.tenantId || body.tenantId || "").trim();

  const auth = await verifyCallerScope(req, scope, tenantId, supabaseUrl, anonKey, serviceKey);
  if (!auth.ok) return sendJson(res, auth.code, { ok: false, error: auth.error });

  const base = supabaseUrl.replace(/\/$/, "");
  const srvHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };

  if (action === "list" && req.method === "GET") {
    const filter = scope === "platform"
      ? "scope=eq.platform"
      : `scope=eq.tenant&tenant_id=eq.${encodeURIComponent(tenantId)}`;
    const r = await fetch(`${base}/rest/v1/integration_connections?${filter}&select=*`, { headers: srvHeaders });
    const rows = r.ok ? await r.json() : [];
    return sendJson(res, 200, { ok: true, connections: (Array.isArray(rows) ? rows : []).map(toSafeSummary) });
  }

  if (action === "connect" && req.method === "POST") {
    const { providerId, credentials, accountLabel, billingAttribution } = body;
    if (!providerId || !credentials || typeof credentials !== "object") {
      return sendJson(res, 400, { ok: false, error: "providerId and credentials are required." });
    }

    // Validate with real external API BEFORE marking connected
    const validation = await validateProviderCredentials(providerId, credentials);
    if (!validation.ok) {
      return sendJson(res, 400, { ok: false, status: "error", error: validation.detail });
    }

    const encrypted = encryptCredentials(credentials);
    const id = scope === "platform" ? `int_platform_${providerId}` : `int_${tenantId}_${providerId}`;
    const now = new Date().toISOString();
    const record = {
      id,
      scope,
      tenant_id: scope === "platform" ? null : tenantId,
      provider_id: providerId,
      status: "connected",
      encrypted_credentials: encrypted,
      key_hint: buildKeyHint(credentials),
      account_label: String(accountLabel || providerId),
      billing_attribution: billingAttribution || (scope === "platform" ? "yuvi_managed" : "customer_byok"),
      scopes: [],
      last_synced_at: now,
      last_error: null,
      updated_at: now,
    };

    const saveRes = await fetch(`${base}/rest/v1/integration_connections`, {
      method: "POST",
      headers: { ...srvHeaders, Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify(record),
    });
    if (!saveRes.ok) return sendJson(res, 502, { ok: false, error: "Failed to persist encrypted credential." });

    return sendJson(res, 200, { ok: true, connection: toSafeSummary(record) });
  }

  if (action === "test" && req.method === "POST") {
    const { providerId } = body;
    const id = scope === "platform" ? `int_platform_${providerId}` : `int_${tenantId}_${providerId}`;
    const r = await fetch(`${base}/rest/v1/integration_connections?id=eq.${encodeURIComponent(id)}&select=*`, { headers: srvHeaders });
    const rows = r.ok ? await r.json() : [];
    if (!Array.isArray(rows) || rows.length === 0) {
      return sendJson(res, 404, { ok: false, error: "Integration connection not found." });
    }
    const creds = decryptCredentials(rows[0].encrypted_credentials);
    const validation = await validateProviderCredentials(providerId, creds);
    await fetch(`${base}/rest/v1/integration_connections?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: srvHeaders,
      body: JSON.stringify({
        status: validation.status,
        last_synced_at: validation.ok ? new Date().toISOString() : rows[0].last_synced_at,
        last_error: validation.ok ? null : validation.detail,
        updated_at: new Date().toISOString(),
      }),
    });
    return sendJson(res, 200, { ok: validation.ok, status: validation.status, detail: validation.detail });
  }

  if (action === "revoke" && req.method === "POST") {
    const { providerId } = body;
    const id = scope === "platform" ? `int_platform_${providerId}` : `int_${tenantId}_${providerId}`;
    await fetch(`${base}/rest/v1/integration_connections?id=eq.${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: srvHeaders,
    });
    return sendJson(res, 200, { ok: true, revoked: true });
  }

  return sendJson(res, 404, { ok: false, error: `Unknown integration action '${action}'.` });
}
