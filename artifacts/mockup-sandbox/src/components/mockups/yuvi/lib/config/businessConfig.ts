// lib/config/businessConfig.ts — Reusable Multi-Business Configuration Engine for YUVI OS
// Separates the common YUVI engine from business-specific profile, rules, AI, and integration config.

import type { AgentService } from "../types/sales";
import type { KnowledgeArticle } from "../knowledgeBase";

export type BusinessType =
  | "agency"
  | "furniture"
  | "local_service"
  | "consultant"
  | "startup"
  | "smb";

export interface BusinessProfileConfig {
  businessName: string;
  ownerName: string;
  industry: string;
  businessType: BusinessType;
  location: {
    city: string;
    state: string;
    country: string;
    operatingRegions: string[];
  };
  description: string;
  productsAndServices: AgentService[];
  targetCustomers: string[];
  businessGoals: {
    goalAmount: number;
    goalPeriod: "one-time" | "monthly";
    currency: "INR" | "USD" | "EUR";
  };
  brandIdentity: {
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
    tagline: string;
  };
}

export interface LeadQualificationCriteria {
  targetIndustries: string[];
  targetLocations: string[];
  highTicketKeywords: string[];
  disqualificationTriggers: string[];
  requireWebsite: boolean;
  requirePhone: boolean;
  minReviewsForEstablished: number;
}

export interface BusinessRulesConfig {
  leadQualificationCriteria: LeadQualificationCriteria;
  salesStages: string[];
  communicationRules: {
    tone: string;
    language: string;
    dailySendCap: number;
    sendWindowStart: string;
    sendWindowEnd: string;
    senderSignature: string;
  };
  proposalTemplates: {
    defaultAdvancePercent: number;
    defaultValidityDays: number;
    termsFooter: string;
  };
  projectWorkflows: {
    stages: string[];
    maxActiveBuilds: number;
    requireAdvancePaymentGate: boolean;
  };
  operationalInstructions: string[];
  terminology: {
    leadLabel: string;
    clientLabel: string;
    dealLabel: string;
    projectLabel: string;
  };
}

export interface AIConfiguration {
  businessInstructions: string;
  enabledTools: string[];
  enabledSkills: string[];
  enabledModules: string[];
  aiProvider: {
    provider: "groq";
    modelId: string;
  };
  approvalRequirements: {
    requireOutreachApproval: boolean;
    requireProposalApproval: boolean;
    requirePaymentApproval: boolean;
  };
  outputPreferences: {
    concise: boolean;
    includeEvidenceCitations: boolean;
    language: string;
  };
  knowledgeArticles: KnowledgeArticle[];
}

export interface IntegrationsConfig {
  crmDataSources: ("csv" | "supabase" | "manual")[];
  communicationServices: ("whatsapp_deeplink" | "email_draft" | "phone_call")[];
  paymentConfig: {
    upiVpa: string;
    gstEnabled: boolean;
    gstRate: number;
    currency: "INR" | "USD" | "EUR";
  };
  researchServices: {
    websiteScan: boolean;
    pageSpeed: boolean;
    googlePlaces: boolean;
  };
}

export interface BusinessConfiguration {
  id: string;
  workspaceId: string;
  version: string;
  updatedAt: string;
  profile: BusinessProfileConfig;
  rules: BusinessRulesConfig;
  ai: AIConfiguration;
  integrations: IntegrationsConfig;
}

export const ALL_YUVI_MODULES = [
  "Today",
  "Dashboard",
  "Approvals",
  "Chat",
  "Leads",
  "Pipeline",
  "Clients",
  "Proposals",
  "Finance",
  "AI Team",
  "Knowledge Base",
  "Reports",
  "Settings",
] as const;

export const ALL_YUVI_TOOLS = [
  "search_local_businesses",
  "triage_and_score_leads",
  "deduplicate_leads",
  "research_lead",
  "analyze_needs",
  "compose_proposal",
  "generate_outreach",
  "schedule_outreach_sequence",
  "record_payment",
  "get_daily_priorities",
  "export_leads_csv",
  "query_knowledge_base",
] as const;

export const ALL_YUVI_SKILLS = [
  "lead-triage",
  "deep-research",
  "needs-analysis",
  "proposal-compose",
  "outreach-sequence",
  "reply-assist",
  "project-next-action",
  "collections-nudge",
  "daily-plan",
  "business-discovery",
  "lead-research",
] as const;

export const YUGANTAR_DEFAULT_CONFIG: BusinessConfiguration = {
  id: "cfg_yugantar_default",
  workspaceId: "ws_yugantar_default",
  version: "2.0.0",
  updatedAt: new Date().toISOString(),
  profile: {
    businessName: "Yugantar Growth",
    ownerName: "Shlok Pandya",
    industry: "Digital Marketing & Growth Agency",
    businessType: "agency",
    location: {
      city: "Ahmedabad",
      state: "Gujarat",
      country: "India",
      operatingRegions: ["Ahmedabad", "SG Highway", "Bodakdev", "Prahlad Nagar", "Surat", "Vadodara", "Gandhinagar", "Gujarat"],
    },
    description: "High-ticket B2B conversion architecture, fast web engineering, and outbound acquisition systems for Gujarat commercial businesses.",
    productsAndServices: [
      {
        id: "srv-digital-foundation",
        name: "Digital Foundation",
        description: "Sub-2.0s mobile-first conversion landing page with instant 1-click WhatsApp lead capture concierge, Google Business Profile audit & local SEO verification.",
        targetAudience: "Offline-first Ahmedabad & Gujarat businesses (clinics, salons, coaching, furniture, manufacturers)",
        pricing: "₹7,999 one-time",
        deliveryTimeline: "48 Hours",
        pitchAngle: "Your website loses 50%+ of mobile visitors due to slow load times and no WhatsApp CTA. We deliver a high-speed conversion engine in 48 hours for ₹7,999.",
        tags: ["foundation", "web-dev", "whatsapp", "48h"],
      },
      {
        id: "srv-growth-monthly",
        name: "Growth",
        description: "Targeted outbound B2B client acquisition pipeline and ongoing conversion optimization for Gujarat commercial accounts.",
        targetAudience: "Regional commercial leaders, clinics, design studios, manufacturers",
        pricing: "₹14,999/month",
        deliveryTimeline: "Monthly Retainer",
        pitchAngle: "Consistent outbound B2B acquisition delivering verified inquiries and follow-up cadences every week.",
        tags: ["growth", "retainer", "outbound", "b2b"],
      },
      {
        id: "srv-scale-monthly",
        name: "Scale",
        description: "Turnkey client acquisition engine, automated CRM triage, and weekly executive growth reviews with agency founder.",
        targetAudience: "High-ticket Gujarat firms, luxury retail, established multi-city businesses",
        pricing: "₹29,999/month",
        deliveryTimeline: "Monthly Retainer",
        pitchAngle: "Full-stack turnkey growth operating system managing end-to-end client acquisition and revenue operations.",
        tags: ["scale", "turnkey", "growth-os", "monthly"],
      },
    ],
    targetCustomers: [
      "Luxury Furniture & Interior Architecture Studios",
      "Dental & Aesthetic Clinics",
      "Industrial Manufacturers & Exporters",
      "Real Estate & Commercial Developers",
    ],
    businessGoals: {
      goalAmount: 25000,
      goalPeriod: "one-time",
      currency: "INR",
    },
    brandIdentity: {
      primaryColor: "#e8520a",
      secondaryColor: "#080808",
      accentColor: "#f7f5f0",
      tagline: "High-Ticket Conversion Architecture",
    },
  },
  rules: {
    leadQualificationCriteria: {
      targetIndustries: ["clinic", "dental", "aesthetic", "salon", "furniture", "architect", "interior", "coaching", "manufacturer", "real estate", "textile"],
      targetLocations: ["ahmedabad", "sg highway", "bodakdev", "prahlad nagar", "sindhu bhavan", "surat", "vadodara", "gandhinagar", "gujarat"],
      highTicketKeywords: ["luxury", "bespoke", "studio", "clinic", "hospital", "architect", "export", "turnkey", "commercial", "premium"],
      disqualificationTriggers: ["opted_out", "dead_domain", "spam"],
      requireWebsite: false,
      requirePhone: true,
      minReviewsForEstablished: 20,
    },
    salesStages: ["NEW", "RESEARCHED", "QUALIFIED", "PROPOSAL_SENT", "NEGOTIATION", "WON", "LOST"],
    communicationRules: {
      tone: "Executive, concise, commercially astute, evidence-backed",
      language: "English / Hinglish (en-IN)",
      dailySendCap: 30,
      sendWindowStart: "09:30",
      sendWindowEnd: "19:30",
      senderSignature: "Shlok Pandya — Yugantar Growth, Ahmedabad",
    },
    proposalTemplates: {
      defaultAdvancePercent: 50,
      defaultValidityDays: 7,
      termsFooter: "Advance payment confirms project kickoff slot. Remaining balance due on delivery milestone.",
    },
    projectWorkflows: {
      stages: ["INTAKE", "BRIEF", "DESIGN", "BUILD", "REVIEW", "LIVE", "HANDOVER"],
      maxActiveBuilds: 2,
      requireAdvancePaymentGate: true,
    },
    operationalInstructions: [
      "Never fabricate research evidence or business data.",
      "Require human approval before sending outreach or confirming payments.",
      "Enforce advance payment gate before moving projects to active build.",
    ],
    terminology: {
      leadLabel: "Prospect",
      clientLabel: "Client",
      dealLabel: "Proposal",
      projectLabel: "Delivery Build",
    },
  },
  ai: {
    businessInstructions: "Operate as Yugantar Growth's AI Business OS. Prioritize high-ticket B2B conversion opportunities, cite verified research evidence, and protect founder time.",
    enabledTools: [...ALL_YUVI_TOOLS],
    enabledSkills: [...ALL_YUVI_SKILLS],
    enabledModules: [...ALL_YUVI_MODULES],
    aiProvider: {
      provider: "groq",
      modelId: "openai/gpt-oss-120b",
    },
    approvalRequirements: {
      requireOutreachApproval: true,
      requireProposalApproval: true,
      requirePaymentApproval: true,
    },
    outputPreferences: {
      concise: true,
      includeEvidenceCitations: true,
      language: "en-IN",
    },
    knowledgeArticles: [],
  },
  integrations: {
    crmDataSources: ["csv", "supabase", "manual"],
    communicationServices: ["whatsapp_deeplink", "email_draft", "phone_call"],
    paymentConfig: {
      upiVpa: "",
      gstEnabled: false,
      gstRate: 18,
      currency: "INR",
    },
    researchServices: {
      websiteScan: true,
      pageSpeed: true,
      googlePlaces: true,
    },
  },
};

export const BUSINESS_PRESETS: Record<BusinessType, { label: string; description: string; template: Partial<BusinessConfiguration> }> = {
  agency: {
    label: "Digital Marketing / Creative Agency",
    description: "Lead generation, digital audits, proposals, pitch decks, and retainer delivery.",
    template: YUGANTAR_DEFAULT_CONFIG,
  },
  furniture: {
    label: "Furniture & Interior Studio",
    description: "Custom woodcraft, showroom consultations, interior quotes, and installation tracking.",
    template: {
      profile: {
        businessName: "Jangid Furniture Studio",
        ownerName: "Rajesh Jangid",
        industry: "Bespoke Furniture & Interior Architecture",
        businessType: "furniture",
        location: {
          city: "Ahmedabad",
          state: "Gujarat",
          country: "India",
          operatingRegions: ["Ahmedabad", "SG Highway", "Gandhinagar", "Surat", "Vadodara"],
        },
        description: "Bespoke teakwood furniture, modular luxury interiors, and turnkey commercial woodcraft.",
        productsAndServices: [
          {
            id: "srv-living-suite",
            name: "Custom Living Room Suite",
            description: "Handcrafted Burma teak sofa, center table, and media console tailored to floor plan.",
            targetAudience: "Bungalow owners, luxury apartments, interior designers",
            pricing: "₹1,45,000",
            deliveryTimeline: "21 Days",
            pitchAngle: "Factory-direct bespoke Burma teak craftsmanship with 10-year structural warranty.",
            tags: ["living", "teak", "bespoke", "sofa"],
          },
          {
            id: "srv-turnkey-interior",
            name: "Turnkey Villa Woodwork & Kitchen",
            description: "Complete modular kitchen, wardrobes, and architectural paneling with 3D render approval.",
            targetAudience: "New residential villas & commercial offices",
            pricing: "₹4,50,000",
            deliveryTimeline: "45 Days",
            pitchAngle: "End-to-end 3D design, precision factory finish, and on-site installation.",
            tags: ["turnkey", "modular", "kitchen", "wardrobe"],
          },
          {
            id: "srv-showroom-consult",
            name: "Architect Trade Consultation",
            description: "Priority trade pricing, custom wood sample kit, and site measurement visit.",
            targetAudience: "Interior architects & boutique builders",
            pricing: "₹25,000 deposit",
            deliveryTimeline: "48 Hours",
            pitchAngle: "Dedicated trade desk for architects with guaranteed timelines and sample kits.",
            tags: ["architect", "trade", "consultation"],
          },
        ],
        targetCustomers: ["Homeowners", "Interior Architects", "Boutique Hotels", "Corporate Offices"],
        businessGoals: { goalAmount: 500000, goalPeriod: "monthly", currency: "INR" },
        brandIdentity: {
          primaryColor: "#b45309",
          secondaryColor: "#1c1917",
          accentColor: "#fef3c7",
          tagline: "Bespoke Woodcraft & Living Spaces",
        },
      },
      rules: {
        leadQualificationCriteria: {
          targetIndustries: ["interior", "architect", "villa", "bungalow", "hotel", "office", "real estate", "furniture"],
          targetLocations: ["ahmedabad", "sg highway", "sindhu bhavan", "bodakdev", "gandhinagar", "surat"],
          highTicketKeywords: ["villa", "penthouse", "architect", "turnkey", "teak", "showroom", "renovation", "commercial"],
          disqualificationTriggers: ["opted_out", "low_budget_repair"],
          requireWebsite: false,
          requirePhone: true,
          minReviewsForEstablished: 10,
        },
        salesStages: ["INQUIRY", "SHOWROOM_VISIT", "MEASUREMENT", "QUOTE_SENT", "ADVANCE_PAID", "IN_PRODUCTION", "INSTALLED"],
        communicationRules: {
          tone: "Warm, consultative, craftsmanship-focused, respectful",
          language: "English / Hinglish (en-IN)",
          dailySendCap: 25,
          sendWindowStart: "10:00",
          sendWindowEnd: "20:00",
          senderSignature: "Rajesh Jangid — Jangid Furniture Studio",
        },
        proposalTemplates: {
          defaultAdvancePercent: 50,
          defaultValidityDays: 14,
          termsFooter: "50% advance starts timber procurement & 3D shop drawings. Balance prior to dispatch.",
        },
        projectWorkflows: {
          stages: ["MEASUREMENT", "3D_APPROVAL", "TIMBER_PREP", "CARPENTRY", "POLISH", "DELIVERY", "INSTALLATION"],
          maxActiveBuilds: 4,
          requireAdvancePaymentGate: true,
        },
        operationalInstructions: [
          "Always confirm site measurement dimensions before issuing final quote.",
          "Include timber grade and finish specifications in every quotation.",
        ],
        terminology: {
          leadLabel: "Inquiry",
          clientLabel: "Customer",
          dealLabel: "Quotation",
          projectLabel: "Custom Order",
        },
      },
    },
  },
  local_service: {
    label: "Local Service Provider / Clinic",
    description: "Appointment bookings, treatment/service packages, follow-up reminders, and local reputation.",
    template: {
      profile: {
        businessName: "Apex Dental & Aesthetic Studio",
        ownerName: "Dr. Meera Shah",
        industry: "Healthcare & Dental Clinic",
        businessType: "local_service",
        location: {
          city: "Ahmedabad",
          state: "Gujarat",
          country: "India",
          operatingRegions: ["Prahlad Nagar", "Satellite", "Bodakdev", "Ahmedabad"],
        },
        description: "Modern cosmetic dentistry, aligners, implants, and smile design clinic.",
        productsAndServices: [
          {
            id: "srv-smile-consult",
            name: "Digital Smile Assessment",
            description: "3D intraoral scan, digital X-ray, and personalized treatment roadmap.",
            targetAudience: "Working professionals & families in West Ahmedabad",
            pricing: "₹1,500",
            deliveryTimeline: "Same Day",
            pitchAngle: "Pain-free 3D digital scan with transparent treatment plan in 30 minutes.",
            tags: ["consultation", "scan", "smile"],
          },
          {
            id: "srv-clear-aligners",
            name: "Clear Aligner Program",
            description: "Custom invisible aligners with monthly orthodontic progress tracking.",
            targetAudience: "Adults & teens seeking discreet teeth alignment",
            pricing: "₹65,000",
            deliveryTimeline: "6 Months",
            pitchAngle: "Invisible, removable aligners with predictable 3D-mapped results.",
            tags: ["aligners", "orthodontics", "cosmetic"],
          },
        ],
        targetCustomers: ["Families", "Corporate Professionals", "Bridal/Event Clients"],
        businessGoals: { goalAmount: 300000, goalPeriod: "monthly", currency: "INR" },
        brandIdentity: {
          primaryColor: "#0284c7",
          secondaryColor: "#0f172a",
          accentColor: "#e0f2fe",
          tagline: "Precision Care & Modern Smile Design",
        },
      },
      rules: {
        leadQualificationCriteria: {
          targetIndustries: ["patient", "corporate", "wellness", "dental", "clinic", "family"],
          targetLocations: ["prahlad nagar", "satellite", "bodakdev", "thaltej", "ahmedabad"],
          highTicketKeywords: ["implant", "aligner", "braces", "smile", "root canal", "corporate"],
          disqualificationTriggers: ["opted_out", "outside_city"],
          requireWebsite: false,
          requirePhone: true,
          minReviewsForEstablished: 5,
        },
        salesStages: ["NEW_INQUIRY", "CONSULT_BOOKED", "VISITED", "PLAN_SHARED", "TREATMENT_STARTED", "COMPLETED"],
        communicationRules: {
          tone: "Empathetic, clear, reassuring, professional",
          language: "English / Hinglish (en-IN)",
          dailySendCap: 30,
          sendWindowStart: "09:30",
          sendWindowEnd: "19:30",
          senderSignature: "Dr. Meera Shah — Apex Dental Studio",
        },
        proposalTemplates: {
          defaultAdvancePercent: 40,
          defaultValidityDays: 15,
          termsFooter: "Treatment plan valid for 15 days. Appointment confirmation via advance booking.",
        },
        projectWorkflows: {
          stages: ["INTAKE", "SCAN", "PLANNING", "PROCEDURE", "FOLLOW_UP", "COMPLETED"],
          maxActiveBuilds: 10,
          requireAdvancePaymentGate: false,
        },
        operationalInstructions: [
          "Never give unverified medical diagnoses in outreach messages.",
          "Focus outreach on booking an in-clinic consultation.",
        ],
        terminology: {
          leadLabel: "Patient Inquiry",
          clientLabel: "Patient",
          dealLabel: "Treatment Plan",
          projectLabel: "Care Case",
        },
      },
    },
  },
  consultant: {
    label: "Consultant / Advisory Practice",
    description: "Discovery calls, diagnostic audits, retainers, and executive deliverables.",
    template: {
      profile: {
        businessName: "Kiran Advisory Partners",
        ownerName: "Kiran Mehta",
        industry: "B2B Operations & Strategy Consulting",
        businessType: "consultant",
        location: {
          city: "Mumbai",
          state: "Maharashtra",
          country: "India",
          operatingRegions: ["Mumbai", "Pune", "Ahmedabad", "Remote India"],
        },
        description: "Fractional operations, SOP architecture, and profitability consulting for growing SMEs.",
        productsAndServices: [
          {
            id: "srv-ops-diagnostic",
            name: "14-Day Operations Diagnostic",
            description: "Deep-dive audit of unit economics, team bottlenecks, and margin leaks.",
            targetAudience: "SME founders with ₹2Cr-₹25Cr annual revenue",
            pricing: "₹45,000 one-time",
            deliveryTimeline: "14 Days",
            pitchAngle: "Identify hidden margin leaks and build a 90-day execution roadmap in 2 weeks.",
            tags: ["audit", "diagnostic", "operations"],
          },
        ],
        targetCustomers: ["SME Founders", "Manufacturing Directors", "D2C Brands"],
        businessGoals: { goalAmount: 250000, goalPeriod: "monthly", currency: "INR" },
        brandIdentity: {
          primaryColor: "#4f46e5",
          secondaryColor: "#111827",
          accentColor: "#eef2ff",
          tagline: "Clarity, Margin & Execution Discipline",
        },
      },
    },
  },
  startup: {
    label: "Small Startup / SaaS",
    description: "Outbound demos, pilot onboarding, customer success, and recurring billing.",
    template: {
      profile: {
        businessName: "FlowStack Labs",
        ownerName: "Aarav Patel",
        industry: "B2B SaaS",
        businessType: "startup",
        location: {
          city: "Bengaluru",
          state: "Karnataka",
          country: "India",
          operatingRegions: ["Bengaluru", "Mumbai", "Delhi NCR", "Pan-India"],
        },
        description: "Workflow automation SaaS helping teams eliminate manual reporting.",
        productsAndServices: [
          {
            id: "srv-pilot-plan",
            name: "90-Day Pilot Workspace",
            description: "Full team onboarding, API integration, and dedicated Slack support.",
            targetAudience: "Operations teams (10-100 seats)",
            pricing: "₹19,999/month",
            deliveryTimeline: "72 Hours Setup",
            pitchAngle: "Save 12+ hours/week per ops manager with zero-code reporting.",
            tags: ["saas", "pilot", "automation"],
          },
        ],
        targetCustomers: ["Ops Heads", "Founders", "RevOps Teams"],
        businessGoals: { goalAmount: 200000, goalPeriod: "monthly", currency: "INR" },
        brandIdentity: {
          primaryColor: "#7c3aed",
          secondaryColor: "#09090b",
          accentColor: "#f3e8ff",
          tagline: "Automate Ops Without Friction",
        },
      },
    },
  },
  smb: {
    label: "General Small / Medium Business",
    description: "Flexible all-purpose configuration for any local or B2B small business.",
    template: YUGANTAR_DEFAULT_CONFIG,
  },
};

let _activeBusinessConfig: BusinessConfiguration = structuredClone(YUGANTAR_DEFAULT_CONFIG);

export function getActiveBusinessConfig(): BusinessConfiguration {
  return _activeBusinessConfig;
}

export function setActiveBusinessConfig(config: BusinessConfiguration): void {
  _activeBusinessConfig = structuredClone({
    ...config,
    updatedAt: new Date().toISOString(),
  });
}

export function resetActiveBusinessConfig(): void {
  _activeBusinessConfig = structuredClone(YUGANTAR_DEFAULT_CONFIG);
}

export function createBusinessConfigFromPreset(
  type: BusinessType,
  overrides: Partial<BusinessProfileConfig> & { workspaceId?: string; upiVpa?: string } = {},
): BusinessConfiguration {
  const base = structuredClone(YUGANTAR_DEFAULT_CONFIG);
  const preset = BUSINESS_PRESETS[type]?.template;

  const merged: BusinessConfiguration = {
    ...base,
    id: `cfg_${type}_${Date.now()}`,
    workspaceId: overrides.workspaceId || `ws_${type}_${Date.now()}`,
    updatedAt: new Date().toISOString(),
    profile: {
      ...base.profile,
      ...(preset?.profile || {}),
      ...overrides,
      businessType: type,
      location: {
        ...base.profile.location,
        ...(preset?.profile?.location || {}),
        ...(overrides.location || {}),
      },
      businessGoals: {
        ...base.profile.businessGoals,
        ...(preset?.profile?.businessGoals || {}),
        ...(overrides.businessGoals || {}),
      },
      brandIdentity: {
        ...base.profile.brandIdentity,
        ...(preset?.profile?.brandIdentity || {}),
        ...(overrides.brandIdentity || {}),
      },
      productsAndServices:
        overrides.productsAndServices ||
        preset?.profile?.productsAndServices ||
        base.profile.productsAndServices,
    },
    rules: {
      ...base.rules,
      ...(preset?.rules || {}),
    },
    ai: {
      ...base.ai,
      ...(preset?.ai || {}),
    },
    integrations: {
      ...base.integrations,
      ...(preset?.integrations || {}),
      paymentConfig: {
        ...base.integrations.paymentConfig,
        ...(preset?.integrations?.paymentConfig || {}),
        upiVpa: overrides.upiVpa ?? preset?.integrations?.paymentConfig?.upiVpa ?? base.integrations.paymentConfig.upiVpa,
      },
    },
  };

  return merged;
}
