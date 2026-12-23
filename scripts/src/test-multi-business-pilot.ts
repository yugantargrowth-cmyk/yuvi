import assert from "node:assert";
import {
  BUSINESS_PRESETS,
  createBusinessConfigFromPreset,
  getActiveBusinessConfig,
  resetActiveBusinessConfig,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/config/businessConfig.ts";
import {
  createWorkspace,
  switchWorkspace,
  listWorkspaces,
  readWorkspaceData,
  writeWorkspaceData,
  resetWorkspaceStorageForTests,
} from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/workspace/workspaceManager.ts";
import { triageLead } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/sales/leadTriageEngine.ts";
import { composeProposal } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/sales/proposalComposer.ts";
import { generateHunterPitch } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/outreach/hunterOutreach.ts";
import { buildKnowledgeContextPrompt } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/knowledgeBase.ts";
import { runAgentLoop } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/execution/agentLoop.ts";
import { generateUpiPaymentDetails } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/finance/upiEngine.ts";
import type { NormalizedLead } from "../../artifacts/mockup-sandbox/src/components/mockups/yuvi/lib/types/sales.ts";

let passed = 0;
let failed = 0;

function check(condition: boolean, label: string) {
  if (condition) {
    console.log(`  ✓ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${label}`);
    failed++;
  }
}

function makeEvidence(leadId: string) {
  const now = new Date().toISOString();
  return [
    {
      id: `ev_${leadId}_1`,
      leadId,
      source: "website" as const,
      claim: "Mobile WhatsApp CTA",
      value: "No WhatsApp CTA found",
      label: "VERIFIED" as const,
      confidence: 0.95,
      fetchedAt: now,
    },
    {
      id: `ev_${leadId}_2`,
      leadId,
      source: "pagespeed" as const,
      claim: "Mobile LCP",
      value: "3.8s",
      label: "OBSERVED" as const,
      confidence: 0.9,
      fetchedAt: now,
    },
  ];
}

async function run() {
  console.log("==================================================================");
  console.log("🧪 STARTING MISSION 6: 3-PILOT MULTI-BUSINESS VALIDATION SUITE");
  console.log("==================================================================");

  resetWorkspaceStorageForTests();

  // ----------------------------------------------------------------
  // 1. ONBOARD 3 DISTINCT BUSINESS PROFILES
  // ----------------------------------------------------------------
  console.log("\n👉 Suite 1: Multi-Business Onboarding & Presets");

  const yugantarCfg = createBusinessConfigFromPreset("agency", {
    workspaceId: "ws_pilot_yugantar",
  });
  const jfsCfg = createBusinessConfigFromPreset("furniture", {
    workspaceId: "ws_pilot_jfs",
    upiVpa: "jangid@okaxis",
  });
  // Disable compose_proposal in Apex Dental to test per-workspace tool permissions
  const dentalCfg = createBusinessConfigFromPreset("local_service", {
    workspaceId: "ws_pilot_dental",
  });
  dentalCfg.ai.enabledTools = dentalCfg.ai.enabledTools.filter((t) => t !== "compose_proposal");
  dentalCfg.ai.knowledgeArticles = [
    {
      id: "kb_dental_1",
      category: "SERVICES",
      title: "Clear Aligner & Smile Design Policy",
      summary: "3D intraoral scan included in ₹1,500 initial consultation.",
      details: "All aligner cases start with a 3D digital scan at Prahlad Nagar studio.",
      tags: ["aligners", "dental"],
      lastUpdated: "2026-12-23",
    },
  ];

  const wsYugantar = createWorkspace(yugantarCfg, "owner_1");
  const wsJfs = createWorkspace(jfsCfg, "owner_2");
  const wsDental = createWorkspace(dentalCfg, "owner_3");

  check(listWorkspaces().length >= 3, "Created 3 distinct business workspaces");
  check(wsYugantar.name === "Yugantar Growth", "Pilot 1 workspace: Yugantar Growth");
  check(wsJfs.name === "Jangid Furniture Studio", "Pilot 2 workspace: Jangid Furniture Studio");
  check(wsDental.name === "Apex Dental & Aesthetic Studio", "Pilot 3 workspace: Apex Dental & Aesthetic Studio");

  // ----------------------------------------------------------------
  // 2. STRICT TENANT ISOLATION
  // ----------------------------------------------------------------
  console.log("\n👉 Suite 2: Tenant Data Isolation");

  const yugantarLead: NormalizedLead = {
    id: "lead_p1_01",
    companyName: "Gujarat Industrial Valves",
    contactPerson: "Ramesh Patel",
    phone: "+919825011111",
    email: "ramesh@gujvalves.in",
    websiteUrl: "http://gujvalves.in",
    city: "Ahmedabad",
    state: "Gujarat",
    country: "India",
    industry: "Industrial Manufacturing",
    category: "Manufacturing",
    status: "NEW",
    score: 85,
    tier: "A",
    notes: "Needs digital foundation",
    rawRecord: {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    recommendedChannel: "WHATSAPP",
    verifiedClaims: [],
    researchEvidence: makeEvidence("lead_p1_01"),
  };

  const jfsLead: NormalizedLead = {
    id: "lead_p2_01",
    companyName: "Mehta Villa Bungalow Project",
    contactPerson: "Ar. Kavita Mehta",
    phone: "+919825022222",
    email: "kavita@mehtadesign.in",
    websiteUrl: "https://mehtadesign.in",
    city: "SG Highway, Ahmedabad",
    state: "Gujarat",
    country: "India",
    industry: "Interior Architecture",
    category: "Architect",
    status: "NEW",
    score: 90,
    tier: "A",
    notes: "Looking for custom teak living suite",
    rawRecord: {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    recommendedChannel: "WHATSAPP",
    verifiedClaims: [],
    researchEvidence: makeEvidence("lead_p2_01"),
  };

  const dentalLead: NormalizedLead = {
    id: "lead_p3_01",
    companyName: "Riya Desai (Smile Inquiry)",
    contactPerson: "Riya Desai",
    phone: "+919825033333",
    email: "riya@example.com",
    websiteUrl: "",
    city: "Prahlad Nagar",
    state: "Gujarat",
    country: "India",
    industry: "Patient Inquiry",
    category: "Dental",
    status: "NEW",
    score: 82,
    tier: "A",
    notes: "Interested in clear aligners",
    rawRecord: {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    recommendedChannel: "WHATSAPP",
    verifiedClaims: [],
    researchEvidence: makeEvidence("lead_p3_01"),
  };

  writeWorkspaceData(wsYugantar.id, "normalized_leads", [yugantarLead]);
  writeWorkspaceData(wsJfs.id, "normalized_leads", [jfsLead]);
  writeWorkspaceData(wsDental.id, "normalized_leads", [dentalLead]);

  const readY = readWorkspaceData<NormalizedLead[]>(wsYugantar.id, "normalized_leads", []);
  const readJ = readWorkspaceData<NormalizedLead[]>(wsJfs.id, "normalized_leads", []);
  const readD = readWorkspaceData<NormalizedLead[]>(wsDental.id, "normalized_leads", []);

  check(readY.length === 1 && readY[0].id === "lead_p1_01", "Yugantar workspace only sees its own lead");
  check(readJ.length === 1 && readJ[0].id === "lead_p2_01", "Jangid Furniture workspace only sees its own lead");
  check(readD.length === 1 && readD[0].id === "lead_p3_01", "Apex Dental workspace only sees its own lead");
  check(!readJ.some((l) => l.id === "lead_p1_01"), "Zero cross-tenant lead leakage between Pilot 1 and Pilot 2");
  check(!readD.some((l) => l.id === "lead_p2_01"), "Zero cross-tenant lead leakage between Pilot 2 and Pilot 3");

  // ----------------------------------------------------------------
  // 3. BUSINESS-SPECIFIC ENGINE ADAPTATION
  // ----------------------------------------------------------------
  console.log("\n👉 Suite 3: Engine Adaptation Across 3 Pilots");

  // Pilot 1: Yugantar Growth
  switchWorkspace(wsYugantar.id);
  check(getActiveBusinessConfig().profile.businessName === "Yugantar Growth", "Active config switched to Yugantar Growth");
  const prop1 = composeProposal(yugantarLead);
  check(prop1.printHtml.includes("YUGANTAR GROWTH"), "Pilot 1 proposal branded for Yugantar Growth");
  check(prop1.proposal.totalAmount === 7999, `Pilot 1 proposal uses Digital Foundation pricing (₹7,999, got ₹${prop1.proposal.totalAmount})`);
  const upi1 = generateUpiPaymentDetails({ amount: 7999, note: "Test" });
  check(upi1.vpa === "UPI not configured", "Pilot 1 fails closed when UPI VPA is unset");

  // Pilot 2: Jangid Furniture Studio
  switchWorkspace(wsJfs.id);
  check(getActiveBusinessConfig().profile.businessName === "Jangid Furniture Studio", "Active config switched to Jangid Furniture Studio");
  const triage2 = triageLead(jfsLead);
  check(triage2.decision === "qualified", `Pilot 2 lead triaged as qualified (score: ${triage2.fitScore})`);
  const prop2 = composeProposal(jfsLead);
  check(prop2.printHtml.includes("JANGID FURNITURE STUDIO"), "Pilot 2 proposal branded for Jangid Furniture Studio");
  check(prop2.proposal.title.includes("Custom Living Room Suite"), `Pilot 2 proposal prescribes furniture package (${prop2.proposal.title})`);
  check(prop2.proposal.totalAmount === 145000, `Pilot 2 proposal uses furniture pricing (₹145,000, got ₹${prop2.proposal.totalAmount})`);
  const pitch2 = generateHunterPitch(jfsLead);
  check(pitch2.whatsappPitch.includes("Jangid Furniture Studio"), "Pilot 2 outreach copy uses Jangid Furniture Studio");
  check(pitch2.whatsappPitch.includes("Rajesh"), "Pilot 2 outreach copy uses owner Rajesh");
  const upi2 = generateUpiPaymentDetails({ amount: 72500, note: "Furniture Advance" });
  check(upi2.vpa === "jangid@okaxis" && upi2.payeeName === "Jangid Furniture Studio", "Pilot 2 UPI uses workspace VPA and payeeName");

  // Pilot 3: Apex Dental & Aesthetic Studio
  switchWorkspace(wsDental.id);
  const kbPrompt3 = buildKnowledgeContextPrompt();
  check(kbPrompt3.includes("APEX DENTAL & AESTHETIC STUDIO KNOWLEDGE BASE"), "Pilot 3 knowledge prompt reflects Apex Dental");
  check(kbPrompt3.includes("Clear Aligner & Smile Design Policy"), "Pilot 3 knowledge prompt injects custom workspace docs");
  const prop3 = composeProposal(dentalLead);
  check(prop3.printHtml.includes("APEX DENTAL & AESTHETIC STUDIO"), "Pilot 3 proposal branded for Apex Dental");
  check(prop3.proposal.totalAmount === 65000 || prop3.proposal.totalAmount === 1500, `Pilot 3 proposal uses dental pricing (got ₹${prop3.proposal.totalAmount})`);

  // ----------------------------------------------------------------
  // 4. ADAPTIVE AI LOOP & PERMISSION BOUNDARIES
  // ----------------------------------------------------------------
  console.log("\n👉 Suite 4: Adaptive AI Assistant & Tool Permissions");

  // In Pilot 3, compose_proposal is disabled in workspace config
  const blockedLoop = await runAgentLoop("Research Riya Desai and draft a proposal", {
    leads: [dentalLead],
    proposals: [],
    invoices: [],
    clients: [],
    callQueue: [],
    approvals: [],
  });
  const proposalStep = blockedLoop.plan.find((s) => s.toolName === "compose_proposal");
  check(
    Boolean(proposalStep && proposalStep.status === "FAILED" && proposalStep.error?.includes("disabled")),
    "AgentLoop enforces workspace tool permissions (blocks disabled compose_proposal in Pilot 3)"
  );

  // In Pilot 2, compose_proposal is enabled
  switchWorkspace(wsJfs.id);
  const allowedLoop = await runAgentLoop("Research Mehta Villa and draft a proposal", {
    leads: [jfsLead],
    proposals: [],
    invoices: [],
    clients: [],
    callQueue: [],
    approvals: [],
  });
  const allowedPropStep = allowedLoop.plan.find((s) => s.toolName === "compose_proposal");
  check(
    Boolean(allowedPropStep && allowedPropStep.status === "COMPLETED"),
    "AgentLoop executes enabled compose_proposal in Pilot 2"
  );

  resetActiveBusinessConfig();

  console.log("\n==================================================================");
  console.log(`🎉 MULTI-BUSINESS PILOT VALIDATION COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log("==================================================================");

  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("Pilot validation crashed:", err);
  process.exit(1);
});
