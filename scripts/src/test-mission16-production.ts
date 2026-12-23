import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { verifyRazorpayPaymentSignature } from "../../api/billing/[action].js";
import {
  ingestTenantKnowledgeDocument,
  reindexTenantKnowledgeDocument,
  hybridRetrieveForTenant,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/knowledge/knowledgeEngine.ts";
import {
  provisionNewBusinessTenant,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/onboarding/provisioningEngine.ts";
import {
  checkTenantEntitlement,
  applyVerifiedBillingWebhook,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/billing/subscriptionEngine.ts";
import { runAgentLoop } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/execution/agentLoop.ts";
import { switchWorkspace, resetWorkspaceStorageForTests } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/workspace/workspaceManager.ts";
import { assertTenantAccess } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/auth/rbacEngine.ts";

// Import serverless handlers directly for HTTP contract verification
import bootstrapMod from "../../api/admin/bootstrap.js";
import tenantMod from "../../api/saas/tenant.js";
import billingMod from "../../api/billing/[action].js";
import embedMod from "../../api/knowledge/embed.js";

const bootstrapHandler = (bootstrapMod as any).default || bootstrapMod;
const tenantHandler = (tenantMod as any).default || tenantMod;
const checkoutHandler = (billingMod as any).handleCheckout || ((billingMod as any).default || billingMod);
const embedHandler = (embedMod as any).default || embedMod;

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

function mockRes() {
  const res: any = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k: string, v: string) { this.headers[k] = v; },
    status(code: number) { this.statusCode = code; return this; },
    json(data: any) { this.body = data; },
    end(raw?: string) {
      if (raw) {
        try { this.body = JSON.parse(raw); } catch { this.body = raw; }
      }
    },
  };
  return res;
}

async function run() {
  console.log("==================================================================");
  console.log("🧪 STARTING MISSION 16: REAL SAAS & PRODUCTION READINESS SUITE");
  console.log("==================================================================");

  resetWorkspaceStorageForTests();

  // 1. Database Schema & Rollback Verification
  console.log("\n👉 Phase 1 & 3: Schema pgvector, FTS & Rollback");
  const root = path.resolve(process.cwd(), "..");
  const schemaSql = fs.readFileSync(path.join(root, "lib/db/schema.sql"), "utf8");
  const rollbackExists = fs.existsSync(path.join(root, "lib/db/migrations/rollback_001_saas.sql"));

  check(schemaSql.includes("CREATE EXTENSION IF NOT EXISTS vector;"), "schema.sql enables pgvector extension");
  check(schemaSql.includes("fts_vector tsvector"), "schema.sql defines generated tsvector for FTS");
  check(schemaSql.includes("embedding_vec vector(1536)"), "schema.sql defines vector(1536) column");
  check(schemaSql.includes("CREATE OR REPLACE FUNCTION match_knowledge_chunks"), "schema.sql defines tenant-scoped match_knowledge_chunks RPC");
  check(rollbackExists, "Migration rollback script rollback_001_saas.sql exists");

  // 2. Serverless API Security & Fail-Closed Gates
  console.log("\n👉 Phase 2 & 4: Serverless Auth, Bootstrap & Billing Gates");

  const r1 = mockRes();
  await tenantHandler({ method: "GET", headers: {} }, r1);
  check(r1.statusCode === 401 || r1.statusCode === 503, `GET /api/saas/tenant rejects unauthenticated call (HTTP ${r1.statusCode})`);

  const prevBoot = process.env.SUPER_ADMIN_BOOTSTRAP_SECRET;
  delete process.env.SUPER_ADMIN_BOOTSTRAP_SECRET;
  const r2 = mockRes();
  await bootstrapHandler({ method: "POST", headers: {}, body: { email: "a@b.com" } }, r2);
  check(r2.statusCode === 503, "POST /api/admin/bootstrap fails closed (503) when secret unset");

  process.env.SUPER_ADMIN_BOOTSTRAP_SECRET = "super_secret_boot_xyz";
  const r3 = mockRes();
  await bootstrapHandler({ method: "POST", headers: { authorization: "Bearer wrong" }, body: { email: "a@b.com" } }, r3);
  check(r3.statusCode === 401, "POST /api/admin/bootstrap rejects wrong secret (401)");
  if (prevBoot) process.env.SUPER_ADMIN_BOOTSTRAP_SECRET = prevBoot;
  else delete process.env.SUPER_ADMIN_BOOTSTRAP_SECRET;

  const r4 = mockRes();
  await checkoutHandler({ method: "POST", headers: {}, body: { tenantId: "t1", amountInr: 1999 } }, r4);
  check(r4.statusCode === 503, "POST /api/billing/checkout fails closed (503) when Razorpay keys unconfigured");

  const rzpSecret = "rzp_test_secret_abc";
  const sig = crypto.createHmac("sha256", rzpSecret).update("order_123|pay_456").digest("hex");
  check(verifyRazorpayPaymentSignature("order_123", "pay_456", sig, rzpSecret), "Razorpay payment signature verified");
  check(!verifyRazorpayPaymentSignature("order_123", "pay_456", "00".repeat(32), rzpSecret), "Forged Razorpay payment signature rejected");

  const r5 = mockRes();
  await embedHandler({ method: "POST", headers: {}, body: { text: "Test embedding" } }, r5);
  check(r5.statusCode === 200 && r5.body.configured === false, "POST /api/knowledge/embed reports unconfigured cleanly without error");

  // 3. Knowledge Reindexing & Zero Cross-Tenant Retrieval
  console.log("\n👉 Phase 3: Reindexing & Cross-Tenant RAG");
  const p1 = provisionNewBusinessTenant({
    ownerEmail: "shlok@yugantargrowth.com",
    ownerName: "Shlok Pandya",
    businessName: "Yugantar Growth",
    businessType: "agency",
    planId: "professional",
  });
  const p2 = provisionNewBusinessTenant({
    ownerEmail: "rajesh@jangidfurniture.in",
    ownerName: "Rajesh Jangid",
    businessName: "Jangid Furniture Studio",
    businessType: "furniture",
    planId: "starter",
  });
  const p3 = provisionNewBusinessTenant({
    ownerEmail: "meera@apexdental.in",
    ownerName: "Dr. Meera Shah",
    businessName: "Apex Dental & Aesthetic Studio",
    businessType: "local_service",
    planId: "professional",
  });

  const doc = ingestTenantKnowledgeDocument({
    tenantId: p2.tenantId,
    title: "Showroom Wood Spec",
    filename: "wood-spec.md",
    content: "Burma teak and European oak veneers available at SG Highway showroom.",
  });
  const reindex = await reindexTenantKnowledgeDocument(p2.tenantId, doc.id);
  check(reindex.ok && reindex.chunksReindexed === 1, "Reindexed tenant knowledge document chunks");
  check(hybridRetrieveForTenant(p3.tenantId, "Burma teak").length === 0, "Pilot 3 cannot retrieve Pilot 2 reindexed chunks");

  // 4. PWA & Three-Business Independent Execution
  console.log("\n👉 Phase 5 & 6: PWA Manifest & Three-Business Pilot");
  const manifestPath = path.join(root, "artifacts/mockup-sandbox/public/manifest.webmanifest");
  const swPath = path.join(root, "artifacts/mockup-sandbox/public/sw.js");
  check(fs.existsSync(manifestPath) && fs.existsSync(swPath), "PWA manifest.webmanifest and sw.js exist");

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  check(Boolean(manifest.name && manifest.display === "standalone"), "PWA manifest configured for standalone installation");

  // Verify independent billing & AI execution across 3 pilots
  applyVerifiedBillingWebhook({
    eventType: "payment.failed",
    tenantId: p2.tenantId,
    amountInr: 1999,
    mode: "test",
  });
  check(checkTenantEntitlement(p2.tenantId, "crm").allowed, "Grace period allows temporary CRM access after failed payment");

  switchWorkspace(p3.workspace.id);
  ingestTenantKnowledgeDocument({
    tenantId: p3.tenantId,
    title: "Apex Dental Consultation SOP",
    filename: "consult-sop.md",
    content: "3D intraoral scan is included in the ₹1,500 initial consultation.",
  });
  const aiRes = await runAgentLoop("What is included in consultation?", {
    leads: [],
    proposals: [],
    invoices: [],
    clients: [],
    callQueue: [],
    approvals: [],
  }, {
    identity: p3.identity,
    tenantId: p3.tenantId,
  });
  check(aiRes.success && (aiRes.ragCitations?.length ?? 0) > 0, "Pilot 3 independent AI execution retrieves its own knowledge");
  check(!assertTenantAccess(p1.identity, p3.tenantId, "leads:read").allowed, "Pilot 1 blocked from accessing Pilot 3 tenant");

  console.log("\n==================================================================");
  console.log(`🎉 MISSION 16 PRODUCTION READINESS: ${passed} PASSED, ${failed} FAILED`);
  console.log("==================================================================");

  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("Mission 16 suite crashed:", err);
  process.exit(1);
});
