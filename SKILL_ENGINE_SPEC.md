# YUVI — SKILL ENGINE SPECIFICATION (`SKILL_ENGINE_SPEC.md`)

## 1. Architecture
- Global bundled skills are auto-discovered by `lib/skillLoader.ts` into `SkillRegistry` (11 core skills).
- Tenant-specific and declarative skills are managed by `lib/skills/tenantSkillEngine.ts` (`tenant_skills` table in `lib/db/schema.sql`).

## 2. Security Guarantee
- Uploaded skill documents (`tenantId !== "global"`) are strictly `isDeclarativeOnly: true` (instructions & metadata only) and **never execute arbitrary code**.
- `validateSkillExecution(tenantId, skillId, callerPermissions)` verifies both tenant enablement and caller RBAC permissions before execution.
