// lib/onboarding/provisioningEngine.ts — Self-Service Customer Registration, Invitations & Tenant Provisioning
// Provisions independent tenants, workspaces, memberships, default configs, and trial/paid subscriptions
// without manual developer intervention. Never allows SUPER_ADMIN escalation.

import {
  ROLE_DEFAULT_PERMISSIONS,
  createIdentityContext,
  sanitizeRegistrationRole,
  type IdentityContext,
  type Permission,
  type PlatformRole,
  type TenantMembership,
} from "../auth/rbacEngine";
import {
  createBusinessConfigFromPreset,
  type BusinessConfiguration,
  type BusinessType,
} from "../config/businessConfig";
import { createWorkspace, type WorkspaceRecord } from "../workspace/workspaceManager";
import { provisionTenantSubscription, type PlanId, type TenantSubscription } from "../billing/subscriptionEngine";
import { registerTenantInAdminDirectory, registerUserInAdminDirectory } from "../admin/adminEngine";

export interface TenantInvitation {
  id: string;
  tenantId: string;
  email: string;
  role: Exclude<PlatformRole, "SUPER_ADMIN">;
  permissions: Permission[];
  inviteToken: string;
  invitedBy: string;
  status: "PENDING" | "ACCEPTED" | "EXPIRED";
  expiresAt: string;
}

const _invitations = new Map<string, TenantInvitation>();

export interface ProvisionedTenantResult {
  tenantId: string;
  identity: IdentityContext;
  workspace: WorkspaceRecord;
  subscription: TenantSubscription;
  config: BusinessConfiguration;
}

/**
 * End-to-end self-service tenant provisioning for a new subscribing business.
 */
export function provisionNewBusinessTenant(params: {
  ownerEmail: string;
  ownerName: string;
  businessName: string;
  businessType: BusinessType;
  industry?: string;
  city?: string;
  state?: string;
  planId?: PlanId;
  billingCycle?: "monthly" | "annual";
  upiVpa?: string;
}): ProvisionedTenantResult {
  const userId = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const tenantId = `ten_${params.businessType}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

  const config = createBusinessConfigFromPreset(params.businessType, {
    workspaceId: tenantId,
    businessName: params.businessName,
    ownerName: params.ownerName,
    industry: params.industry,
    location: params.city
      ? { city: params.city, state: params.state || "", country: "India", operatingRegions: [params.city] }
      : undefined,
    upiVpa: params.upiVpa,
  });

  const membership: TenantMembership = {
    id: `mem_${tenantId}_${userId}`,
    userId,
    tenantId,
    role: "BUSINESS_OWNER",
    permissions: [...ROLE_DEFAULT_PERMISSIONS.BUSINESS_OWNER],
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
  };

  const identity = createIdentityContext({
    userId,
    email: params.ownerEmail.trim().toLowerCase(),
    fullName: params.ownerName.trim(),
    memberships: [membership],
    activeTenantId: tenantId,
  });

  const workspace = createWorkspace(config, userId);
  const subscription = provisionTenantSubscription({
    tenantId,
    planId: params.planId || "starter",
    billingCycle: params.billingCycle || "monthly",
    mode: "test",
    startTrial: true,
  });

  registerTenantInAdminDirectory({
    id: tenantId,
    name: params.businessName,
    industry: config.profile.industry,
    ownerEmail: identity.email,
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
  });

  registerUserInAdminDirectory({
    id: userId,
    email: identity.email,
    fullName: identity.fullName,
    role: "BUSINESS_OWNER",
    tenantId,
    status: "ACTIVE",
    lastLoginAt: new Date().toISOString(),
  });

  return { tenantId, identity, workspace, subscription, config };
}

/**
 * Creates a tenant-scoped employee/manager invitation.
 */
export function createEmployeeInvitation(params: {
  tenantId: string;
  email: string;
  requestedRole?: string;
  permissions?: Permission[];
  invitedByUserId: string;
}): TenantInvitation {
  const safeRole = sanitizeRegistrationRole(params.requestedRole);
  const role: Exclude<PlatformRole, "SUPER_ADMIN"> =
    safeRole === "BUSINESS_OWNER" ? "EMPLOYEE" : safeRole;
  const token = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const inv: TenantInvitation = {
    id: `invrec_${Date.now()}`,
    tenantId: params.tenantId,
    email: params.email.trim().toLowerCase(),
    role,
    permissions: params.permissions || [...ROLE_DEFAULT_PERMISSIONS[role]],
    inviteToken: token,
    invitedBy: params.invitedByUserId,
    status: "PENDING",
    expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
  };
  _invitations.set(token, inv);
  return inv;
}

/**
 * Accepts an invitation token and returns an isolated IdentityContext scoped to the inviting tenant.
 */
export function acceptEmployeeInvitation(params: {
  inviteToken: string;
  fullName: string;
}): { identity: IdentityContext; membership: TenantMembership } {
  const inv = _invitations.get(params.inviteToken);
  if (!inv || inv.status !== "PENDING") {
    throw new Error("Invalid or already used invitation token.");
  }
  if (new Date(inv.expiresAt).getTime() < Date.now()) {
    inv.status = "EXPIRED";
    throw new Error("Invitation token has expired.");
  }

  inv.status = "ACCEPTED";
  const userId = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const membership: TenantMembership = {
    id: `mem_${inv.tenantId}_${userId}`,
    userId,
    tenantId: inv.tenantId,
    role: inv.role,
    permissions: inv.permissions,
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
  };

  registerUserInAdminDirectory({
    id: userId,
    email: inv.email,
    fullName: params.fullName.trim(),
    role: inv.role,
    tenantId: inv.tenantId,
    status: "ACTIVE",
    lastLoginAt: new Date().toISOString(),
  });

  const identity = createIdentityContext({
    userId,
    email: inv.email,
    fullName: params.fullName.trim(),
    memberships: [membership],
    activeTenantId: inv.tenantId,
  });

  return { identity, membership };
}
