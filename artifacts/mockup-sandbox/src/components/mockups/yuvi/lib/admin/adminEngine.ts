// lib/admin/adminEngine.ts — Super Admin Control Center Data & Operations Engine
// Strictly enforces Level 1 SUPER_ADMIN authorization via assertTenantAccess.

import {
  assertTenantAccess,
  getAuditLogs,
  recordAuditLog,
  type AuditLogEntry,
  type IdentityContext,
  type PlatformRole,
} from "../auth/rbacEngine";
import {
  listPlans,
  listAllSubscriptions,
  listBillingInvoices,
  getTenantUsageSummary,
  setSubscriptionStatus,
  updatePlanConfig,
  type SubscriptionPlan,
  type TenantSubscription,
} from "../billing/subscriptionEngine";
import { listWorkspaces, type WorkspaceRecord } from "../workspace/workspaceManager";
import { ALL_YUVI_TOOLS, ALL_YUVI_SKILLS, BUSINESS_PRESETS } from "../config/businessConfig";

export interface PlatformTenantRecord {
  id: string;
  name: string;
  industry: string;
  ownerEmail: string;
  status: "PENDING" | "ACTIVE" | "SUSPENDED";
  createdAt: string;
}

export interface PlatformUserRecord {
  id: string;
  email: string;
  fullName: string;
  role: PlatformRole;
  tenantId?: string;
  status: "ACTIVE" | "SUSPENDED";
  lastLoginAt: string;
}

export interface PlatformSettings {
  allowSelfRegistration: boolean;
  billingMode: "test" | "live";
  defaultTrialDays: number;
  featureFlags: Record<string, boolean>;
  defaultGroqModel: string;
}

const _tenants = new Map<string, PlatformTenantRecord>();
const _users = new Map<string, PlatformUserRecord>();
let _platformSettings: PlatformSettings = {
  allowSelfRegistration: true,
  billingMode: "test",
  defaultTrialDays: 14,
  featureFlags: {
    hybrid_rag: true,
    zip_ingestion: true,
    custom_skills: true,
    pwa_install: true,
    live_billing: false,
  },
  defaultGroqModel: "openai/gpt-oss-120b",
};

function requireSuperAdmin(identity: IdentityContext | null, action: string, targetTenantId: string = "platform"): void {
  const decision = assertTenantAccess(identity, targetTenantId, "admin:platform", {
    superAdminSupportReason: action,
  });
  if (!decision.allowed) {
    throw new Error(decision.reason || "Forbidden: Super Admin access required.");
  }
}

export function registerTenantInAdminDirectory(tenant: PlatformTenantRecord): void {
  _tenants.set(tenant.id, tenant);
}

export function registerUserInAdminDirectory(user: PlatformUserRecord): void {
  _users.set(user.id, user);
}

export function getPlatformOverview(identity: IdentityContext | null): {
  totalBusinesses: number;
  activeBusinesses: number;
  suspendedBusinesses: number;
  registeredUsers: number;
  activeSubscriptions: number;
  mrrInr: number;
  failedPayments: number;
  aiCallsTotal: number;
  aiCostInr: number;
  systemHealth: "HEALTHY" | "DEGRADED";
} {
  requireSuperAdmin(identity, "VIEW_PLATFORM_OVERVIEW");
  const workspaces = listWorkspaces();
  const tenants = Array.from(_tenants.values());
  const totalBusinesses = Math.max(tenants.length, workspaces.length);
  const suspendedBusinesses = tenants.filter((t) => t.status === "SUSPENDED").length;
  const activeBusinesses = totalBusinesses - suspendedBusinesses;

  const subs = listAllSubscriptions();
  const plans = listPlans();
  const activeSubs = subs.filter((s) => s.status === "ACTIVE" || s.status === "TRIALING");
  const mrrInr = activeSubs.reduce((sum, s) => {
    if (s.status !== "ACTIVE") return sum;
    const plan = plans.find((p) => p.id === s.planId);
    return sum + (plan ? (s.billingCycle === "annual" ? Math.round(plan.annualPriceInr / 12) : plan.monthlyPriceInr) : 0);
  }, 0);

  const failedPayments = listBillingInvoices().filter((i) => i.status === "FAILED").length;
  const usage = getTenantUsageSummary();

  return {
    totalBusinesses,
    activeBusinesses,
    suspendedBusinesses,
    registeredUsers: Math.max(_users.size, 1),
    activeSubscriptions: activeSubs.length,
    mrrInr,
    failedPayments,
    aiCallsTotal: usage.totalAiCalls,
    aiCostInr: usage.totalCostInr,
    systemHealth: "HEALTHY",
  };
}

export function adminListTenants(identity: IdentityContext | null): (PlatformTenantRecord | WorkspaceRecord)[] {
  requireSuperAdmin(identity, "LIST_TENANTS");
  if (_tenants.size > 0) return Array.from(_tenants.values());
  return listWorkspaces();
}

export function adminSetTenantStatus(
  identity: IdentityContext | null,
  tenantId: string,
  status: "ACTIVE" | "SUSPENDED",
): PlatformTenantRecord {
  requireSuperAdmin(identity, `SET_TENANT_STATUS:${status}`, tenantId);
  const existing = _tenants.get(tenantId) || {
    id: tenantId,
    name: tenantId,
    industry: "smb",
    ownerEmail: "unknown@tenant",
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
  };
  const updated: PlatformTenantRecord = { ...existing, status };
  _tenants.set(tenantId, updated);
  if (status === "SUSPENDED") {
    try { setSubscriptionStatus(tenantId, "SUSPENDED"); } catch {}
  } else {
    try { setSubscriptionStatus(tenantId, "ACTIVE"); } catch {}
  }
  return updated;
}

export function adminListUsers(identity: IdentityContext | null): PlatformUserRecord[] {
  requireSuperAdmin(identity, "LIST_USERS");
  return Array.from(_users.values());
}

export function adminGetSubscriptionsAndPlans(identity: IdentityContext | null): {
  plans: SubscriptionPlan[];
  subscriptions: TenantSubscription[];
} {
  requireSuperAdmin(identity, "VIEW_SUBSCRIPTIONS");
  return { plans: listPlans(), subscriptions: listAllSubscriptions() };
}

export function adminUpdatePlan(
  identity: IdentityContext | null,
  planId: string,
  patch: Partial<SubscriptionPlan>,
): SubscriptionPlan {
  requireSuperAdmin(identity, `UPDATE_PLAN:${planId}`);
  return updatePlanConfig(planId, patch);
}

export function adminGetAICatalog(identity: IdentityContext | null): {
  tools: readonly string[];
  skills: readonly string[];
  presets: string[];
  usage: { totalAiCalls: number; totalCostInr: number };
} {
  requireSuperAdmin(identity, "VIEW_AI_CATALOG");
  const usage = getTenantUsageSummary();
  return {
    tools: ALL_YUVI_TOOLS,
    skills: ALL_YUVI_SKILLS,
    presets: Object.keys(BUSINESS_PRESETS),
    usage: { totalAiCalls: usage.totalAiCalls, totalCostInr: usage.totalCostInr },
  };
}

export function adminGetPlatformSettings(identity: IdentityContext | null): PlatformSettings {
  requireSuperAdmin(identity, "VIEW_PLATFORM_SETTINGS");
  return _platformSettings;
}

export function adminUpdatePlatformSettings(
  identity: IdentityContext | null,
  patch: Partial<PlatformSettings>,
): PlatformSettings {
  requireSuperAdmin(identity, "UPDATE_PLATFORM_SETTINGS");
  _platformSettings = {
    ..._platformSettings,
    ...patch,
    featureFlags: { ..._platformSettings.featureFlags, ...(patch.featureFlags || {}) },
  };
  return _platformSettings;
}

export function adminGetAuditLogs(identity: IdentityContext | null): AuditLogEntry[] {
  requireSuperAdmin(identity, "VIEW_AUDIT_LOGS");
  return getAuditLogs();
}

export function adminInspectTenantSupport(
  identity: IdentityContext | null,
  tenantId: string,
  reason: string,
): { allowed: boolean; workspace?: WorkspaceRecord } {
  requireSuperAdmin(identity, `SUPPORT_INSPECT:${reason}`, tenantId);
  const ws = listWorkspaces().find((w) => w.id === tenantId);
  recordAuditLog({
    actorUserId: identity!.userId,
    actorEmail: identity!.email,
    actorRole: "SUPER_ADMIN",
    action: "SUPPORT_INSPECT_TENANT",
    targetTenantId: tenantId,
    outcome: "ALLOWED",
    metadata: { reason },
  });
  return { allowed: true, workspace: ws };
}
