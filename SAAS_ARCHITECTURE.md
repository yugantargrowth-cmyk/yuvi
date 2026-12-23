# YUVI UNIVERSAL AI SaaS — ARCHITECTURE & MIGRATION PLAN

## 1. Cross-Repository Audit Summary
| Repository | Role | Verified Reusable Modules |
|---|---|---|
| **`yugantargrowth-cmyk/yuvi`** (`D:\yuvi - update\yuvi`) | **Primary SaaS Product** | React/Vite PWA (`YuviOS.tsx`), Vercel serverless functions (`api/*`), `BusinessConfiguration` (`lib/config/businessConfig.ts`), `WorkspaceManager`, 10-stage `agentLoop.ts`, `TOOL_REGISTRY`, 11 bundled skills, `leadTriageEngine`, `needsAnalysisEngine`, `proposalComposer`, `presentationBuilder`, `cadenceEngine`, `upiEngine`, `supabaseAuth`, `vault` + `webauthn`. |
| **`yugantargrowth-cmyk/Thalos`** (`D:\thalos-backend-v2`) | **Primary Reference: Knowledge, RAG & Skills** | `src/persistence/knowledgeClassifier.ts` (classification + confidence + review flagging), `src/persistence/zipArchiveService.ts` (path traversal, ZIP bomb, executable blocking, SHA-256 dedup), `src/persistence/ragSearch.ts` (FTS + pgvector Reciprocal Rank Fusion), `src/integrations/connectionTester.ts` (`sanitizeProviderError`), `src/execution/tools/webSearch.ts`. |
| **`whitewolf251501-dot/Victor`** (`D:\Victor`) | **Secondary Reference: Intelligence & Security** | `packages/core/src/vte/secret-sanitizer.ts`, `authority-engine.ts`, `idempotency-manager.ts`, `approval-manager.ts`, `packages/core/src/model/model-router.ts`, `packages/core/src/memory/hybrid-retriever.ts`. |

## 2. Target Multi-Tenant SaaS Architecture
1. **Identity & RBAC/PBAC (`lib/auth/rbacEngine.ts`):**
   - 4-tier hierarchy: `SUPER_ADMIN` -> `BUSINESS_OWNER` -> `BUSINESS_MANAGER` -> `EMPLOYEE`.
   - Multi-workspace `TenantMembership` per user; zero trust for client-supplied `tenantId` without membership verification.
   - Secure Super Admin bootstrap via server-side env/secret (`SUPER_ADMIN_BOOTSTRAP_SECRET`); impossible via customer signup.
2. **Database Isolation (`lib/db/schema.sql` + `lib/db/src/schema/index.ts`):**
   - `tenants`, `platform_users`, `tenant_memberships`, `invitations`, `audit_logs`, `subscription_plans`, `tenant_subscriptions`, `usage_records`, `knowledge_documents`, `knowledge_chunks`, `tenant_skills`.
   - Coexistence: `owner_id` preserved for single-owner compatibility alongside `tenant_id` + membership-backed RLS policies.
3. **Dual Application Experience:**
   - **Customer YUVI Workspace** (default): Tenant-branded, responsive PWA, module/tool/skill entitlements, onboarding & billing.
   - **Private Super Admin Control Center** (`AdminControlCenter.tsx`): Accessible only to verified `SUPER_ADMIN` identity; manages tenants, users, plans, AI quotas/costs, global presets, feature flags, and audit logs.
4. **Unified Knowledge + Hybrid RAG + Skill Engine:**
   - Adapted from Thalos (`zipArchiveService`, `knowledgeClassifier`, RRF `hybridSearch`) + Victor (`HybridRetriever`, `SecretSanitizer`, `ModelRouter`, `IdempotencyManager`, `AuthorityEngine`) integrated directly into YUVI's `agentLoop.ts`.
5. **Subscription & Billing (`lib/billing/subscriptionEngine.ts` + `api/billing/webhook.js`):**
   - Configurable plans (`Starter`, `Professional`, `Enterprise`), Razorpay/provider abstraction, server-side signed webhook verification, test vs live mode separation, strict server-side entitlement checks.
