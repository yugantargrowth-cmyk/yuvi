# YUVI — DEPLOYMENT GUIDE (`DEPLOYMENT_GUIDE.md`)

## 1. Required Environment Variables (Vercel / Server)
| Variable | Purpose | Scope |
|---|---|---|
| `SUPABASE_URL` | Supabase project REST URL | Client + Server |
| `SUPABASE_ANON_KEY` | Public anon key (RLS enforced) | Client + Server |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged server/cron key | **Server Only** |
| `GROQ_API_KEY` | Groq LLM inference proxy (`/api/groq`) | **Server Only** |
| `CRON_SECRET` | Protects `/api/cron/research` | **Server Only** |
| `SUPER_ADMIN_BOOTSTRAP_SECRET` | Protects `/api/admin/bootstrap` | **Server Only** |
| `RAZORPAY_WEBHOOK_SECRET` | Verifies `/api/billing/webhook` HMAC-SHA256 | **Server Only** |
| `BILLING_MODE` | `"test"` (default) or `"live"` | **Server Only** |
| `UPI_VPA` | Optional default UPI VPA | Server Only |
| `GOOGLE_PLACES_API_KEY` | Optional Places enrichment | Server Only |
| `PAGESPEED_API_KEY` | Optional PageSpeed audit | Server Only |

## 2. Database Migration & Rollback
Apply `lib/db/schema.sql` to your Supabase PostgreSQL instance to provision all 35 tables (core CRM + workspaces + multi-tenant RBAC + billing + pgvector RAG + skills) and enable RLS policies.
To roll back the Mission 7–16 multi-tenant SaaS tables if needed, run `lib/db/migrations/rollback_001_saas.sql`.

## 3. Build & Verification
```bash
pnpm install
pnpm run typecheck
pnpm run build
pnpm test
```
