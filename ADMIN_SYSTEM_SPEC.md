# YUVI — ADMIN SYSTEM SPECIFICATION (`ADMIN_SYSTEM_SPEC.md`)

## 1. Access Control
- Accessible exclusively to Level 1 `SUPER_ADMIN` (`identity.isSuperAdmin === true`).
- Every operation in `lib/admin/adminEngine.ts` calls `requireSuperAdmin()`, which invokes `assertTenantAccess(identity, targetTenantId, "admin:platform")` and records an immutable `AuditLogEntry`.
- Ordinary business accounts (`BUSINESS_OWNER`, `BUSINESS_MANAGER`, `EMPLOYEE`) receive `403 — Super Admin Access Required` in `AdminControlCenter.tsx`.

## 2. Implemented Modules (`components/AdminControlCenter.tsx`)
1. **Platform Overview**: Total businesses, active/suspended counts, registered users, active subscriptions, MRR (INR), failed payments, AI calls & cost, system health.
2. **Business Management**: Directory of tenants/workspaces, suspend/reactivate controls, audited support inspection.
3. **User Management**: Registered account directory, roles, tenant assignments, status.
4. **Subscriptions & Plans**: Configurable plans (`Starter`, `Professional`, `Enterprise`), pricing, limits, active subscriptions.
5. **AI & Capabilities**: Registered tools, skills, global industry presets, usage & cost summary.
6. **Platform Settings**: Self-registration toggle, billing mode (`test` vs `live`), feature flags.
7. **Audit & Monitoring**: Real-time log of administrative actions, privilege escalation blocks, and cross-tenant access denials.
