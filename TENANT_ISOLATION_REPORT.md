# YUVI — TENANT ISOLATION REPORT (`TENANT_ISOLATION_REPORT.md`)

## 1. Isolation Architecture
YUVI enforces multi-tenant business isolation across three layers:

1. **Database & Row Level Security (Supabase PostgreSQL)**
   - Tables `workspaces`, `business_configs`, and all 24 operational tables in `lib/db/schema.sql` & `lib/db/src/schema/index.ts` carry `owner_id text NOT NULL`.
   - RLS policies enforce `USING (auth.uid()::text = owner_id OR auth.role() = 'service_role')`.
   - `supabaseClient.ts` attaches the authenticated user's JWT via `supabaseAuth.getHeaders()` and includes `owner_id` on writes. Unauthenticated anon queries return 0 rows under RLS.
2. **Client-Side Workspace Namespace (`lib/workspace/workspaceManager.ts`)**
   - Every workspace has a unique `workspaceId` (e.g., `ws_yugantar_default`, `ws_furniture_...`, `ws_local_service_...`).
   - All workspace operational data (`normalized_leads`, `staged_approvals`, `client_accounts`, `commercial_proposals`, `commercial_invoices`, `agent_configs`, `knowledge_nodes`) is stored strictly under `yuvi:ws:<workspaceId>:<key>`.
   - Switching workspaces via `switchWorkspace(id)` updates `getActiveBusinessConfig()` and swaps all React state arrays in `YuviOS.tsx` to the target workspace's isolated namespace.
3. **AI Context & Tool Permission Boundaries (`lib/execution/agentLoop.ts`)**
   - `agentLoop.ts` reads the active workspace's `BusinessConfiguration` (`profile`, `rules`, `ai.enabledTools`, `ai.knowledgeArticles`) on every execution.
   - Tools not in `config.ai.enabledTools` are blocked at Stage 3 (`CHECK PERMISSIONS`) before execution.

## 2. Isolation Verification Scope
- Automated isolation tests (to be executed in Mission 6 `test-multi-business-pilot.ts`) verify:
  - Creating 3 distinct workspaces (`Yugantar Growth`, `Jangid Furniture Studio`, `Apex Dental & Aesthetic Studio`).
  - Writing leads, knowledge docs, and proposals into Workspace A does NOT appear in Workspace B or C.
  - Switching active workspace immediately updates `getActiveBusinessConfig()`, triage ruleset, knowledge prompt, proposal branding, and outreach copy.
  - Disabling a tool in a workspace's `ai.enabledTools` prevents `executeAgentLoop` from running it.
