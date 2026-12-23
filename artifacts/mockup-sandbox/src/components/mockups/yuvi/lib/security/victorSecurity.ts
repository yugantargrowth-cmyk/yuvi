// lib/security/victorSecurity.ts — SecretSanitizer & IdempotencyManager
// Adapted from Victor (packages/core/src/vte/secret-sanitizer.ts & idempotency-manager.ts)
// and Thalos (src/integrations/connectionTester.ts).

const SENSITIVE_KEY_PATTERNS = [
  /password/i,
  /secret/i,
  /token/i,
  /api[_-]?key/i,
  /auth/i,
  /bearer/i,
  /credential/i,
  /private[_-]?key/i,
  /credit[_-]?card/i,
  /cvv/i,
  /ssn/i,
];

export function sanitizeSecretString(raw: string): string {
  return (raw || "")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/gsk_[A-Za-z0-9_-]{10,}/g, "gsk_[REDACTED]")
    .replace(/AIza[A-Za-z0-9_-]{20,}/g, "AIza[REDACTED]")
    .replace(/sk-[A-Za-z0-9_-]{16,}/g, "sk-[REDACTED]")
    .replace(/eyJ[A-Za-z0-9._-]+/g, "eyJ[REDACTED]");
}

export function sanitizeObjectSecrets<T>(val: T, keyName?: string): T {
  if (val === null || val === undefined) return val;
  if (typeof val === "string") {
    if (keyName && SENSITIVE_KEY_PATTERNS.some((p) => p.test(keyName))) {
      return "[REDACTED]" as unknown as T;
    }
    return sanitizeSecretString(val) as unknown as T;
  }
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeObjectSecrets(item, keyName)) as unknown as T;
  }
  if (typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY_PATTERNS.some((p) => p.test(k))
        ? "[REDACTED]"
        : sanitizeObjectSecrets(v, k);
    }
    return out as T;
  }
  return val;
}

interface IdempotencyEntry {
  key: string;
  tenantId: string;
  payloadSignature: string;
  status: "pending" | "completed";
  result?: unknown;
}

export class TenantIdempotencyManager {
  private readonly records = new Map<string, IdempotencyEntry>();

  public begin(
    tenantId: string,
    idempotencyKey: string,
    payload: unknown,
  ): { allowed: boolean; isCached?: boolean; cachedResult?: unknown; reason?: string } {
    const memKey = `${tenantId}:${idempotencyKey}`;
    const sig = JSON.stringify(payload ?? {});
    const existing = this.records.get(memKey);

    if (existing) {
      if (existing.payloadSignature !== sig) {
        return { allowed: false, reason: "Idempotency conflict: key reused with different payload." };
      }
      if (existing.status === "pending") {
        return { allowed: false, reason: "Duplicate concurrent execution blocked." };
      }
      if (existing.status === "completed") {
        return { allowed: false, isCached: true, cachedResult: existing.result };
      }
    }

    this.records.set(memKey, {
      key: idempotencyKey,
      tenantId,
      payloadSignature: sig,
      status: "pending",
    });
    return { allowed: true };
  }

  public complete(tenantId: string, idempotencyKey: string, result: unknown): void {
    const memKey = `${tenantId}:${idempotencyKey}`;
    const existing = this.records.get(memKey);
    if (existing) {
      existing.status = "completed";
      existing.result = result;
    }
  }
}

export const tenantIdempotency = new TenantIdempotencyManager();
