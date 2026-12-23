# YUVI — AUTHORIZATION MODEL (`AUTHORIZATION_MODEL.md`)

## 1. 4-Level Authority Hierarchy
| Level | Role | Scope | Privileges |
|---|---|---|---|
| **1** | `SUPER_ADMIN` | Platform-wide | Private Admin Control Center, tenant lifecycle (approve/suspend/reactivate), plans & billing, AI quotas/costs, global presets, feature flags, audited support access. |
| **2** | `BUSINESS_OWNER` | Single Tenant (`tenant_id`) | Business profile/config, subscription & billing, invite/remove employees, assign permissions, AI agent & knowledge management, reports. |
| **3** | `BUSINESS_MANAGER` | Single Tenant (`tenant_id`) | Assigned operations, permitted employees, authorized modules, approvals, knowledge. |
| **4** | `EMPLOYEE` | Single Tenant (`tenant_id`) | Assigned modules, permitted tasks, authorized AI tools & knowledge. |

## 2. Security Guarantees
1. **No Privilege Escalation:** `sanitizeRegistrationRole()` rejects `SUPER_ADMIN` during customer registration. `createIdentityContext()` always sets `isSuperAdmin: false`.
2. **Secure Super Admin Bootstrap:** `POST /api/admin/bootstrap` requires server-side `SUPER_ADMIN_BOOTSTRAP_SECRET` and allows bootstrapping only when no `is_super_admin = true` user exists.
3. **Zero Trust for Client `tenantId`:** `assertTenantAccess(identity, targetTenantId, requiredPermission)` checks `identity.memberships` for an `ACTIVE` membership matching `targetTenantId` and verifies role + explicit permissions.
4. **Audited Super Admin Support Access:** `SUPER_ADMIN` access to a tenant's workspace requires `superAdminSupportReason` and writes an immutable `AuditLogEntry`.
5. **Database RLS:** Multi-tenant tables in `lib/db/schema.sql` enforce membership-based RLS (`tenant_id IN (SELECT tenant_id FROM tenant_memberships WHERE user_id = auth.uid()::text AND status = 'ACTIVE') OR auth.role() = 'service_role'`), coexisting with legacy `owner_id` isolation.
