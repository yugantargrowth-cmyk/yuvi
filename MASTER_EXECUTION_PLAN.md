# YUVI — MASTER EXECUTION PLAN
**Repository:** `yugantargrowth-cmyk/yuvi` (`D:\yuvi - update\yuvi`)
**Objective:** Evolve YUVI from a single-agency (Yugantar Growth) sales/ops OS into a reusable, configurable, multi-tenant AI Business Operating System supporting diverse small businesses through a common engine and business-specific configuration.

---

## Mission Roadmap & Architecture Strategy

### Mission 0 — Audit & Stabilization (COMPLETED)
- Inspect full stack: React/Vite frontend (`artifacts/mockup-sandbox`), Vercel serverless functions (`api/*`), Drizzle + SQL schemas (`lib/db`), Supabase Auth/RLS, Agent Loop, Tools, Skills, Research, Proposals, PPTX, Outreach, UPI, CRM/Projects, Today screen, Voice, Knowledge Base.
- Run `pnpm run typecheck`, `pnpm run build`, and `pnpm test` (all 14 suites).
- Document findings in `MASTER_EXECUTION_PLAN.md`, `MISSION_LOG.md`, `FEATURE_STATUS.md`, and `TEST_REPORT.md`.

### Mission 1 — Secure & Stabilize the Existing Engine
1. **Authentication & Owner Identity:** Wire `SupabaseAuthManager` (`supabaseAuth.ts`) into `YuviOS.tsx` and `SettingsView.tsx` (login/logout/session banner/authenticated mode vs local demo mode).
2. **Supabase Client Auth & Owner Scoping:** Update `supabaseClient.ts` so all REST calls use `supabaseAuth.getHeaders()` (passing the user's JWT when signed in) and scope writes with `owner_id` / `workspace_id`. Never expose `SUPABASE_SERVICE_ROLE_KEY` in frontend.
3. **Database Schema Consistency:** Align `lib/db/src/schema/index.ts` (Drizzle) with `lib/db/schema.sql` (add `owner_id`, `workspace_id`, and missing tables: `lead_triage`, `research_jobs`, `evidence`, `outreach_steps`, `replies`, `opt_outs`, `proposals`, `payments`, `client_accounts`, `projects`, `project_notes`, `settings`, `agent_configs`, `knowledge_nodes`, plus new `workspaces` & `business_configs` tables).
4. **Vault & WebAuthn Integration:** Wire `vault.ts` and `webauthn.ts` into `SettingsView.tsx` / `YuviOS.tsx` lock/unlock flow (PIN lock + optional WebAuthn biometric unlock).
5. **Payment Fail-Closed:** Ensure `upiEngine.ts`, `api/payment/upi.js`, `ProposalsView.tsx`, and `FinanceView.tsx` fail closed when `UPI_VPA` / workspace VPA is unset (explicit "UPI not configured" state, no broken QR/deep-link).
6. **Outreach & Research Guardrails:** Preserve opt-out enforcement, 30/day cap, IST window, human approval gates, and evidence-only research/PPTX gates.

### Mission 2 — Reusable Business Configuration Engine
- Extract hardcoded Yugantar Growth / Shlok Pandya / Ahmedabad / Gujarat logic across ~42 files into a typed `BusinessConfiguration` model (`lib/config/businessConfig.ts`):
  - **A. Business Profile:** businessName, industry, location/region, description, products/services, targetCustomers, businessGoals, brandIdentity (colors, tagline, founder/owner name, currency).
  - **B. Business Rules:** pricing/packages (`AgentService[]`), lead qualification criteria (ICP keywords, target geographies, disqualification triggers, scoring weights), sales stages, communication rules (tone, language, daily cap, sending window), proposal templates, project workflows, operational instructions, terminology.
  - **C. AI Configuration:** business instructions, agent behavior (`AgentConfig[]`), knowledge sources, enabled tools & skills, AI provider/model selection, approval requirements, output preferences.
  - **D. Integrations:** CRM/data sources, communication services, payment config (UPI VPA, GST rate/enabled), research services.
- Refactor engines (`leadTriageEngine.ts`, `needsAnalysisEngine.ts`, `proposalComposer.ts`, `presentationBuilder.ts`, `hunterOutreach.ts`, `knowledgeBase.ts`, `agentConfigEngine.ts`, `toolRegistry.ts`, `todayEngine.ts`, `upiEngine.ts`) to read from active `BusinessConfiguration` with Yugantar Growth as the default/preset profile.
- Produce `BUSINESS_CONFIGURATION_SPEC.md`.

### Mission 3 — Business Onboarding & Workspaces
- Create `WorkspaceManager` (`lib/workspace/workspaceManager.ts`) & multi-tenant workspace state (`yuvi:ws:<workspaceId>:*` localStorage namespace + `workspace_id` / `owner_id` in Supabase schema & RLS).
- Build interactive `OnboardingWizard.tsx` allowing a business to:
  1. Sign in / create account (or local workspace)
  2. Create business workspace
  3. Select industry template or describe business type
  4. Enter business profile
  5. Add products/services & pricing
  6. Configure business rules & qualification criteria
  7. Upload/add business knowledge documents
  8. Configure supported integrations (Groq, Supabase, UPI, Research)
  9. Set AI instructions & tool/skill permissions
  10. Review generated configuration & launch workspace
- Enforce strict tenant isolation (switching workspaces clears/swaps active leads, clients, proposals, invoices, knowledge, approvals, AI memory).
- Produce `TENANT_ISOLATION_REPORT.md`.

### Mission 4 — Adaptive AI Business Assistant
- Inject active `BusinessConfiguration` (profile, services, pricing, rules, pipeline summary, enabled tools/skills, knowledge) into `agentLoop.ts`, `ChatView.tsx`, and `groq.ts`.
- Enhance `agentLoop.ts` planning: support structured Groq tool-calling when Groq is connected (with deterministic keyword/regex fallback when offline or unconfigured) while preserving the 10-stage bounded observable loop (`UNDERSTAND -> PLAN -> CHECK PERMISSIONS -> SELECT REGISTERED TOOLS -> EXECUTE -> OBSERVE -> VERIFY -> SAVE RECEIPTS -> UPDATE MEMORY -> REPORT`).
- Enforce workspace-configured tool/skill permissions and human approval gates.

### Mission 5 — Configurable Business Operations
- Ensure all operational modules (Lead import/triage, Deduplication, Scoring, Research, Needs analysis, Proposals, PPTX, Outreach cadence, Clients, Projects, Payments, Today briefings, Knowledge search) respect `enabledTools` / `enabledSkills` / `enabledModules` and business-specific terminology/pricing/workflows.
- Keep unsupported automated WhatsApp sending and social scraping out of scope (human-confirmed deep-links and manual Social Snapshot only).

### Mission 6 — Pilot Validation
- Create & run end-to-end automated + UI verification across 3 distinct business profiles:
  1. **Yugantar Growth** (Digital Marketing & Growth Agency — Ahmedabad, INR)
  2. **Jangid Furniture Studio** (Bespoke Luxury Furniture & Interior Woodcraft — SG Highway, custom quotes, showroom consultations)
  3. **Apex Dental & Aesthetic Studio** (Local Healthcare Clinic / Service Provider — appointment-based packages, patient intake)
- Verify onboarding, config, AI assistant context, lead triage/scoring, knowledge search, proposal/outreach generation, and strict workspace data isolation.
- Update `TEST_REPORT.md`, `MISSION_LOG.md`, and `FEATURE_STATUS.md`.
