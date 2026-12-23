import {
  pgTable,
  text,
  integer,
  boolean,
  numeric,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";

// ====================================================================
// 0. MULTI-TENANT WORKSPACES & BUSINESS CONFIGURATION
// ====================================================================

export const workspacesTable = pgTable("workspaces", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  name: text("name").notNull(),
  businessType: text("business_type").notNull().default("agency"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const businessConfigsTable = pgTable("business_configs", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  workspaceId: text("workspace_id").notNull().references(() => workspacesTable.id, { onDelete: "cascade" }),
  version: text("version").notNull().default("2.0.0"),
  profile: jsonb("profile").notNull().default({}),
  rules: jsonb("rules").notNull().default({}),
  aiConfig: jsonb("ai_config").notNull().default({}),
  integrations: jsonb("integrations").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tenantsTable = pgTable("tenants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  industry: text("industry").notNull().default("smb"),
  status: text("status").notNull().default("ACTIVE"),
  planId: text("plan_id").notNull().default("starter"),
  ownerUserId: text("owner_user_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const platformUsersTable = pgTable("platform_users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  fullName: text("full_name").notNull().default(""),
  isSuperAdmin: boolean("is_super_admin").notNull().default(false),
  status: text("status").notNull().default("ACTIVE"),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tenantMembershipsTable = pgTable("tenant_memberships", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenantsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => platformUsersTable.id, { onDelete: "cascade" }),
  role: text("role").notNull().default("EMPLOYEE"),
  permissions: jsonb("permissions").notNull().default([]),
  status: text("status").notNull().default("ACTIVE"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const knowledgeDocumentsTable = pgTable("knowledge_documents", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenantsTable.id, { onDelete: "cascade" }),
  ownerId: text("owner_id").notNull().default("owner"),
  title: text("title").notNull(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  checksumSha256: text("checksum_sha256").notNull(),
  kind: text("kind").notNull().default("general_business"),
  category: text("category").notNull().default("general"),
  status: text("status").notNull().default("indexed"),
  version: integer("version").notNull().default(1),
  chunkCount: integer("chunk_count").notNull().default(0),
  sourceUrl: text("source_url"),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const knowledgeChunksTable = pgTable("knowledge_chunks", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenantsTable.id, { onDelete: "cascade" }),
  documentId: text("document_id").notNull().references(() => knowledgeDocumentsTable.id, { onDelete: "cascade" }),
  chunkIndex: integer("chunk_index").notNull(),
  content: text("content").notNull(),
  embedding: jsonb("embedding"),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ====================================================================
// 1. CORE PIPELINE & CRM TABLES
// ====================================================================

export const leadsTable = pgTable("leads", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  companyName: text("company_name").notNull(),
  websiteUrl: text("website_url"),
  phone: text("phone"),
  email: text("email"),
  contactPerson: text("contact_person"),
  city: text("city").default("Ahmedabad"),
  state: text("state").default("Gujarat"),
  country: text("country").default("India"),
  industry: text("industry"),
  status: text("status").notNull().default("NEW"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const leadTriageTable = pgTable("lead_triage", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").notNull().references(() => leadsTable.id, { onDelete: "cascade" }),
  fitScore: integer("fit_score").notNull().default(0),
  reasons: jsonb("reasons").notNull().default([]),
  decision: text("decision").notNull().default("maybe"),
  rulesetVersion: text("ruleset_version").notNull().default("v1.0"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sprintRunsTable = pgTable("sprint_runs", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  sprintId: text("sprint_id").notNull().unique(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  status: text("status").notNull().default("RUNNING"),
  totalLeads: integer("total_leads").notNull().default(0),
  processedCount: integer("processed_count").notNull().default(0),
  successfulCount: integer("successful_count").notNull().default(0),
  failedCount: integer("failed_count").notNull().default(0),
  skippedCount: integer("skipped_count").notNull().default(0),
  tierACount: integer("tier_a_count").notNull().default(0),
  tierBCount: integer("tier_b_count").notNull().default(0),
  tierCCount: integer("tier_c_count").notNull().default(0),
  tierDCount: integer("tier_d_count").notNull().default(0),
  pendingApprovalCount: integer("pending_approval_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ====================================================================
// 2. RESEARCH QUEUE & EVIDENCE MODEL
// ====================================================================

export const researchJobsTable = pgTable("research_jobs", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").notNull().references(() => leadsTable.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("QUEUED"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const evidenceTable = pgTable("evidence", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").notNull().references(() => leadsTable.id, { onDelete: "cascade" }),
  source: text("source").notNull(),
  claim: text("claim").notNull(),
  value: text("value").notNull(),
  label: text("label").notNull(),
  confidence: numeric("confidence").notNull().default("1.0"),
  url: text("url"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const researchMemoryTable = pgTable("research_memory", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").notNull().references(() => leadsTable.id, { onDelete: "cascade" }),
  claim: text("claim").notNull(),
  source: text("source").notNull(),
  sourceType: text("source_type").notNull(),
  confidence: numeric("confidence").notNull(),
  status: text("status").notNull(),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  isHistorical: boolean("is_historical").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const leadAuditsTable = pgTable("lead_audits", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").notNull().references(() => leadsTable.id, { onDelete: "cascade" }),
  websiteUrl: text("website_url"),
  isHttps: boolean("is_https").default(false),
  httpStatus: integer("http_status"),
  hasMobileViewport: boolean("has_mobile_viewport").default(false),
  pageTitle: text("page_title"),
  metaDescription: text("meta_description"),
  detectedPhones: jsonb("detected_phones").default([]),
  detectedWhatsapp: jsonb("detected_whatsapp").default([]),
  detectedEmails: jsonb("detected_emails").default([]),
  hasContactForm: boolean("has_contact_form").default(false),
  trustSignals: jsonb("trust_signals").default([]),
  socialLinks: jsonb("social_links").default({}),
  obviousIssues: jsonb("obvious_issues").default([]),
  auditedAt: timestamp("audited_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const leadQualificationsTable = pgTable("lead_qualifications", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").notNull().references(() => leadsTable.id, { onDelete: "cascade" }),
  tier: text("tier").notNull(),
  bottleneckIdentified: text("bottleneck_identified").notNull(),
  evidenceClaimRef: text("evidence_claim_ref").notNull(),
  primaryService: text("primary_service").notNull(),
  secondaryService: text("secondary_service"),
  strategicRationale: text("strategic_rationale").notNull(),
  recommendedChannel: text("recommended_channel").notNull(),
  confidence: numeric("confidence").notNull(),
  qualifiedAt: timestamp("qualified_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ====================================================================
// 3. OUTREACH CADENCE, REPLIES & OPT-OUTS
// ====================================================================

export const outreachDraftsTable = pgTable("outreach_drafts", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").notNull().references(() => leadsTable.id, { onDelete: "cascade" }),
  channel: text("channel").notNull(),
  messageContent: text("message_content").notNull(),
  callNotes: text("call_notes"),
  keyObservation: text("key_observation").notNull(),
  serviceAngle: text("service_angle").notNull(),
  ctaQuestion: text("cta_question").notNull(),
  deliveryStatus: text("delivery_status").notNull().default("STAGED_DRAFT"),
  draftedAt: timestamp("drafted_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const outreachStepsTable = pgTable("outreach_steps", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").notNull().references(() => leadsTable.id, { onDelete: "cascade" }),
  step: text("step").notNull(),
  draft: text("draft").notNull(),
  status: text("status").notNull().default("DRAFTED"),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  confirmedByUser: boolean("confirmed_by_user").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const repliesTable = pgTable("replies", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").notNull().references(() => leadsTable.id, { onDelete: "cascade" }),
  outcome: text("outcome").notNull(),
  note: text("note"),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const optOutsTable = pgTable("opt_outs", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  phone: text("phone").notNull().unique(),
  reason: text("reason"),
  optedOutAt: timestamp("opted_out_at", { withTimezone: true }).notNull().defaultNow(),
});

export const approvalsTable = pgTable("approvals", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  approvalToken: text("approval_token").notNull().unique(),
  leadId: text("lead_id").notNull().references(() => leadsTable.id, { onDelete: "cascade" }),
  companyName: text("company_name").notNull(),
  tier: text("tier").notNull(),
  classificationReason: text("classification_reason"),
  evidenceSummary: text("evidence_summary"),
  recommendedService: text("recommended_service"),
  exactMessageVersion: text("exact_message_version"),
  callNotes: text("call_notes"),
  researchTimestamp: timestamp("research_timestamp", { withTimezone: true }).notNull(),
  approvalStatus: text("approval_status").notNull().default("PENDING_APPROVAL"),
  approvedBy: text("approved_by"),
  decisionNotes: text("decision_notes"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ====================================================================
// 4. PROPOSALS, INVOICING & ADVANCE PAYMENT GATE
// ====================================================================

export const proposalsTable = pgTable("proposals", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").references(() => leadsTable.id, { onDelete: "set null" }),
  clientId: text("client_id"),
  proposalNumber: text("proposal_number").notNull(),
  title: text("title").notNull(),
  clientName: text("client_name").notNull(),
  contactPerson: text("contact_person"),
  phone: text("phone"),
  email: text("email"),
  status: text("status").notNull().default("DRAFT"),
  validUntil: timestamp("valid_until", { withTimezone: true }).notNull(),
  scopeSummary: text("scope_summary"),
  items: jsonb("items").notNull().default([]),
  subtotal: numeric("subtotal").notNull().default("0"),
  taxRate: numeric("tax_rate").notNull().default("0"),
  taxAmount: numeric("tax_amount").notNull().default("0"),
  totalAmount: numeric("total_amount").notNull().default("0"),
  currency: text("currency").notNull().default("INR"),
  timelineWeeks: integer("timeline_weeks").notNull().default(1),
  advancePercent: integer("advance_percent").notNull().default(100),
  paymentLink: text("payment_link"),
  evidenceIds: jsonb("evidence_ids").notNull().default([]),
  recommendedPackage: text("recommended_package"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const paymentsTable = pgTable("payments", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  proposalId: text("proposal_id").references(() => proposalsTable.id, { onDelete: "cascade" }),
  amount: numeric("amount").notNull(),
  utr: text("utr").notNull(),
  method: text("method").notNull().default("UPI"),
  paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ====================================================================
// 5. CLIENT DELIVERY & PROJECT NAVIGATOR
// ====================================================================

export const clientAccountsTable = pgTable("client_accounts", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").references(() => leadsTable.id, { onDelete: "set null" }),
  companyName: text("company_name").notNull(),
  contactPerson: text("contact_person"),
  phone: text("phone"),
  email: text("email"),
  websiteUrl: text("website_url"),
  city: text("city").default("Ahmedabad"),
  state: text("state").default("Gujarat"),
  country: text("country").default("India"),
  industry: text("industry").default("Commercial"),
  status: text("status").notNull().default("ACTIVE"),
  engagementType: text("engagement_type").notNull().default("PROJECT"),
  monthlyRetainer: numeric("monthly_retainer").default("0"),
  contractValue: numeric("contract_value").default("0"),
  startDate: timestamp("start_date", { withTimezone: true }).notNull().defaultNow(),
  endDate: timestamp("end_date", { withTimezone: true }),
  agreedScope: jsonb("agreed_scope").default([]),
  deliverables: jsonb("deliverables").default([]),
  milestones: jsonb("milestones").default([]),
  nextAction: text("next_action"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const projectsTable = pgTable("projects", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  clientId: text("client_id").references(() => clientAccountsTable.id, { onDelete: "cascade" }),
  proposalId: text("proposal_id").references(() => proposalsTable.id, { onDelete: "set null" }),
  package: text("package").notNull(),
  stage: text("stage").notNull().default("INTAKE"),
  priority: text("priority").notNull().default("NORMAL"),
  dueDate: timestamp("due_date", { withTimezone: true }),
  nextAction: text("next_action").notNull(),
  waitingOn: text("waiting_on").notNull().default("NONE"),
  contextPack: jsonb("context_pack").notNull().default({}),
  wipState: text("wip_state").notNull().default("ACTIVE"),
  queuePosition: integer("queue_position"),
  honestStartDate: timestamp("honest_start_date", { withTimezone: true }),
  paidGateOk: boolean("paid_gate_ok").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const projectNotesTable = pgTable("project_notes", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  projectId: text("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  kind: text("kind").notNull().default("DECISION"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ====================================================================
// 6. SETTINGS & SYSTEM CONFIGURATION
// ====================================================================

export const settingsTable = pgTable("settings", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  gstEnabled: boolean("gst_enabled").notNull().default(false),
  gstRate: numeric("gst_rate").notNull().default("18"),
  upiVpa: text("upi_vpa").notNull().default(""),
  dailySendCap: integer("daily_send_cap").notNull().default(30),
  sendWindowStart: text("send_window_start").notNull().default("09:30"),
  sendWindowEnd: text("send_window_end").notNull().default("19:30"),
  goalAmount: numeric("goal_amount").notNull().default("25000"),
  goalPeriod: text("goal_period").notNull().default("one-time"),
  maxActiveBuilds: integer("max_active_builds").notNull().default(2),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agentConfigsTable = pgTable("agent_configs", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  name: text("name").notNull(),
  role: text("role").notNull(),
  objective: text("objective").notNull(),
  avatar: text("avatar"),
  tone: text("tone").notNull(),
  targetIndustries: jsonb("target_industries").default([]),
  targetGeographies: jsonb("target_geographies").default([]),
  disqualificationTriggers: jsonb("disqualification_triggers").default([]),
  services: jsonb("services").default([]),
  knowledgeTags: jsonb("knowledge_tags").default([]),
  rules: jsonb("rules").default([]),
  enabled: boolean("enabled").notNull().default(true),
  autonomy: text("autonomy").notNull().default("full"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const knowledgeNodesTable = pgTable("knowledge_nodes", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  title: text("title").notNull(),
  category: text("category").notNull(),
  content: text("content").notNull(),
  tags: jsonb("tags").default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const crmTasksTable = pgTable("crm_tasks", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  leadId: text("lead_id").notNull(),
  taskType: text("task_type").notNull(),
  assignedAgent: text("assigned_agent").notNull().default("Hunter"),
  priority: text("priority").notNull().default("NORMAL"),
  dueDate: timestamp("due_date", { withTimezone: true }),
  status: text("status").notNull().default("PENDING"),
  briefingNotes: text("briefing_notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const employeeTasksTable = pgTable("employee_tasks", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  employeeId: text("employee_id").notNull(),
  role: text("role").notNull(),
  objective: text("objective").notNull(),
  instructions: text("instructions"),
  context: jsonb("context").default({}),
  input: jsonb("input").default({}),
  output: jsonb("output").default({}),
  tools: jsonb("tools").default([]),
  status: text("status").notNull().default("PENDING"),
  retryCount: integer("retry_count").notNull().default(0),
  maxRetries: integer("max_retries").notNull().default(3),
  lastError: text("last_error"),
  logs: jsonb("logs").default([]),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const employeeMemoryTable = pgTable("employee_memory", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("owner"),
  employeeId: text("employee_id").notNull(),
  memoryKey: text("memory_key").notNull(),
  memoryValue: jsonb("memory_value").notNull(),
  contextScope: text("context_scope").default("global"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ====================================================================
// TYPE EXPORTS
// ====================================================================

export type Lead = typeof leadsTable.$inferSelect;
export type InsertLead = typeof leadsTable.$inferInsert;
export type LeadTriage = typeof leadTriageTable.$inferSelect;
export type SprintRun = typeof sprintRunsTable.$inferSelect;
export type InsertSprintRun = typeof sprintRunsTable.$inferInsert;
export type ResearchJob = typeof researchJobsTable.$inferSelect;
export type EvidenceRecord = typeof evidenceTable.$inferSelect;
export type ResearchMemory = typeof researchMemoryTable.$inferSelect;
export type LeadAudit = typeof leadAuditsTable.$inferSelect;
export type LeadQualification = typeof leadQualificationsTable.$inferSelect;
export type OutreachDraft = typeof outreachDraftsTable.$inferSelect;
export type OutreachStep = typeof outreachStepsTable.$inferSelect;
export type ReplyRecord = typeof repliesTable.$inferSelect;
export type OptOutRecord = typeof optOutsTable.$inferSelect;
export type Approval = typeof approvalsTable.$inferSelect;
export type ProposalRecord = typeof proposalsTable.$inferSelect;
export type PaymentRecord = typeof paymentsTable.$inferSelect;
export type ClientAccountRecord = typeof clientAccountsTable.$inferSelect;
export type ProjectRecord = typeof projectsTable.$inferSelect;
export type ProjectNoteRecord = typeof projectNotesTable.$inferSelect;
export type SettingsRecord = typeof settingsTable.$inferSelect;
export type AgentConfigRecord = typeof agentConfigsTable.$inferSelect;
export type KnowledgeNodeRecord = typeof knowledgeNodesTable.$inferSelect;
export type CrmTask = typeof crmTasksTable.$inferSelect;
export type EmployeeTaskRecord = typeof employeeTasksTable.$inferSelect;
export type InsertEmployeeTaskRecord = typeof employeeTasksTable.$inferInsert;
export type EmployeeMemoryRecord = typeof employeeMemoryTable.$inferSelect;
export type InsertEmployeeMemoryRecord = typeof employeeMemoryTable.$inferInsert;
