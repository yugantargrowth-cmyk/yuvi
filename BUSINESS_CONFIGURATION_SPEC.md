# YUVI — BUSINESS CONFIGURATION SPECIFICATION (`BUSINESS_CONFIGURATION_SPEC.md`)
**Module:** `artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/config/businessConfig.ts`

---

## 1. Architecture Overview
YUVI separates the **Common Engine** (lead factory, triage, research, needs analysis, proposal composer, PPTX builder, outreach cadence, project delivery, finance/UPI, agent loop) from **Business-Specific Configuration** (`BusinessConfiguration`).

Any supported business loads an active `BusinessConfiguration` into `setActiveBusinessConfig(config)` (backed by workspace-scoped storage). All engines read dynamically from `getActiveBusinessConfig()`.

---

## 2. Configuration Schema

### A. `BusinessProfileConfig` (`config.profile`)
| Field | Type | Description |
|---|---|---|
| `businessName` | `string` | Legal or operating brand name |
| `ownerName` | `string` | Founder / primary operator name |
| `industry` | `string` | Industry classification |
| `businessType` | `BusinessType` | `"agency" \| "furniture" \| "local_service" \| "consultant" \| "startup" \| "smb"` |
| `location` | `object` | `{ city, state, country, operatingRegions[] }` |
| `description` | `string` | Concise positioning & value proposition |
| `productsAndServices` | `AgentService[]` | Configurable offerings with `id`, `name`, `description`, `targetAudience`, `pricing`, `deliveryTimeline`, `pitchAngle`, `tags` |
| `targetCustomers` | `string[]` | Ideal customer segments |
| `businessGoals` | `object` | `{ goalAmount, goalPeriod, currency }` |
| `brandIdentity` | `object` | `{ primaryColor, secondaryColor, accentColor, tagline }` |

### B. `BusinessRulesConfig` (`config.rules`)
- **`leadQualificationCriteria`**: `targetIndustries[]`, `targetLocations[]`, `highTicketKeywords[]`, `disqualificationTriggers[]`, `requireWebsite`, `requirePhone`, `minReviewsForEstablished`. Consumed by `leadTriageEngine.ts`.
- **`salesStages`**: Custom pipeline stages per business type (e.g., `INQUIRY -> SHOWROOM_VISIT -> MEASUREMENT -> QUOTE_SENT -> ADVANCE_PAID -> IN_PRODUCTION -> INSTALLED`).
- **`communicationRules`**: `tone`, `language`, `dailySendCap`, `sendWindowStart`, `sendWindowEnd`, `senderSignature`. Consumed by `hunterOutreach.ts` & `cadenceEngine.ts`.
- **`proposalTemplates`**: `defaultAdvancePercent`, `defaultValidityDays`, `termsFooter`. Consumed by `needsAnalysisEngine.ts` & `proposalComposer.ts`.
- **`projectWorkflows`**: `stages[]`, `maxActiveBuilds`, `requireAdvancePaymentGate`.
- **`operationalInstructions`**: Business-specific guardrails injected into AI prompts.
- **`terminology`**: `{ leadLabel, clientLabel, dealLabel, projectLabel }`.

### C. `AIConfiguration` (`config.ai`)
- `businessInstructions`: Master system instruction for the AI assistant.
- `enabledTools`: Allowlist of registered tool names in `TOOL_REGISTRY`.
- `enabledSkills`: Allowlist of skills in `SkillRegistry`.
- `enabledModules`: Sidebar/navigation modules enabled for this workspace.
- `aiProvider`: `{ provider: "groq", modelId }`.
- `approvalRequirements`: `{ requireOutreachApproval, requireProposalApproval, requirePaymentApproval }`.
- `outputPreferences`: `{ concise, includeEvidenceCitations, language }`.
- `knowledgeArticles`: Workspace-scoped `KnowledgeArticle[]`. Consumed by `knowledgeBase.ts`.

### D. `IntegrationsConfig` (`config.integrations`)
- `crmDataSources`: `("csv" | "supabase" | "manual")[]`.
- `communicationServices`: `("whatsapp_deeplink" | "email_draft" | "phone_call")[]`.
- `paymentConfig`: `{ upiVpa, gstEnabled, gstRate, currency }`. Consumed by `upiEngine.ts` & `proposalComposer.ts`.
- `researchServices`: `{ websiteScan, pageSpeed, googlePlaces }`.

---

## 3. Built-in Industry Presets (`BUSINESS_PRESETS`)
- `agency` — Digital Marketing / Creative Agency (Yugantar Growth default)
- `furniture` — Furniture & Interior Studio (e.g. Jangid Furniture Studio)
- `local_service` — Local Service Provider / Clinic (e.g. Apex Dental & Aesthetic Studio)
- `consultant` — Consultant / Advisory Practice
- `startup` — Small Startup / SaaS
- `smb` — General Small / Medium Business
