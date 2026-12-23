// lib/billing/subscriptionEngine.ts — Configurable SaaS Subscription, Entitlements & Provider Abstraction
// Supports Starter, Professional, Enterprise plans (configurable pricing, not hardcoded final prices),
// monthly/annual billing, trials, upgrades/downgrades, grace periods, suspensions, and usage quotas.

export type PlanId = "starter" | "professional" | "enterprise" | string;
export type BillingCycle = "monthly" | "annual";
export type SubscriptionStatus =
  | "TRIALING"
  | "ACTIVE"
  | "PAST_DUE"
  | "GRACE"
  | "CANCELED"
  | "SUSPENDED";

export interface PlanLimits {
  maxUsers: number;
  maxLeads: number;
  maxKnowledgeDocs: number;
  maxMonthlyAiCalls: number;
  maxMonthlyOutreach: number;
}

export interface SubscriptionPlan {
  id: PlanId;
  name: string;
  description: string;
  monthlyPriceInr: number;
  annualPriceInr: number;
  trialDays: number;
  limits: PlanLimits;
  enabledFeatures: string[];
  active: boolean;
}

export interface TenantSubscription {
  id: string;
  tenantId: string;
  planId: PlanId;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  provider: "razorpay" | "manual" | "none";
  providerSubscriptionId?: string;
  mode: "test" | "live";
  trialEndsAt?: string;
  currentPeriodEnd: string;
  graceUntil?: string;
  updatedAt: string;
}

export interface UsageRecord {
  id: string;
  tenantId: string;
  metric: "ai_calls" | "leads" | "knowledge_docs" | "outreach_msgs" | "users";
  quantity: number;
  costInr: number;
  recordedAt: string;
}

export interface BillingInvoice {
  id: string;
  tenantId: string;
  subscriptionId: string;
  amountInr: number;
  status: "PAID" | "FAILED" | "PENDING" | "REFUNDED";
  providerPaymentId?: string;
  mode: "test" | "live";
  issuedAt: string;
}

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: "starter",
    name: "Starter",
    description: "Core AI Business OS for solo founders and micro-businesses.",
    monthlyPriceInr: 1999,
    annualPriceInr: 19990,
    trialDays: 14,
    limits: {
      maxUsers: 3,
      maxLeads: 500,
      maxKnowledgeDocs: 25,
      maxMonthlyAiCalls: 1000,
      maxMonthlyOutreach: 300,
    },
    enabledFeatures: ["crm", "leads", "proposals", "outreach", "knowledge", "ai_assistant"],
    active: true,
  },
  {
    id: "professional",
    name: "Professional",
    description: "Multi-user operations, Hybrid RAG, custom skills, and pitch decks.",
    monthlyPriceInr: 4999,
    annualPriceInr: 49990,
    trialDays: 14,
    limits: {
      maxUsers: 15,
      maxLeads: 5000,
      maxKnowledgeDocs: 250,
      maxMonthlyAiCalls: 10000,
      maxMonthlyOutreach: 2000,
    },
    enabledFeatures: [
      "crm", "leads", "proposals", "pptx_decks", "outreach",
      "knowledge", "hybrid_rag", "custom_skills", "ai_assistant", "finance", "projects",
    ],
    active: true,
  },
  {
    id: "enterprise",
    name: "Enterprise",
    description: "Unlimited scale, custom workflows, priority AI routing, and dedicated support.",
    monthlyPriceInr: 14999,
    annualPriceInr: 149990,
    trialDays: 14,
    limits: {
      maxUsers: 100,
      maxLeads: 50000,
      maxKnowledgeDocs: 2500,
      maxMonthlyAiCalls: 100000,
      maxMonthlyOutreach: 15000,
    },
    enabledFeatures: [
      "crm", "leads", "proposals", "pptx_decks", "outreach",
      "knowledge", "hybrid_rag", "custom_skills", "ai_assistant", "finance", "projects", "api_access",
    ],
    active: true,
  },
];

let _plans: SubscriptionPlan[] = structuredClone(DEFAULT_SUBSCRIPTION_PLANS);
const _subscriptions = new Map<string, TenantSubscription>();
const _usage: UsageRecord[] = [];
const _invoices: BillingInvoice[] = [];

export function listPlans(): SubscriptionPlan[] {
  return _plans;
}

export function updatePlanConfig(planId: PlanId, patch: Partial<SubscriptionPlan>): SubscriptionPlan {
  const idx = _plans.findIndex((p) => p.id === planId);
  if (idx === -1) throw new Error(`Plan '${planId}' not found.`);
  _plans[idx] = { ..._plans[idx], ...patch };
  return _plans[idx];
}

export function getTenantSubscription(tenantId: string): TenantSubscription | null {
  return _subscriptions.get(tenantId) || null;
}

export function listAllSubscriptions(): TenantSubscription[] {
  return Array.from(_subscriptions.values());
}

export function provisionTenantSubscription(params: {
  tenantId: string;
  planId: PlanId;
  billingCycle?: BillingCycle;
  mode?: "test" | "live";
  startTrial?: boolean;
}): TenantSubscription {
  const plan = _plans.find((p) => p.id === params.planId) || _plans[0];
  const now = new Date();
  const periodEnd = new Date(now.getTime() + (params.startTrial !== false ? plan.trialDays : 30) * 86400000);
  const sub: TenantSubscription = {
    id: `sub_${params.tenantId}_${Date.now()}`,
    tenantId: params.tenantId,
    planId: plan.id,
    billingCycle: params.billingCycle || "monthly",
    status: params.startTrial !== false ? "TRIALING" : "ACTIVE",
    provider: "razorpay",
    mode: params.mode || "test",
    trialEndsAt: params.startTrial !== false ? periodEnd.toISOString() : undefined,
    currentPeriodEnd: periodEnd.toISOString(),
    updatedAt: now.toISOString(),
  };
  _subscriptions.set(params.tenantId, sub);
  return sub;
}

export function changeSubscriptionPlan(tenantId: string, newPlanId: PlanId, cycle?: BillingCycle): TenantSubscription {
  const sub = _subscriptions.get(tenantId) || provisionTenantSubscription({ tenantId, planId: newPlanId });
  const plan = _plans.find((p) => p.id === newPlanId);
  if (!plan) throw new Error(`Unknown plan '${newPlanId}'`);
  sub.planId = plan.id;
  if (cycle) sub.billingCycle = cycle;
  sub.updatedAt = new Date().toISOString();
  _subscriptions.set(tenantId, sub);
  return sub;
}

export function setSubscriptionStatus(tenantId: string, status: SubscriptionStatus, graceDays: number = 7): TenantSubscription {
  const sub = _subscriptions.get(tenantId);
  if (!sub) throw new Error(`No subscription found for tenant '${tenantId}'`);
  sub.status = status;
  if (status === "GRACE") {
    sub.graceUntil = new Date(Date.now() + graceDays * 86400000).toISOString();
  }
  sub.updatedAt = new Date().toISOString();
  _subscriptions.set(tenantId, sub);
  return sub;
}

/**
 * Server-side / engine-level entitlement check.
 * Never activates paid features from unverified frontend messages.
 */
export function checkTenantEntitlement(
  tenantId: string,
  feature: string,
  usageMetric?: { metric: UsageRecord["metric"]; currentCount: number },
): { allowed: boolean; reason?: string; plan?: SubscriptionPlan } {
  const sub = _subscriptions.get(tenantId);
  if (!sub) {
    return { allowed: false, reason: "No active subscription found for tenant." };
  }

  if (sub.status === "SUSPENDED" || sub.status === "CANCELED") {
    return { allowed: false, reason: `Subscription is ${sub.status}. Access blocked.` };
  }

  if (sub.status === "GRACE" && sub.graceUntil && new Date(sub.graceUntil).getTime() < Date.now()) {
    return { allowed: false, reason: "Subscription grace period expired." };
  }

  const plan = _plans.find((p) => p.id === sub.planId);
  if (!plan) {
    return { allowed: false, reason: `Plan '${sub.planId}' not found.` };
  }

  if (feature && !plan.enabledFeatures.includes(feature)) {
    return {
      allowed: false,
      reason: `Feature '${feature}' is not included in the '${plan.name}' plan.`,
      plan,
    };
  }

  if (usageMetric) {
    const mapLimit: Record<UsageRecord["metric"], number> = {
      users: plan.limits.maxUsers,
      leads: plan.limits.maxLeads,
      knowledge_docs: plan.limits.maxKnowledgeDocs,
      ai_calls: plan.limits.maxMonthlyAiCalls,
      outreach_msgs: plan.limits.maxMonthlyOutreach,
    };
    const maxAllowed = mapLimit[usageMetric.metric];
    if (usageMetric.currentCount >= maxAllowed) {
      return {
        allowed: false,
        reason: `Quota exceeded for '${usageMetric.metric}' (${usageMetric.currentCount}/${maxAllowed} on ${plan.name} plan).`,
        plan,
      };
    }
  }

  return { allowed: true, plan };
}

export function recordTenantUsage(
  tenantId: string,
  metric: UsageRecord["metric"],
  quantity: number,
  costInr: number = 0,
): UsageRecord {
  const rec: UsageRecord = {
    id: `usg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tenantId,
    metric,
    quantity,
    costInr,
    recordedAt: new Date().toISOString(),
  };
  _usage.unshift(rec);
  return rec;
}

export function getTenantUsageSummary(tenantId?: string): { totalAiCalls: number; totalCostInr: number; records: UsageRecord[] } {
  const rows = tenantId ? _usage.filter((u) => u.tenantId === tenantId) : _usage;
  return {
    totalAiCalls: rows.filter((r) => r.metric === "ai_calls").reduce((s, r) => s + r.quantity, 0),
    totalCostInr: rows.reduce((s, r) => s + r.costInr, 0),
    records: rows,
  };
}

export function recordBillingInvoice(invoice: Omit<BillingInvoice, "id" | "issuedAt">): BillingInvoice {
  const full: BillingInvoice = {
    id: `inv_sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    issuedAt: new Date().toISOString(),
    ...invoice,
  };
  _invoices.unshift(full);
  return full;
}

export function listBillingInvoices(tenantId?: string): BillingInvoice[] {
  return tenantId ? _invoices.filter((i) => i.tenantId === tenantId) : _invoices;
}

/**
 * Applies a verified server-side webhook event (Razorpay / provider abstraction).
 * Only server-verified signatures may invoke this state transition.
 */
export function applyVerifiedBillingWebhook(event: {
  eventType: "subscription.activated" | "payment.captured" | "payment.failed" | "subscription.cancelled";
  tenantId: string;
  planId?: PlanId;
  amountInr?: number;
  providerPaymentId?: string;
  mode: "test" | "live";
}): { ok: boolean; status: SubscriptionStatus } {
  const sub = _subscriptions.get(event.tenantId) ||
    provisionTenantSubscription({ tenantId: event.tenantId, planId: event.planId || "starter", mode: event.mode });

  if (event.eventType === "subscription.activated" || event.eventType === "payment.captured") {
    sub.status = "ACTIVE";
    if (event.planId) sub.planId = event.planId;
    sub.currentPeriodEnd = new Date(Date.now() + 30 * 86400000).toISOString();
    sub.updatedAt = new Date().toISOString();
    _subscriptions.set(event.tenantId, sub);

    if (event.amountInr) {
      recordBillingInvoice({
        tenantId: event.tenantId,
        subscriptionId: sub.id,
        amountInr: event.amountInr,
        status: "PAID",
        providerPaymentId: event.providerPaymentId,
        mode: event.mode,
      });
    }
    return { ok: true, status: sub.status };
  }

  if (event.eventType === "payment.failed") {
    sub.status = "GRACE";
    sub.graceUntil = new Date(Date.now() + 7 * 86400000).toISOString();
    sub.updatedAt = new Date().toISOString();
    _subscriptions.set(event.tenantId, sub);
    if (event.amountInr) {
      recordBillingInvoice({
        tenantId: event.tenantId,
        subscriptionId: sub.id,
        amountInr: event.amountInr,
        status: "FAILED",
        providerPaymentId: event.providerPaymentId,
        mode: event.mode,
      });
    }
    return { ok: true, status: sub.status };
  }

  sub.status = "CANCELED";
  sub.updatedAt = new Date().toISOString();
  _subscriptions.set(event.tenantId, sub);
  return { ok: true, status: sub.status };
}
