// lib/auth/rbacEngine.ts — Hierarchical Identity, RBAC/PBAC & Multi-Tenant Access Control
// Level 1: SUPER_ADMIN (Platform Owner — never obtainable via customer signup)
// Level 2: BUSINESS_OWNER
// Level 3: BUSINESS_MANAGER
// Level 4: EMPLOYEE

export type PlatformRole =
  | "SUPER_ADMIN"
  | "BUSINESS_OWNER"
  | "BUSINESS_MANAGER"
  | "EMPLOYEE";

export type Permission =
  | "leads:read"
  | "leads:write"
  | "leads:delete"
  | "research:run"
  | "proposals:read"
  | "proposals:write"
  | "outreach:draft"
  | "outreach:approve"
  | "outreach:send"
  | "finance:read"
  | "finance:write"
  | "projects:read"
  | "projects:write"
  | "knowledge:read"
  | "knowledge:write"
  | "agents:configure"
  | "users:invite"
  | "users:manage"
  | "billing:manage"
  | "admin:platform";

export const ALL_PERMISSIONS: Permission[] = [
  "leads:read",
  "leads:write",
  "leads:delete",
  "research:run",
  "proposals:read",
  "proposals:write",
  "outreach:draft",
  "outreach:approve",
  "outreach:send",
  "finance:read",
  "finance:write",
  "projects:read",
  "projects:write",
  "knowledge:read",
  "knowledge:write",
  "agents:configure",
  "users:invite",
  "users:manage",
  "billing:manage",
  "admin:platform",
];

export const ROLE_DEFAULT_PERMISSIONS: Record<PlatformRole, Permission[]> = {
  SUPER_ADMIN: [...ALL_PERMISSIONS],
  BUSINESS_OWNER: ALL_PERMISSIONS.filter((p) => p !== "admin:platform"),
  BUSINESS_MANAGER: [
    "leads:read",
    "leads:write",
    "research:run",
    "proposals:read",
    "proposals:write",
    "outreach:draft",
    "outreach:approve",
    "finance:read",
    "projects:read",
    "projects:write",
    "knowledge:read",
    "knowledge:write",
    "users:invite",
  ],
  EMPLOYEE: [
    "leads:read",
    "leads:write",
    "research:run",
    "proposals:read",
    "outreach:draft",
    "projects:read",
    "projects:write",
    "knowledge:read",
  ],
};

export interface TenantMembership {
  id: string;
  userId: string;
  tenantId: string;
  role: Exclude<PlatformRole, "SUPER_ADMIN">;
  permissions: Permission[];
  status: "ACTIVE" | "SUSPENDED" | "INVITED";
  createdAt: string;
}

export interface IdentityContext {
  userId: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  memberships: TenantMembership[];
  activeTenantId: string | null;
}

export interface AccessDecision {
  allowed: boolean;
  reason?: string;
  effectiveRole?: PlatformRole;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: PlatformRole;
  action: string;
  targetTenantId?: string;
  targetResourceId?: string;
  outcome: "ALLOWED" | "DENIED";
  metadata?: Record<string, unknown>;
}

const _auditLogs: AuditLogEntry[] = [];

export function recordAuditLog(entry: Omit<AuditLogEntry, "id" | "timestamp">): AuditLogEntry {
  const full: AuditLogEntry = {
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  _auditLogs.unshift(full);
  if (_auditLogs.length > 500) _auditLogs.length = 500;
  return full;
}

export function getAuditLogs(filter?: { tenantId?: string; actorUserId?: string }): AuditLogEntry[] {
  return _auditLogs.filter((a) => {
    if (filter?.tenantId && a.targetTenantId !== filter.tenantId) return false;
    if (filter?.actorUserId && a.actorUserId !== filter.actorUserId) return false;
    return true;
  });
}

/**
 * Prevents privilege escalation: customer registration can NEVER assign SUPER_ADMIN.
 */
export function sanitizeRegistrationRole(requestedRole?: string): Exclude<PlatformRole, "SUPER_ADMIN"> {
  if (requestedRole === "BUSINESS_MANAGER") return "BUSINESS_MANAGER";
  if (requestedRole === "EMPLOYEE") return "EMPLOYEE";
  return "BUSINESS_OWNER";
}

/**
 * Verifies whether an authenticated IdentityContext can access a target tenant
 * and execute a required permission. Never trusts a client-supplied tenantId without
 * checking server/session memberships.
 */
export function assertTenantAccess(
  identity: IdentityContext | null,
  targetTenantId: string,
  requiredPermission: Permission,
  options?: { superAdminSupportReason?: string },
): AccessDecision {
  if (!identity || !identity.userId) {
    return { allowed: false, reason: "Unauthenticated: valid user identity required." };
  }

  // Level 1: Super Admin platform access or audited support access
  if (identity.isSuperAdmin) {
    if (requiredPermission === "admin:platform" || options?.superAdminSupportReason) {
      recordAuditLog({
        actorUserId: identity.userId,
        actorEmail: identity.email,
        actorRole: "SUPER_ADMIN",
        action: `SUPER_ADMIN_ACCESS:${requiredPermission}`,
        targetTenantId,
        outcome: "ALLOWED",
        metadata: { reason: options?.superAdminSupportReason || "Platform administration" },
      });
      return { allowed: true, effectiveRole: "SUPER_ADMIN" };
    }
  }

  if (requiredPermission === "admin:platform") {
    recordAuditLog({
      actorUserId: identity.userId,
      actorEmail: identity.email,
      actorRole: "EMPLOYEE",
      action: "PRIVILEGE_ESCALATION_BLOCKED:admin:platform",
      targetTenantId,
      outcome: "DENIED",
    });
    return { allowed: false, reason: "Forbidden: Super Admin privileges required." };
  }

  const membership = identity.memberships.find((m) => m.tenantId === targetTenantId);
  if (!membership) {
    recordAuditLog({
      actorUserId: identity.userId,
      actorEmail: identity.email,
      actorRole: "EMPLOYEE",
      action: `CROSS_TENANT_ACCESS_BLOCKED:${requiredPermission}`,
      targetTenantId,
      outcome: "DENIED",
    });
    return { allowed: false, reason: `Forbidden: User is not a member of tenant '${targetTenantId}'.` };
  }

  if (membership.status !== "ACTIVE") {
    return { allowed: false, reason: `Forbidden: Membership status is '${membership.status}'.` };
  }

  const effectivePerms = new Set<Permission>([
    ...ROLE_DEFAULT_PERMISSIONS[membership.role],
    ...(membership.permissions || []),
  ]);

  if (!effectivePerms.has(requiredPermission)) {
    recordAuditLog({
      actorUserId: identity.userId,
      actorEmail: identity.email,
      actorRole: membership.role,
      action: `PERMISSION_DENIED:${requiredPermission}`,
      targetTenantId,
      outcome: "DENIED",
    });
    return {
      allowed: false,
      reason: `Forbidden: Role '${membership.role}' lacks permission '${requiredPermission}'.`,
      effectiveRole: membership.role,
    };
  }

  return { allowed: true, effectiveRole: membership.role };
}

/**
 * Helper to create a safe IdentityContext for a business owner or invited employee.
 */
export function createIdentityContext(params: {
  userId: string;
  email: string;
  fullName: string;
  memberships: TenantMembership[];
  activeTenantId?: string | null;
}): IdentityContext {
  return {
    userId: params.userId,
    email: params.email,
    fullName: params.fullName,
    isSuperAdmin: false, // NEVER set true from client/user constructor
    memberships: params.memberships,
    activeTenantId: params.activeTenantId ?? params.memberships[0]?.tenantId ?? null,
  };
}
