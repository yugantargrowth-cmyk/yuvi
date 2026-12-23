# YUVI — SECURITY AUDIT (`SECURITY_AUDIT.md`)

## 1. Multi-Tenant & RBAC Controls
- **Level 1 Super Admin** (`isSuperAdmin`): Cannot be obtained via `sanitizeRegistrationRole()` or `createIdentityContext()`. Initial owner bootstrapped only via `POST /api/admin/bootstrap` with server-side `SUPER_ADMIN_BOOTSTRAP_SECRET`.
- **Cross-Tenant Defense**: `assertTenantAccess()` verifies active `TenantMembership` before allowing operations. Denials and Super Admin support inspections are recorded in `audit_logs`.
- **Database RLS**: `lib/db/schema.sql` enforces `owner_id` isolation on legacy tables and membership-based `tenant_id` isolation on `tenant_memberships`, `invitations`, `tenant_subscriptions`, `usage_records`, `knowledge_documents`, `knowledge_chunks`, and `tenant_skills`.

## 2. Knowledge, ZIP & File Upload Security (`lib/knowledge/knowledgeEngine.ts`)
- Path traversal blocked (`..`, `/`, `C:`, `\0`).
- ZIP bomb limits enforced (max 100 entries, 50MB uncompressed, 20MB single file, 100x compression ratio).
- Executable extensions blocked (`.exe`, `.dll`, `.bat`, `.cmd`, `.ps1`, `.sh`, `.js`, `.msi`, `.jar`, etc.).
- Uploaded skill documents are strictly `isDeclarativeOnly: true` and never execute arbitrary code.

## 3. Secret & Execution Security (`lib/security/victorSecurity.ts`)
- `sanitizeObjectSecrets()` and `sanitizeSecretString()` redact `Bearer`, `gsk_`, `AIza`, `sk-`, `eyJ`, passwords, and API keys from receipts and logs.
- `TenantIdempotencyManager` blocks duplicate concurrent runs and parameter-mismatch key reuse.
- `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `RAZORPAY_WEBHOOK_SECRET`, and `SUPER_ADMIN_BOOTSTRAP_SECRET` are strictly server-side.
