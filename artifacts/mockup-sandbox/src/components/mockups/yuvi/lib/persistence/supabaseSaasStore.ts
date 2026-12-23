// lib/persistence/supabaseSaasStore.ts — Authenticated Supabase Persistence Layer for YUVI SaaS
// Replaces localStorage/in-memory-only persistence with Supabase PostgREST + RLS.
// LocalStorage is used strictly as an offline cache, NEVER as the security boundary.

import { supabaseAuth, DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY } from "../supabaseAuth";
import type { BusinessConfiguration } from "../config/businessConfig";
import type { TenantMembership } from "../auth/rbacEngine";
import type { TenantSubscription, UsageRecord } from "../billing/subscriptionEngine";
import type { KnowledgeDocumentRecord, KnowledgeChunkRecord } from "../knowledge/knowledgeEngine";

function getHeaders(anonKey: string = DEFAULT_SUPABASE_ANON_KEY, extra: Record<string, string> = {}): Record<string, string> {
  const session = supabaseAuth.getSession();
  const token = session?.accessToken && session.expiresAt > Date.now() ? session.accessToken : anonKey;
  return {
    apikey: anonKey,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

export async function fetchMyTenantMemberships(
  url: string = DEFAULT_SUPABASE_URL,
  anonKey: string = DEFAULT_SUPABASE_ANON_KEY,
): Promise<{ ok: boolean; memberships: TenantMembership[]; error?: string }> {
  const session = supabaseAuth.getSession();
  if (!session?.accessToken) {
    return { ok: false, memberships: [], error: "Not authenticated." };
  }
  try {
    const res = await fetch(
      `${url.replace(/\/$/, "")}/rest/v1/tenant_memberships?user_id=eq.${encodeURIComponent(session.user.id)}&select=*`,
      { headers: getHeaders(anonKey) },
    );
    if (!res.ok) return { ok: false, memberships: [], error: `HTTP ${res.status}` };
    const rows = await res.json();
    const memberships: TenantMembership[] = (Array.isArray(rows) ? rows : []).map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      tenantId: r.tenant_id,
      role: r.role,
      permissions: r.permissions || [],
      status: r.status,
      createdAt: r.created_at,
    }));
    return { ok: true, memberships };
  } catch (err) {
    return { ok: false, memberships: [], error: err instanceof Error ? err.message : String(err) };
  }
}

export async function saveBusinessConfigToSupabase(
  config: BusinessConfiguration,
  url: string = DEFAULT_SUPABASE_URL,
  anonKey: string = DEFAULT_SUPABASE_ANON_KEY,
): Promise<{ ok: boolean; error?: string }> {
  const ownerId = supabaseAuth.getOwnerId();
  if (!ownerId) return { ok: false, error: "Unauthenticated: cannot persist config to Supabase." };
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/business_configs`, {
      method: "POST",
      headers: getHeaders(anonKey, { Prefer: "resolution=merge-duplicates" }),
      body: JSON.stringify({
        id: config.id,
        owner_id: ownerId,
        workspace_id: config.workspaceId,
        version: config.version,
        profile: config.profile,
        rules: config.rules,
        ai_config: config.ai,
        integrations: config.integrations,
        updated_at: new Date().toISOString(),
      }),
    });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function persistKnowledgeDocumentToSupabase(
  doc: KnowledgeDocumentRecord,
  chunks: KnowledgeChunkRecord[],
  url: string = DEFAULT_SUPABASE_URL,
  anonKey: string = DEFAULT_SUPABASE_ANON_KEY,
): Promise<{ ok: boolean; error?: string }> {
  const ownerId = supabaseAuth.getOwnerId();
  if (!ownerId) return { ok: false, error: "Unauthenticated" };
  const base = url.replace(/\/$/, "");
  try {
    const docRes = await fetch(`${base}/rest/v1/knowledge_documents`, {
      method: "POST",
      headers: getHeaders(anonKey, { Prefer: "resolution=merge-duplicates" }),
      body: JSON.stringify({
        id: doc.id,
        tenant_id: doc.tenantId,
        owner_id: ownerId,
        title: doc.title,
        filename: doc.filename,
        mime_type: doc.extension,
        checksum_sha256: doc.checksumSha256,
        kind: doc.kind,
        category: doc.kind,
        status: doc.status,
        version: doc.version,
        chunk_count: doc.chunkCount,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!docRes.ok) return { ok: false, error: `Doc save failed: HTTP ${docRes.status}` };

    if (chunks.length > 0) {
      const chunkPayloads = chunks.map((c) => ({
        id: c.id,
        tenant_id: c.tenantId,
        document_id: c.documentId,
        chunk_index: c.chunkIndex,
        content: c.content,
        embedding: c.embedding,
        metadata: { documentTitle: c.documentTitle, kind: c.kind },
      }));
      const chkRes = await fetch(`${base}/rest/v1/knowledge_chunks`, {
        method: "POST",
        headers: getHeaders(anonKey, { Prefer: "resolution=merge-duplicates" }),
        body: JSON.stringify(chunkPayloads),
      });
      if (!chkRes.ok) return { ok: false, error: `Chunk save failed: HTTP ${chkRes.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function deleteKnowledgeDocumentFromSupabase(
  tenantId: string,
  documentId: string,
  url: string = DEFAULT_SUPABASE_URL,
  anonKey: string = DEFAULT_SUPABASE_ANON_KEY,
): Promise<{ ok: boolean }> {
  if (!supabaseAuth.isAuthenticated()) return { ok: false };
  try {
    const res = await fetch(
      `${url.replace(/\/$/, "")}/rest/v1/knowledge_documents?id=eq.${encodeURIComponent(documentId)}&tenant_id=eq.${encodeURIComponent(tenantId)}`,
      { method: "DELETE", headers: getHeaders(anonKey) },
    );
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

export async function persistSubscriptionToSupabase(
  sub: TenantSubscription,
  url: string = DEFAULT_SUPABASE_URL,
  anonKey: string = DEFAULT_SUPABASE_ANON_KEY,
): Promise<{ ok: boolean }> {
  if (!supabaseAuth.isAuthenticated()) return { ok: false };
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/tenant_subscriptions`, {
      method: "POST",
      headers: getHeaders(anonKey, { Prefer: "resolution=merge-duplicates" }),
      body: JSON.stringify({
        id: sub.id,
        tenant_id: sub.tenantId,
        plan_id: sub.planId,
        billing_cycle: sub.billingCycle,
        status: sub.status,
        provider: sub.provider,
        provider_subscription_id: sub.providerSubscriptionId || null,
        mode: sub.mode,
        current_period_end: sub.currentPeriodEnd,
        grace_until: sub.graceUntil || null,
        updated_at: new Date().toISOString(),
      }),
    });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

export async function persistUsageRecordToSupabase(
  rec: UsageRecord,
  url: string = DEFAULT_SUPABASE_URL,
  anonKey: string = DEFAULT_SUPABASE_ANON_KEY,
): Promise<{ ok: boolean }> {
  if (!supabaseAuth.isAuthenticated()) return { ok: false };
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/usage_records`, {
      method: "POST",
      headers: getHeaders(anonKey),
      body: JSON.stringify({
        id: rec.id,
        tenant_id: rec.tenantId,
        metric: rec.metric,
        quantity: rec.quantity,
        cost_inr: rec.costInr,
        recorded_at: rec.recordedAt,
      }),
    });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}
