// lib/integrations/integrationHub.ts — Provider Registry & Integration Hub Client
// Strictly NEVER stores raw API keys or secrets in localStorage or frontend state after saving.

export type IntegrationScope = "platform" | "tenant";
export type IntegrationCategory = "ai" | "google" | "email" | "crm" | "payments" | "research";
export type ConnectionStatus = "connected" | "disconnected" | "error" | "expired";
export type BillingAttribution = "yuvi_managed" | "customer_byok";

export interface IntegrationProviderSpec {
  id: string;
  name: string;
  category: IntegrationCategory;
  scope: IntegrationScope | "both";
  authType: "api_key" | "key_pair" | "oauth2" | "vpa";
  description: string;
  fields: { key: string; label: string; secret: boolean; placeholder: string }[];
  oauthSupported: boolean;
  setupInstructions: string;
}

export interface IntegrationConnectionSummary {
  id: string;
  scope: IntegrationScope;
  tenantId: string | null;
  providerId: string;
  status: ConnectionStatus;
  billingAttribution: BillingAttribution;
  accountLabel: string;
  keyHint: string;
  scopes: string[];
  lastSyncedAt: string | null;
  lastError: string | null;
  expiresAt: string | null;
  updatedAt: string;
}

export const INTEGRATION_PROVIDERS: IntegrationProviderSpec[] = [
  {
    id: "groq",
    name: "Groq AI Inference",
    category: "ai",
    scope: "both",
    authType: "api_key",
    description: "Ultra-fast LLM completions for YUVI Assistant, triage, and proposal drafting.",
    fields: [{ key: "apiKey", label: "Groq API Key", secret: true, placeholder: "gsk_..." }],
    oauthSupported: false,
    setupInstructions: "Create an API key in console.groq.com. Stored encrypted server-side; never exposed to browser.",
  },
  {
    id: "openai",
    name: "OpenAI (LLM & Embeddings)",
    category: "ai",
    scope: "both",
    authType: "api_key",
    description: "Powers text-embedding-3-small dense vectors for Hybrid RAG and optional GPT models.",
    fields: [{ key: "apiKey", label: "OpenAI API Key", secret: true, placeholder: "sk-..." }],
    oauthSupported: false,
    setupInstructions: "Generate a project key in platform.openai.com. Supports both YUVI-managed and Tenant BYOK.",
  },
  {
    id: "gemini",
    name: "Google Gemini (LLM & Embeddings)",
    category: "ai",
    scope: "both",
    authType: "api_key",
    description: "Powers Gemini text-embedding-004 and multimodal reasoning.",
    fields: [{ key: "apiKey", label: "Gemini API Key", secret: true, placeholder: "AIza..." }],
    oauthSupported: false,
    setupInstructions: "Create an API key in Google AI Studio (aistudio.google.com).",
  },
  {
    id: "google_places",
    name: "Google Places API (New)",
    category: "google",
    scope: "platform",
    authType: "api_key",
    description: "Platform-managed business directory lookup for prospect enrichment.",
    fields: [{ key: "apiKey", label: "Google Places API Key", secret: true, placeholder: "AIza..." }],
    oauthSupported: false,
    setupInstructions: "Enable Places API (New) in Google Cloud Console (Platform Admin only).",
  },
  {
    id: "pagespeed",
    name: "Google PageSpeed Insights",
    category: "google",
    scope: "platform",
    authType: "api_key",
    description: "Platform-managed Lighthouse mobile speed & Core Web Vitals auditing.",
    fields: [{ key: "apiKey", label: "PageSpeed API Key", secret: true, placeholder: "AIza..." }],
    oauthSupported: false,
    setupInstructions: "Enable PageSpeed Insights API in Google Cloud Console (Platform Admin only).",
  },
  {
    id: "resend",
    name: "Resend Transactional Email",
    category: "email",
    scope: "tenant",
    authType: "api_key",
    description: "Tenant-owned email sending domain for verified proposals and outreach.",
    fields: [
      { key: "apiKey", label: "Resend API Key", secret: true, placeholder: "re_..." },
      { key: "fromEmail", label: "Verified Sender Email", secret: false, placeholder: "founder@yourbusiness.com" },
    ],
    oauthSupported: false,
    setupInstructions: "Verify your business domain in resend.com and paste your domain-scoped API key.",
  },
  {
    id: "razorpay_tenant",
    name: "Razorpay (Tenant Customer Payments)",
    category: "payments",
    scope: "tenant",
    authType: "key_pair",
    description: "Tenant-owned Razorpay account for collecting customer advances & invoices (separate from YUVI SaaS billing).",
    fields: [
      { key: "keyId", label: "Razorpay Key ID", secret: false, placeholder: "rzp_test_..." },
      { key: "keySecret", label: "Razorpay Key Secret", secret: true, placeholder: "Secret..." },
    ],
    oauthSupported: false,
    setupInstructions: "Use your own Razorpay Sandbox/Live API keys so customer payments settle directly to your business.",
  },
  {
    id: "activepieces",
    name: "Activepieces Automation",
    category: "crm",
    scope: "tenant",
    authType: "api_key",
    description: "Connect your workspace's Activepieces instance for custom CRM & productivity workflows.",
    fields: [
      { key: "baseUrl", label: "Instance URL", secret: false, placeholder: "https://cloud.activepieces.com" },
      { key: "apiKey", label: "Webhook / API Token", secret: true, placeholder: "ap_..." },
    ],
    oauthSupported: false,
    setupInstructions: "Provide your Activepieces workspace URL and API/webhook token.",
  },
  {
    id: "tavily",
    name: "Tavily Web Research",
    category: "research",
    scope: "both",
    authType: "api_key",
    description: "Real-time web search grounding for prospect research.",
    fields: [{ key: "apiKey", label: "Tavily API Key", secret: true, placeholder: "tvly-..." }],
    oauthSupported: false,
    setupInstructions: "Create an API key at app.tavily.com.",
  },
];

export function getVisibleProvidersForScope(scope: IntegrationScope): IntegrationProviderSpec[] {
  return INTEGRATION_PROVIDERS.filter((p) => p.scope === scope || p.scope === "both");
}

export async function listIntegrationsApi(params: {
  scope: IntegrationScope;
  tenantId?: string;
  accessToken?: string;
}): Promise<{ ok: boolean; connections: IntegrationConnectionSummary[]; error?: string }> {
  try {
    const qs = new URLSearchParams({ scope: params.scope });
    if (params.tenantId) qs.set("tenantId", params.tenantId);
    const res = await fetch(`/api/integrations/list?${qs.toString()}`, {
      headers: params.accessToken ? { Authorization: `Bearer ${params.accessToken}` } : {},
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, connections: [], error: data.error || `HTTP ${res.status}` };
    return { ok: true, connections: data.connections || [] };
  } catch (err) {
    return { ok: false, connections: [], error: err instanceof Error ? err.message : String(err) };
  }
}

export async function connectIntegrationApi(params: {
  scope: IntegrationScope;
  tenantId?: string;
  providerId: string;
  credentials: Record<string, string>;
  accountLabel?: string;
  billingAttribution?: BillingAttribution;
  accessToken?: string;
}): Promise<{ ok: boolean; connection?: IntegrationConnectionSummary; error?: string }> {
  try {
    const res = await fetch("/api/integrations/connect", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(params.accessToken ? { Authorization: `Bearer ${params.accessToken}` } : {}),
      },
      body: JSON.stringify({
        scope: params.scope,
        tenantId: params.tenantId,
        providerId: params.providerId,
        credentials: params.credentials,
        accountLabel: params.accountLabel,
        billingAttribution: params.billingAttribution || (params.scope === "platform" ? "yuvi_managed" : "customer_byok"),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return { ok: false, error: data.error || `HTTP ${res.status}` };
    return { ok: true, connection: data.connection };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function testIntegrationApi(params: {
  scope: IntegrationScope;
  tenantId?: string;
  providerId: string;
  accessToken?: string;
}): Promise<{ ok: boolean; status?: ConnectionStatus; detail?: string; error?: string }> {
  try {
    const res = await fetch("/api/integrations/test", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(params.accessToken ? { Authorization: `Bearer ${params.accessToken}` } : {}),
      },
      body: JSON.stringify({ scope: params.scope, tenantId: params.tenantId, providerId: params.providerId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || `HTTP ${res.status}` };
    return { ok: Boolean(data.ok), status: data.status, detail: data.detail, error: data.error };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function revokeIntegrationApi(params: {
  scope: IntegrationScope;
  tenantId?: string;
  providerId: string;
  accessToken?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch("/api/integrations/revoke", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(params.accessToken ? { Authorization: `Bearer ${params.accessToken}` } : {}),
      },
      body: JSON.stringify({ scope: params.scope, tenantId: params.tenantId, providerId: params.providerId }),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok && Boolean(data.ok), error: data.error };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
