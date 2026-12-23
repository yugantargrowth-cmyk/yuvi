import crypto from "node:crypto";
import {
  assertTenantAccess,
  createIdentityContext,
  sanitizeRegistrationRole,
  getAuditLogs,
  type IdentityContext,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/auth/rbacEngine.ts";
import {
  getPlatformOverview,
  adminSetTenantStatus,
  adminInspectTenantSupport,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/admin/adminEngine.ts";
import {
  provisionNewBusinessTenant,
  createEmployeeInvitation,
  acceptEmployeeInvitation,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/onboarding/provisioningEngine.ts";
import {
  ingestTenantKnowledgeDocument,
  hybridRetrieveForTenant,
  inspectAndValidateArchiveEntries,
  deleteTenantKnowledgeDocument,
  listTenantKnowledgeDocuments,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/knowledge/knowledgeEngine.ts";
import {
  registerTenantSkill,
  setTenantSkillEnabled,
  validateSkillExecution,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/skills/tenantSkillEngine.ts";
import {
  sanitizeObjectSecrets,
  sanitizeSecretString,
  TenantIdempotencyManager,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/security/victorSecurity.ts";
import {
  checkTenantEntitlement,
  applyVerifiedBillingWebhook,
  recordTenantUsage,
  getTenantUsageSummary,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/billing/subscriptionEngine.ts";
import { runAgentLoop } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/execution/agentLoop.ts";
import { switchWorkspace, resetWorkspaceStorageForTests } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/workspace/workspaceManager.ts";
import { verifyWebhookSignature } from "../../api/billing/[action].js";

let passed = 0;
let failed = 0;

function check(cond: boolean, label: string) {
  if (cond) {
    console.log(`  ✓ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${label}`);
    failed++;
  }
}

async function run() {
  console.log("==================================================================");
  console.log("🧪 STARTING MISSION 15: UNIVERSAL SAAS SECURITY & E2E VALIDATION");
  console.log("==================================================================");

  resetWorkspaceStorageForTests();

  // ----------------------------------------------------------------
  // 1. SUPER ADMIN & PRIVILEGE ESCALATION DEFENSE
  // ----------------------------------------------------------------
  console.log("\n👉 Suite 1: Identity, RBAC & Privilege Escalation Prevention");

  const escalatedRole = sanitizeRegistrationRole("SUPER_ADMIN");
  check(escalatedRole !== ("SUPER_ADMIN" as any), "Customer registration cannot escalate to SUPER_ADMIN");

  const superAdmin: IdentityContext = {
    userId: "sa_owner_01",
    email: "founder@yuvi.ai",
    fullName: "Platform Owner",
    isSuperAdmin: true,
    memberships: [],
    activeTenantId: null,
  };

  // Provision 3 pilot tenants + 1 custom business outside presets
  const pilot1 = provisionNewBusinessTenant({
    ownerEmail: "shlok@yugantargrowth.com",
    ownerName: "Shlok Pandya",
    businessName: "Yugantar Growth",
    businessType: "agency",
    planId: "professional",
  });
  const pilot2 = provisionNewBusinessTenant({
    ownerEmail: "rajesh@jangidfurniture.in",
    ownerName: "Rajesh Jangid",
    businessName: "Jangid Furniture Studio",
    businessType: "furniture",
    planId: "starter",
  });
  const pilot3 = provisionNewBusinessTenant({
    ownerEmail: "meera@apexdental.in",
    ownerName: "Dr. Meera Shah",
    businessName: "Apex Dental & Aesthetic Studio",
    businessType: "local_service",
    planId: "professional",
  });
  const customBiz = provisionNewBusinessTenant({
    ownerEmail: "vikram@solargridepc.in",
    ownerName: "Vikram Desai",
    businessName: "SolarGrid EPC Solutions",
    businessType: "smb",
    industry: "Renewable Energy & Solar EPC",
    city: "Surat",
    state: "Gujarat",
    planId: "enterprise",
  });

  // Ordinary owner CANNOT access Super Admin Control Center
  let adminBlocked = false;
  try {
    getPlatformOverview(pilot1.identity);
  } catch {
    adminBlocked = true;
  }
  check(adminBlocked, "Ordinary BUSINESS_OWNER blocked from Super Admin Control Center");

  const overview = getPlatformOverview(superAdmin);
  check(overview.totalBusinesses >= 4, `Super Admin sees all provisioned businesses (${overview.totalBusinesses})`);

  // ----------------------------------------------------------------
  // 2. INVITATIONS & 4-LEVEL RBAC
  // ----------------------------------------------------------------
  console.log("\n👉 Suite 2: Employee Invitations & RBAC");

  const inv = createEmployeeInvitation({
    tenantId: pilot2.tenantId,
    email: "sales@jangidfurniture.in",
    requestedRole: "EMPLOYEE",
    invitedByUserId: pilot2.identity.userId,
  });
  const emp = acceptEmployeeInvitation({ inviteToken: inv.inviteToken, fullName: "Amit Sales" });

  check(
    assertTenantAccess(emp.identity, pilot2.tenantId, "leads:read").allowed,
    "Level 4 EMPLOYEE can read leads in own tenant"
  );
  check(
    !assertTenantAccess(emp.identity, pilot2.tenantId, "billing:manage").allowed,
    "Level 4 EMPLOYEE blocked from billing:manage"
  );

  // ----------------------------------------------------------------
  // 3. ADVERSARIAL CROSS-TENANT ATTACKS
  // ----------------------------------------------------------------
  console.log("\n👉 Suite 3: Adversarial Cross-Tenant Isolation");

  const crossTenantRead = assertTenantAccess(pilot2.identity, pilot1.tenantId, "leads:read");
  check(!crossTenantRead.allowed, "Tenant 2 owner blocked from reading Tenant 1 leads");

  const crossTenantWrite = assertTenantAccess(emp.identity, pilot1.tenantId, "leads:write");
  check(!crossTenantWrite.allowed, "Tenant 2 employee blocked from writing to Tenant 1");

  const supportInspect = adminInspectTenantSupport(superAdmin, pilot2.tenantId, "Customer ticket #402");
  check(supportInspect.allowed, "Super Admin audited support access allowed");
  check(
    getAuditLogs({ tenantId: pilot2.tenantId }).some((l) => l.action === "SUPPORT_INSPECT_TENANT"),
    "Super Admin support access recorded in immutable audit log"
  );

  // ----------------------------------------------------------------
  // 4. THALOS KNOWLEDGE INGESTION, ZIP SECURITY & HYBRID RAG
  // ----------------------------------------------------------------
  console.log("\n👉 Suite 4: Knowledge Ingestion, ZIP Security & Hybrid RAG");

  const zipReport = inspectAndValidateArchiveEntries(pilot1.tenantId, [
    { relativePath: "../../etc/passwd", content: "root:x:0:0" },
    { relativePath: "C:\\Windows\\System32\\cmd.exe", content: "MZ" },
    { relativePath: "malware.ps1", content: "Invoke-Expression" },
    { relativePath: "bomb.txt", content: "A".repeat(2000), compressedSizeBytes: 1, uncompressedSizeBytes: 2000 },
    { relativePath: "docs/agency-playbook.md", content: "Yugantar Growth 48-hour Digital Foundation SOP." },
  ]);

  check(!zipReport.securityChecks.pathTraversalSafe, "ZIP security caught path traversal & drive-letter attack");
  check(!zipReport.securityChecks.maliciousFilesFiltered, "ZIP security blocked .ps1 executable");
  check(!zipReport.securityChecks.zipBombSafe, "ZIP security blocked >100x compression ratio bomb");
  check(zipReport.accepted.length === 1 && zipReport.accepted[0].relativePath === "docs/agency-playbook.md", "ZIP accepted only safe document");

  const docA = ingestTenantKnowledgeDocument({
    tenantId: pilot1.tenantId,
    title: "Yugantar Pricing Secret",
    filename: "pricing.md",
    content: "Yugantar Growth confidential retainer pricing is ₹14,999/month for Gujarat B2B.",
  });
  const docB = ingestTenantKnowledgeDocument({
    tenantId: pilot2.tenantId,
    title: "Jangid Teak Care Guide",
    filename: "teak-care.md",
    content: "Jangid Furniture Studio uses Burma Teak with matte melamine finish and 10-year warranty.",
  });

  const ragA = hybridRetrieveForTenant(pilot1.tenantId, "Burma Teak warranty");
  check(ragA.length === 0 || !ragA.some((r) => r.documentId === docB.id), "Cross-tenant RAG attack blocked: Pilot 1 cannot retrieve Pilot 2 chunks");

  const ragB = hybridRetrieveForTenant(pilot2.tenantId, "Burma Teak warranty");
  check(ragB.length > 0 && ragB[0].documentId === docB.id, "Pilot 2 Hybrid RAG retrieves its own Burma Teak document with citation");

  check(deleteTenantKnowledgeDocument(pilot1.tenantId, docA.id), "Tenant can delete its own knowledge document");
  check(listTenantKnowledgeDocuments(pilot1.tenantId).length === 0, "Deleted document removed from tenant index");

  // ----------------------------------------------------------------
  // 5. SKILL GOVERNANCE & VICTOR SECURITY
  // ----------------------------------------------------------------
  console.log("\n👉 Suite 5: Skill Governance, SecretSanitizer & Idempotency");

  registerTenantSkill({
    id: "custom-solar-sizing",
    tenantId: customBiz.tenantId,
    name: "Solar KW Sizing Guide",
    version: "1.0.0",
    description: "Declarative kW sizing checklist for SolarGrid EPC",
    instructions: "Calculate roof area sq.ft / 100 = kW capacity.",
    requiredPermissions: ["leads:read"],
    requiredTools: [],
    enabled: true,
    isDeclarativeOnly: true,
  });

  const skillOk = validateSkillExecution(customBiz.tenantId, "custom-solar-sizing", ["leads:read"]);
  check(skillOk.allowed && skillOk.skill?.isDeclarativeOnly === true, "Custom tenant skill is declarative-only and permission-checked");

  setTenantSkillEnabled(customBiz.tenantId, "custom-solar-sizing", false);
  check(!validateSkillExecution(customBiz.tenantId, "custom-solar-sizing", ["leads:read"]).allowed, "Disabled skill blocked from execution");

  const sanitized = sanitizeObjectSecrets({
    apiKey: "gsk_1234567890abcdef123456",
    note: "Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig",
  });
  check(sanitized.apiKey === "[REDACTED]" && !sanitized.note.includes("eyJhbG"), "Victor SecretSanitizer redacted API key & JWT");

  const idem = new TenantIdempotencyManager();
  check(idem.begin(pilot1.tenantId, "key_1", { a: 1 }).allowed, "Idempotency allows first execution");
  check(!idem.begin(pilot1.tenantId, "key_1", { a: 2 }).allowed, "Idempotency blocks conflicting payload reuse");

  // ----------------------------------------------------------------
  // 6. SUBSCRIPTION ENTITLEMENTS & BILLING WEBHOOKS
  // ----------------------------------------------------------------
  console.log("\n👉 Suite 6: Subscription Entitlements & Webhook Signature Verification");

  // Pilot 2 is on Starter (does NOT include hybrid_rag or pptx_decks)
  check(!checkTenantEntitlement(pilot2.tenantId, "pptx_decks").allowed, "Starter plan blocks pptx_decks entitlement");
  check(checkTenantEntitlement(pilot1.tenantId, "pptx_decks").allowed, "Professional plan allows pptx_decks entitlement");

  // Quota check
  check(
    !checkTenantEntitlement(pilot2.tenantId, "leads", { metric: "leads", currentCount: 500 }).allowed,
    "Starter plan enforces 500 lead quota limit"
  );

  // Webhook signature verification
  const secret = "test_rzp_secret_12345";
  const payload = JSON.stringify({ event: "payment.captured", tenantId: pilot2.tenantId });
  const validSig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  check(verifyWebhookSignature(payload, validSig, secret), "Valid Razorpay HMAC-SHA256 webhook signature verified");
  check(!verifyWebhookSignature(payload, "deadbeef".repeat(8), secret), "Forged webhook signature rejected");

  const whRes = applyVerifiedBillingWebhook({
    eventType: "subscription.activated",
    tenantId: pilot2.tenantId,
    planId: "professional",
    amountInr: 4999,
    providerPaymentId: "pay_test_001",
    mode: "test",
  });
  check(whRes.ok && whRes.status === "ACTIVE", "Verified webhook upgrades/activates tenant subscription");
  check(checkTenantEntitlement(pilot2.tenantId, "pptx_decks").allowed, "Upgraded Professional plan unlocks pptx_decks");

  // Suspend tenant via Admin Control Center -> blocks entitlements
  adminSetTenantStatus(superAdmin, pilot2.tenantId, "SUSPENDED");
  check(!checkTenantEntitlement(pilot2.tenantId, "crm").allowed, "Suspended tenant blocked from all entitlements");

  // Usage tracking
  recordTenantUsage(pilot1.tenantId, "ai_calls", 5, 1.25);
  check(getTenantUsageSummary(pilot1.tenantId).totalAiCalls === 5, "Tenant AI usage recorded accurately");

  // ----------------------------------------------------------------
  // 7. INTEGRATED AGENTLOOP WITH RAG + RBAC + CUSTOM BUSINESS
  // ----------------------------------------------------------------
  console.log("\n👉 Suite 7: Integrated AgentLoop (RAG + RBAC + Custom Business)");

  switchWorkspace(customBiz.workspace.id);
  ingestTenantKnowledgeDocument({
    tenantId: customBiz.tenantId,
    title: "SolarGrid 10kW Commercial Package",
    filename: "solar-package.md",
    content: "SolarGrid EPC Solutions offers 10kW rooftop solar systems in Surat with 5-year AMC.",
  });

  const loopRes = await runAgentLoop(
    "What rooftop solar package do we offer in Surat?",
    {
      leads: [],
      proposals: [],
      invoices: [],
      clients: [],
      callQueue: [],
      approvals: [],
    },
    {
      identity: customBiz.identity,
      tenantId: customBiz.tenantId,
      idempotencyKey: "loop_solar_001",
    },
  );

  check(loopRes.success, "Custom business AgentLoop succeeded with authenticated IdentityContext");
  check(
    Boolean(loopRes.ragCitations && loopRes.ragCitations.length > 0 && loopRes.ragCitations[0].documentTitle.includes("SolarGrid")),
    "AgentLoop retrieved tenant-scoped Hybrid RAG citation for custom business"
  );

  console.log("\n==================================================================");
  console.log(`🎉 UNIVERSAL SAAS VALIDATION COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log("==================================================================");

  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("SaaS validation failed:", err);
  process.exit(1);
});
