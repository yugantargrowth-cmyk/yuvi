// components/OnboardingWizard.tsx — Multi-Business Workspace Onboarding Wizard
import React, { useState } from "react";
import {
  ALL_YUVI_MODULES,
  ALL_YUVI_TOOLS,
  BUSINESS_PRESETS,
  createBusinessConfigFromPreset,
  type BusinessConfiguration,
  type BusinessType,
} from "../lib/config/businessConfig";
import { supabaseAuth } from "../lib/supabaseAuth";
import type { AgentService } from "../lib/types/sales";
import type { KnowledgeArticle } from "../lib/knowledgeBase";
import { Button, Panel } from "./ui";
import {
  Building2, CheckCircle2, ChevronLeft, ChevronRight, Plus, Rocket,
  ShieldCheck, Sparkles, Trash2, X,
} from "lucide-react";

interface OnboardingWizardProps {
  onComplete: (config: BusinessConfiguration) => void;
  onCancel: () => void;
}

const STEPS = [
  "Account & Type",
  "Business Profile",
  "Products & Pricing",
  "Business Rules",
  "Knowledge & AI",
  "Review & Launch",
];

export function OnboardingWizard({ onComplete, onCancel }: OnboardingWizardProps) {
  const [step, setStep] = useState(0);
  const [businessType, setBusinessType] = useState<BusinessType>("furniture");
  const [config, setConfig] = useState<BusinessConfiguration>(() =>
    createBusinessConfigFromPreset("furniture")
  );

  // Knowledge draft state
  const [kbTitle, setKbTitle] = useState("");
  const [kbDetails, setKbDetails] = useState("");

  // New service draft state
  const [svcName, setSvcName] = useState("");
  const [svcPrice, setSvcPrice] = useState("");
  const [svcTimeline, setSvcTimeline] = useState("");
  const [svcDesc, setSvcDesc] = useState("");

  const session = supabaseAuth.getSession();

  const handleSelectPreset = (type: BusinessType) => {
    setBusinessType(type);
    setConfig(createBusinessConfigFromPreset(type));
  };

  const addService = () => {
    if (!svcName.trim()) return;
    const item: AgentService = {
      id: `srv_${Date.now()}`,
      name: svcName.trim(),
      pricing: svcPrice.trim() || "Custom Quote",
      deliveryTimeline: svcTimeline.trim() || "14 Days",
      description: svcDesc.trim() || svcName.trim(),
      targetAudience: config.profile.targetCustomers.join(", "),
      pitchAngle: svcDesc.trim() || svcName.trim(),
      tags: [businessType],
    };
    setConfig((c) => ({
      ...c,
      profile: {
        ...c.profile,
        productsAndServices: [...c.profile.productsAndServices, item],
      },
    }));
    setSvcName("");
    setSvcPrice("");
    setSvcTimeline("");
    setSvcDesc("");
  };

  const removeService = (id: string) => {
    setConfig((c) => ({
      ...c,
      profile: {
        ...c.profile,
        productsAndServices: c.profile.productsAndServices.filter((s) => s.id !== id),
      },
    }));
  };

  const addKnowledgeDoc = () => {
    if (!kbTitle.trim() || !kbDetails.trim()) return;
    const doc: KnowledgeArticle = {
      id: `kb_${Date.now()}`,
      category: "SERVICES",
      title: kbTitle.trim(),
      summary: kbDetails.trim().slice(0, 120),
      details: kbDetails.trim(),
      tags: [businessType, config.profile.businessName.toLowerCase()],
      lastUpdated: new Date().toISOString().split("T")[0],
    };
    setConfig((c) => ({
      ...c,
      ai: {
        ...c.ai,
        knowledgeArticles: [...c.ai.knowledgeArticles, doc],
      },
    }));
    setKbTitle("");
    setKbDetails("");
  };

  const toggleTool = (tool: string) => {
    setConfig((c) => {
      const exists = c.ai.enabledTools.includes(tool);
      return {
        ...c,
        ai: {
          ...c.ai,
          enabledTools: exists
            ? c.ai.enabledTools.filter((t) => t !== tool)
            : [...c.ai.enabledTools, tool],
        },
      };
    });
  };

  const toggleModule = (mod: string) => {
    if (mod === "Settings" || mod === "Today") return; // core always enabled
    setConfig((c) => {
      const exists = c.ai.enabledModules.includes(mod);
      return {
        ...c,
        ai: {
          ...c.ai,
          enabledModules: exists
            ? c.ai.enabledModules.filter((m) => m !== mod)
            : [...c.ai.enabledModules, mod],
        },
      };
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <Panel className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden border-violet-500/30 bg-[#0b101b]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600/20 text-violet-300 border border-violet-500/30">
              <Building2 size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">New Business Workspace Onboarding</h2>
              <p className="text-[11px] text-slate-400">
                Step {step + 1} of {STEPS.length}: {STEPS[step]}
              </p>
            </div>
          </div>
          <button onClick={onCancel} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white">
            <X size={18} />
          </button>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-6 gap-1 border-b border-white/5 bg-black/30 px-6 py-2.5">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              onClick={() => setStep(idx)}
              className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-all ${
                idx === step
                  ? "bg-violet-600/25 text-violet-200 border border-violet-500/40"
                  : idx < step
                  ? "text-emerald-300"
                  : "text-slate-500"
              }`}
            >
              {idx + 1}. {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* STEP 1: ACCOUNT & BUSINESS TYPE */}
          {step === 0 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-white/[.02] p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className={session ? "text-emerald-400" : "text-amber-400"} />
                  <div className="text-xs text-slate-300">
                    {session
                      ? `Authenticated Owner: ${session.user.email}`
                      : "Local Isolated Workspace Mode (Sign in via Settings > Supabase to sync across devices)"}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Select Business Type Preset
                </label>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                  {(Object.keys(BUSINESS_PRESETS) as BusinessType[]).map((type) => {
                    const preset = BUSINESS_PRESETS[type];
                    const selected = businessType === type;
                    return (
                      <button
                        key={type}
                        onClick={() => handleSelectPreset(type)}
                        className={`rounded-xl border p-3.5 text-left transition-all ${
                          selected
                            ? "border-violet-500 bg-violet-600/15 text-white"
                            : "border-white/10 bg-black/30 text-slate-300 hover:border-white/25"
                        }`}
                      >
                        <div className="text-xs font-bold">{preset.label}</div>
                        <div className="mt-1 text-[11px] text-slate-400">{preset.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: BUSINESS PROFILE */}
          {step === 1 && (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Business Name</label>
                <input
                  type="text"
                  value={config.profile.businessName}
                  onChange={(e) => setConfig({ ...config, profile: { ...config.profile, businessName: e.target.value } })}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Owner / Founder Name</label>
                <input
                  type="text"
                  value={config.profile.ownerName}
                  onChange={(e) => setConfig({ ...config, profile: { ...config.profile, ownerName: e.target.value } })}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Industry</label>
                <input
                  type="text"
                  value={config.profile.industry}
                  onChange={(e) => setConfig({ ...config, profile: { ...config.profile, industry: e.target.value } })}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Primary City & State</label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    value={config.profile.location.city}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        profile: { ...config.profile, location: { ...config.profile.location, city: e.target.value } },
                      })
                    }
                    placeholder="City"
                    className="w-1/2 rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                  />
                  <input
                    type="text"
                    value={config.profile.location.state}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        profile: { ...config.profile, location: { ...config.profile.location, state: e.target.value } },
                      })
                    }
                    placeholder="State"
                    className="w-1/2 rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Business Description</label>
                <textarea
                  value={config.profile.description}
                  onChange={(e) => setConfig({ ...config, profile: { ...config.profile, description: e.target.value } })}
                  className="mt-1 h-20 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Target Customers (comma-separated)</label>
                <input
                  type="text"
                  value={config.profile.targetCustomers.join(", ")}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      profile: {
                        ...config.profile,
                        targetCustomers: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                      },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Revenue Target (INR)</label>
                <input
                  type="number"
                  value={config.profile.businessGoals.goalAmount}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      profile: {
                        ...config.profile,
                        businessGoals: { ...config.profile.businessGoals, goalAmount: Number(e.target.value) || 0 },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                />
              </div>
            </div>
          )}

          {/* STEP 3: PRODUCTS & SERVICES */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="space-y-2">
                {config.profile.productsAndServices.map((svc) => (
                  <div key={svc.id} className="flex items-start justify-between rounded-xl border border-white/10 bg-black/30 p-3">
                    <div>
                      <div className="text-xs font-bold text-white">
                        {svc.name} <span className="ml-2 text-violet-300">{svc.pricing}</span>{" "}
                        <span className="text-slate-400">({svc.deliveryTimeline})</span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">{svc.description}</div>
                    </div>
                    <button onClick={() => removeService(svc.id)} className="text-slate-500 hover:text-rose-400">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[.02] p-3.5 space-y-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">Add Product / Service</div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={svcName}
                    onChange={(e) => setSvcName(e.target.value)}
                    placeholder="Service / Package Name"
                    className="rounded-lg border border-white/10 bg-black/40 p-2 text-xs text-white outline-none"
                  />
                  <input
                    type="text"
                    value={svcPrice}
                    onChange={(e) => setSvcPrice(e.target.value)}
                    placeholder="Pricing (e.g. ₹25,000)"
                    className="rounded-lg border border-white/10 bg-black/40 p-2 text-xs text-white outline-none"
                  />
                  <input
                    type="text"
                    value={svcTimeline}
                    onChange={(e) => setSvcTimeline(e.target.value)}
                    placeholder="Timeline (e.g. 14 Days)"
                    className="rounded-lg border border-white/10 bg-black/40 p-2 text-xs text-white outline-none"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={svcDesc}
                    onChange={(e) => setSvcDesc(e.target.value)}
                    placeholder="Short description / pitch angle"
                    className="flex-1 rounded-lg border border-white/10 bg-black/40 p-2 text-xs text-white outline-none"
                  />
                  <Button onClick={addService}>
                    <Plus size={13} /> Add
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: BUSINESS RULES */}
          {step === 3 && (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Target Lead Categories (comma-separated)</label>
                <input
                  type="text"
                  value={config.rules.leadQualificationCriteria.targetIndustries.join(", ")}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      rules: {
                        ...config.rules,
                        leadQualificationCriteria: {
                          ...config.rules.leadQualificationCriteria,
                          targetIndustries: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                        },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Target Locations (comma-separated)</label>
                <input
                  type="text"
                  value={config.rules.leadQualificationCriteria.targetLocations.join(", ")}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      rules: {
                        ...config.rules,
                        leadQualificationCriteria: {
                          ...config.rules.leadQualificationCriteria,
                          targetLocations: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                        },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Communication Tone</label>
                <input
                  type="text"
                  value={config.rules.communicationRules.tone}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      rules: { ...config.rules, communicationRules: { ...config.rules.communicationRules, tone: e.target.value } },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Default Proposal Advance (%)</label>
                <input
                  type="number"
                  value={config.rules.proposalTemplates.defaultAdvancePercent}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      rules: {
                        ...config.rules,
                        proposalTemplates: {
                          ...config.rules.proposalTemplates,
                          defaultAdvancePercent: Number(e.target.value) || 50,
                        },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Sales Pipeline Stages (comma-separated)</label>
                <input
                  type="text"
                  value={config.rules.salesStages.join(", ")}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      rules: {
                        ...config.rules,
                        salesStages: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                      },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                />
              </div>
            </div>
          )}

          {/* STEP 5: KNOWLEDGE, INTEGRATIONS & AI */}
          {step === 4 && (
            <div className="space-y-4">
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">AI Business Instructions</label>
                <textarea
                  value={config.ai.businessInstructions}
                  onChange={(e) => setConfig({ ...config, ai: { ...config.ai, businessInstructions: e.target.value } })}
                  className="mt-1 h-16 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-400">UPI VPA (Optional)</label>
                  <input
                    type="text"
                    value={config.integrations.paymentConfig.upiVpa}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        integrations: {
                          ...config.integrations,
                          paymentConfig: { ...config.integrations.paymentConfig, upiVpa: e.target.value },
                        },
                      })
                    }
                    placeholder="e.g. business@upi"
                    className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-white outline-none"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={config.integrations.paymentConfig.gstEnabled}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          integrations: {
                            ...config.integrations,
                            paymentConfig: { ...config.integrations.paymentConfig, gstEnabled: e.target.checked },
                          },
                        })
                      }
                    />
                    Enable GST ({config.integrations.paymentConfig.gstRate}%) on Proposals
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[.02] p-3 space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                  Add Business Knowledge Document ({config.ai.knowledgeArticles.length} added)
                </div>
                <input
                  type="text"
                  value={kbTitle}
                  onChange={(e) => setKbTitle(e.target.value)}
                  placeholder="Document title (e.g. Pricing FAQ, Showroom Policy)"
                  className="w-full rounded-lg border border-white/10 bg-black/40 p-2 text-xs text-white outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={kbDetails}
                    onChange={(e) => setKbDetails(e.target.value)}
                    placeholder="Paste key facts, pricing, or SOP details..."
                    className="flex-1 rounded-lg border border-white/10 bg-black/40 p-2 text-xs text-white outline-none"
                  />
                  <Button onClick={addKnowledgeDoc}>
                    <Plus size={13} /> Add Doc
                  </Button>
                </div>
              </div>

              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">Enabled AI Tools & Modules</div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_YUVI_MODULES.map((mod) => {
                    const active = config.ai.enabledModules.includes(mod);
                    return (
                      <button
                        key={mod}
                        onClick={() => toggleModule(mod)}
                        className={`rounded-md px-2 py-1 text-[10px] font-semibold border ${
                          active
                            ? "border-violet-500/40 bg-violet-500/15 text-violet-200"
                            : "border-white/10 bg-black/30 text-slate-500"
                        }`}
                      >
                        {mod}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ALL_YUVI_TOOLS.map((tool) => {
                    const active = config.ai.enabledTools.includes(tool);
                    return (
                      <button
                        key={tool}
                        onClick={() => toggleTool(tool)}
                        className={`rounded-md px-2 py-1 text-[10px] font-mono border ${
                          active
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                            : "border-white/10 bg-black/30 text-slate-500"
                        }`}
                      >
                        {tool}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: REVIEW & LAUNCH */}
          {step === 5 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-start gap-3">
                <Sparkles size={18} className="text-emerald-300 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-white">Ready to Launch Isolated Business Workspace</div>
                  <div className="mt-1 text-[11px] text-emerald-100/80">
                    All leads, proposals, clients, payments, knowledge, and AI memory for <b>{config.profile.businessName}</b> will be strictly isolated from other workspaces.
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 space-y-1">
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">Profile</div>
                  <div className="text-white font-bold">{config.profile.businessName}</div>
                  <div className="text-slate-300">{config.profile.industry} ({config.profile.businessType})</div>
                  <div className="text-slate-400">{config.profile.location.city}, {config.profile.location.state}</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 space-y-1">
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">Configuration</div>
                  <div className="text-slate-200">{config.profile.productsAndServices.length} Services / Packages</div>
                  <div className="text-slate-200">{config.ai.enabledTools.length} Enabled AI Tools</div>
                  <div className="text-slate-200">{config.ai.knowledgeArticles.length} Custom Knowledge Docs</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 px-6 py-4">
          <Button onClick={() => (step === 0 ? onCancel() : setStep(step - 1))}>
            <ChevronLeft size={14} /> {step === 0 ? "Cancel" : "Back"}
          </Button>
          {step < STEPS.length - 1 ? (
            <Button variant="primary" onClick={() => setStep(step + 1)}>
              Next <ChevronRight size={14} />
            </Button>
          ) : (
            <Button variant="primary" onClick={() => onComplete(config)}>
              <Rocket size={14} /> Launch Workspace
            </Button>
          )}
        </div>
      </Panel>
    </div>
  );
}
