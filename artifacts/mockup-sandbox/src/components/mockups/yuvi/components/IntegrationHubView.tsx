// components/IntegrationHubView.tsx — Centralized Integration & Credential Hub
// Renders Platform-scoped integrations for SUPER_ADMIN or Tenant-scoped BYOK/integrations for BUSINESS_OWNER.
// Never stores or displays raw secrets after saving; uses server-side AES-256-GCM vault.

import React, { useEffect, useState } from "react";
import {
  connectIntegrationApi,
  getVisibleProvidersForScope,
  listIntegrationsApi,
  revokeIntegrationApi,
  testIntegrationApi,
  type IntegrationConnectionSummary,
  type IntegrationProviderSpec,
  type IntegrationScope,
} from "../lib/integrations/integrationHub";
import { supabaseAuth } from "../lib/supabaseAuth";
import { Button, Panel } from "./ui";
import { CheckCircle2, KeyRound, Plug, RefreshCw, ShieldCheck, Trash2, XCircle } from "lucide-react";

interface IntegrationHubViewProps {
  scope: IntegrationScope;
  tenantId?: string;
  notify: (msg: string) => void;
}

export function IntegrationHubView({ scope, tenantId, notify }: IntegrationHubViewProps) {
  const providers = getVisibleProvidersForScope(scope);
  const [connections, setConnections] = useState<IntegrationConnectionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingProvider, setEditingProvider] = useState<IntegrationProviderSpec | null>(null);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [accountLabel, setAccountLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const accessToken = supabaseAuth.getSession()?.accessToken;

  const refreshConnections = async () => {
    if (!accessToken) return;
    setLoading(true);
    const res = await listIntegrationsApi({ scope, tenantId, accessToken });
    setLoading(false);
    if (res.ok) setConnections(res.connections);
  };

  useEffect(() => {
    refreshConnections();
  }, [scope, tenantId, accessToken]);

  const handleConnect = async () => {
    if (!editingProvider) return;
    if (!accessToken) {
      notify("Sign in with an authenticated Supabase session first.");
      return;
    }
    setSubmitting(true);
    const res = await connectIntegrationApi({
      scope,
      tenantId,
      providerId: editingProvider.id,
      credentials: fieldValues,
      accountLabel: accountLabel || editingProvider.name,
      accessToken,
    });
    setSubmitting(false);
    if (res.ok && res.connection) {
      notify(`${editingProvider.name} verified and encrypted server-side.`);
      setEditingProvider(null);
      setFieldValues({});
      setAccountLabel("");
      refreshConnections();
    } else {
      notify(res.error || "Connection validation failed.");
    }
  };

  const handleTest = async (providerId: string) => {
    if (!accessToken) return;
    const res = await testIntegrationApi({ scope, tenantId, providerId, accessToken });
    notify(res.detail || res.error || (res.ok ? "Connection healthy." : "Connection failed."));
    refreshConnections();
  };

  const handleRevoke = async (providerId: string) => {
    if (!accessToken) return;
    const res = await revokeIntegrationApi({ scope, tenantId, providerId, accessToken });
    if (res.ok) {
      notify(`Revoked ${providerId} credentials.`);
      refreshConnections();
    } else {
      notify(res.error || "Revoke failed.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-violet-300 font-semibold">
            {scope === "platform" ? "Level 1 Platform Infrastructure & AI" : "Workspace Integrations & BYOK"}
          </div>
          <h3 className="text-lg font-bold text-white">
            {scope === "platform" ? "Platform Integration Hub" : "Business Integration Hub"}
          </h3>
          <p className="text-xs text-slate-400">
            {scope === "platform"
              ? "Configure YUVI-managed AI & research keys. Encrypted server-side with AES-256-GCM."
              : "Connect your own AI keys (BYOK), Resend email, Razorpay gateway, or Activepieces. Platform DB/infra keys remain isolated."}
          </p>
        </div>
        <Button onClick={refreshConnections} disabled={loading || !accessToken}>
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
        </Button>
      </div>

      {!accessToken && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          Sign in via Settings → Supabase Database to manage encrypted server-side integrations.
        </div>
      )}

      {editingProvider && (
        <Panel className="border-violet-500/35 bg-[#0c1224] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-white">Connect / Rotate: {editingProvider.name}</div>
            <button onClick={() => setEditingProvider(null)} className="text-xs text-slate-400 hover:text-white">
              Cancel
            </button>
          </div>
          <div className="text-[11px] text-slate-400">{editingProvider.setupInstructions}</div>
          <input
            type="text"
            value={accountLabel}
            onChange={(e) => setAccountLabel(e.target.value)}
            placeholder="Account label (e.g. Production Key, Business Account)"
            className="w-full rounded-lg border border-white/10 bg-black/40 p-2 text-xs text-white outline-none"
          />
          {editingProvider.fields.map((f) => (
            <div key={f.key}>
              <label className="text-[10px] uppercase text-slate-400">{f.label}</label>
              <input
                type={f.secret ? "password" : "text"}
                value={fieldValues[f.key] || ""}
                onChange={(e) => setFieldValues({ ...fieldValues, [f.key]: e.target.value })}
                placeholder={f.placeholder}
                className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2 text-xs font-mono text-white outline-none focus:border-violet-400"
              />
            </div>
          ))}
          <div className="flex justify-end gap-2">
            <Button onClick={handleConnect} disabled={submitting} variant="primary">
              <ShieldCheck size={13} /> {submitting ? "Verifying..." : "Validate & Encrypt"}
            </Button>
          </div>
        </Panel>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {providers.map((p) => {
          const conn = connections.find((c) => c.providerId === p.id);
          const connected = conn?.status === "connected";
          return (
            <Panel key={p.id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Plug size={14} className={connected ? "text-emerald-400" : "text-slate-400"} />
                    <span className="text-xs font-bold text-white">{p.name}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">{p.description}</div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                    connected
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : conn?.status === "error"
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                      : "border-white/10 bg-white/5 text-slate-400"
                  }`}
                >
                  {connected ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                  {conn?.status || "disconnected"}
                </span>
              </div>

              {conn && (
                <div className="rounded-lg border border-white/5 bg-black/30 p-2 text-[10px] text-slate-300 space-y-0.5">
                  <div>Account: {conn.accountLabel} · Key: <span className="font-mono">{conn.keyHint}</span></div>
                  <div>Billing: <span className="text-violet-300">{conn.billingAttribution}</span> · Last Sync: {conn.lastSyncedAt ? conn.lastSyncedAt.split("T")[0] : "—"}</div>
                  {conn.lastError && <div className="text-rose-400">Error: {conn.lastError}</div>}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  onClick={() => {
                    setEditingProvider(p);
                    setFieldValues({});
                    setAccountLabel(conn?.accountLabel || p.name);
                  }}
                >
                  <KeyRound size={12} /> {conn ? "Rotate Key" : "Connect"}
                </Button>
                {conn && (
                  <>
                    <Button onClick={() => handleTest(p.id)}>Test</Button>
                    <Button onClick={() => handleRevoke(p.id)}>
                      <Trash2 size={12} /> Revoke
                    </Button>
                  </>
                )}
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
