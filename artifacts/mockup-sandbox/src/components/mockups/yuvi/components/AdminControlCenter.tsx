// components/AdminControlCenter.tsx — Private Level 1 Super Admin Control Center
// Strictly inaccessible to ordinary business accounts.

import React, { useState } from "react";
import type { IdentityContext } from "../lib/auth/rbacEngine";
import {
  adminGetAICatalog,
  adminGetAuditLogs,
  adminGetPlatformSettings,
  adminGetSubscriptionsAndPlans,
  adminInspectTenantSupport,
  adminListTenants,
  adminListUsers,
  adminSetTenantStatus,
  adminUpdatePlatformSettings,
  getPlatformOverview,
} from "../lib/admin/adminEngine";
import { Button, Panel } from "./ui";
import { IntegrationHubView } from "./IntegrationHubView";
import {
  Activity, Bot, Building2, CreditCard, Lock, Plug, Settings2,
  ShieldAlert, ShieldCheck, Users, X,
} from "lucide-react";

interface AdminControlCenterProps {
  identity: IdentityContext | null;
  onClose: () => void;
  notify: (msg: string) => void;
}

type AdminTab =
  | "overview"
  | "businesses"
  | "users"
  | "subscriptions"
  | "ai"
  | "integrations"
  | "settings"
  | "audit";

export function AdminControlCenter({ identity, onClose, notify }: AdminControlCenterProps) {
  const [tab, setTab] = useState<AdminTab>("overview");
  const [, setRefreshTick] = useState(0);

  if (!identity || !identity.isSuperAdmin) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
        <Panel className="max-w-md p-6 text-center space-y-4 border-rose-500/30">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30">
            <Lock size={22} />
          </div>
          <h2 className="text-lg font-bold text-white">403 — Super Admin Access Required</h2>
          <p className="text-xs text-slate-400">
            The Admin Control Center is restricted to the authenticated Platform Owner. Ordinary business accounts cannot access this surface.
          </p>
          <Button onClick={onClose}>Return to Workspace</Button>
        </Panel>
      </div>
    );
  }

  const overview = getPlatformOverview(identity);
  const tenants = adminListTenants(identity);
  const users = adminListUsers(identity);
  const { plans, subscriptions } = adminGetSubscriptionsAndPlans(identity);
  const aiCatalog = adminGetAICatalog(identity);
  const platformSettings = adminGetPlatformSettings(identity);
  const auditLogs = adminGetAuditLogs(identity);

  const navItems: { id: AdminTab; label: string; icon: typeof Activity }[] = [
    { id: "overview", label: "Platform Overview", icon: Activity },
    { id: "businesses", label: "Business Management", icon: Building2 },
    { id: "users", label: "User Management", icon: Users },
    { id: "subscriptions", label: "Subscriptions & Plans", icon: CreditCard },
    { id: "ai", label: "AI & Capabilities", icon: Bot },
    { id: "integrations", label: "Platform Integrations", icon: Plug },
    { id: "settings", label: "Platform Settings", icon: Settings2 },
    { id: "audit", label: "Audit & Monitoring", icon: ShieldAlert },
  ];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#060814] text-slate-100">
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#0a0d1d] px-6 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30">
            <ShieldCheck size={18} />
          </div>
          <div>
            <div className="text-sm font-bold text-white">YUVI Super Admin Control Center</div>
            <div className="text-[11px] text-amber-300/80">
              Platform Owner: {identity.email} · Mode: {platformSettings.billingMode.toUpperCase()}
            </div>
          </div>
        </div>
        <Button onClick={onClose}>
          <X size={14} /> Exit Admin
        </Button>
      </div>

      {/* Main Layout */}
      <div className="flex flex-1 overflow-hidden">
        <aside className="w-60 border-r border-white/10 bg-[#080b18] p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-all ${
                  active
                    ? "bg-amber-500/15 text-amber-200 border border-amber-500/30"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        <main className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === "overview" && (
            <div className="space-y-5">
              <h3 className="text-lg font-bold text-white">Platform Overview</h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: "Total Businesses", value: overview.totalBusinesses },
                  { label: "Active / Suspended", value: `${overview.activeBusinesses} / ${overview.suspendedBusinesses}` },
                  { label: "Registered Users", value: overview.registeredUsers },
                  { label: "Active Subscriptions", value: overview.activeSubscriptions },
                  { label: "MRR (INR)", value: `₹${overview.mrrInr.toLocaleString("en-IN")}` },
                  { label: "Failed Payments", value: overview.failedPayments },
                  { label: "AI Calls / Cost", value: `${overview.aiCallsTotal} (₹${overview.aiCostInr.toFixed(2)})` },
                  { label: "System Health", value: overview.systemHealth },
                ].map((stat) => (
                  <Panel key={stat.label} className="p-4">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">{stat.label}</div>
                    <div className="mt-1.5 text-xl font-bold text-white">{stat.value}</div>
                  </Panel>
                ))}
              </div>
            </div>
          )}

          {tab === "businesses" && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">Business Management ({tenants.length})</h3>
              <div className="space-y-2.5">
                {tenants.map((t: any) => (
                  <Panel key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <div className="text-sm font-bold text-white">{t.name}</div>
                      <div className="text-xs text-slate-400">
                        ID: {t.id} · Type/Industry: {t.industry || t.businessType} · Status: {t.status || "ACTIVE"}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        onClick={() => {
                          adminInspectTenantSupport(identity, t.id, "Admin dashboard support check");
                          notify(`Audited support inspection logged for ${t.name}`);
                          setRefreshTick((x) => x + 1);
                        }}
                      >
                        Audited Inspect
                      </Button>
                      <Button
                        onClick={() => {
                          const next = t.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
                          adminSetTenantStatus(identity, t.id, next);
                          notify(`Tenant ${t.name} set to ${next}`);
                          setRefreshTick((x) => x + 1);
                        }}
                      >
                        {t.status === "SUSPENDED" ? "Reactivate" : "Suspend"}
                      </Button>
                    </div>
                  </Panel>
                ))}
              </div>
            </div>
          )}

          {tab === "users" && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">User Management ({users.length})</h3>
              {users.length === 0 ? (
                <Panel className="p-4 text-xs text-slate-400">No additional tenant users registered in this session yet.</Panel>
              ) : (
                users.map((u) => (
                  <Panel key={u.id} className="flex items-center justify-between p-4 text-xs">
                    <div>
                      <div className="font-bold text-white">{u.fullName || u.email}</div>
                      <div className="text-slate-400">{u.email} · Role: {u.role} · Tenant: {u.tenantId || "—"}</div>
                    </div>
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] text-emerald-300">
                      {u.status}
                    </span>
                  </Panel>
                ))
              )}
            </div>
          )}

          {tab === "subscriptions" && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">Subscription Plans & Tenant Subscriptions</h3>
              <div className="grid gap-4 sm:grid-cols-3">
                {plans.map((p) => (
                  <Panel key={p.id} className="p-4 space-y-2">
                    <div className="text-sm font-bold text-white">{p.name}</div>
                    <div className="text-xs text-amber-300">
                      ₹{p.monthlyPriceInr.toLocaleString("en-IN")}/mo · ₹{p.annualPriceInr.toLocaleString("en-IN")}/yr
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Limits: {p.limits.maxUsers} users, {p.limits.maxLeads} leads, {p.limits.maxKnowledgeDocs} docs, {p.limits.maxMonthlyAiCalls} AI calls
                    </div>
                  </Panel>
                ))}
              </div>
              <div className="text-xs text-slate-400">Active Tenant Subscriptions: {subscriptions.length}</div>
            </div>
          )}

          {tab === "ai" && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">AI Models, Tools, Skills & Presets</h3>
              <Panel className="p-4 space-y-2 text-xs">
                <div className="text-slate-300">Registered Tools ({aiCatalog.tools.length}): {aiCatalog.tools.join(", ")}</div>
                <div className="text-slate-300">Registered Skills ({aiCatalog.skills.length}): {aiCatalog.skills.join(", ")}</div>
                <div className="text-slate-300">Global Presets ({aiCatalog.presets.length}): {aiCatalog.presets.join(", ")}</div>
              </Panel>
            </div>
          )}

          {tab === "integrations" && (
            <IntegrationHubView scope="platform" notify={notify} />
          )}

          {tab === "settings" && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">Platform Settings & Feature Flags</h3>
              <Panel className="p-4 space-y-3 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={platformSettings.allowSelfRegistration}
                    onChange={(e) => {
                      adminUpdatePlatformSettings(identity, { allowSelfRegistration: e.target.checked });
                      setRefreshTick((x) => x + 1);
                    }}
                  />
                  Allow Customer Self-Registration
                </label>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(platformSettings.featureFlags).map(([flag, val]) => (
                    <button
                      key={flag}
                      onClick={() => {
                        adminUpdatePlatformSettings(identity, { featureFlags: { ...platformSettings.featureFlags, [flag]: !val } });
                        setRefreshTick((x) => x + 1);
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-[11px] font-mono ${
                        val
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                          : "border-white/10 bg-black/30 text-slate-500"
                      }`}
                    >
                      {flag}: {String(val)}
                    </button>
                  ))}
                </div>
              </Panel>
            </div>
          )}

          {tab === "audit" && (
            <div className="space-y-3">
              <h3 className="text-lg font-bold text-white">Audit & Security Event Log ({auditLogs.length})</h3>
              {auditLogs.map((log) => (
                <Panel key={log.id} className="p-3 text-xs flex items-center justify-between">
                  <div>
                    <span className="font-mono text-amber-300">{log.action}</span>{" "}
                    <span className="text-slate-400">by {log.actorEmail} ({log.actorRole})</span>
                    {log.targetTenantId && <span className="text-slate-500"> · tenant: {log.targetTenantId}</span>}
                  </div>
                  <span className={log.outcome === "ALLOWED" ? "text-emerald-400" : "text-rose-400"}>
                    {log.outcome}
                  </span>
                </Panel>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
