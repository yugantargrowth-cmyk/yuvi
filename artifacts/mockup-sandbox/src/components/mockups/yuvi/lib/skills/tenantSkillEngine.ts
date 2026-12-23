// lib/skills/tenantSkillEngine.ts — Tenant-Scoped Skill Governance & Safe Execution
// Supports global platform skills and tenant-specific declarative skills.
// Uploaded skill documents NEVER execute arbitrary code.

import type { Permission } from "../auth/rbacEngine";

export interface TenantSkillDefinition {
  id: string;
  tenantId: string | "global";
  name: string;
  version: string;
  description: string;
  instructions: string;
  requiredPermissions: Permission[];
  requiredTools: string[];
  enabled: boolean;
  isDeclarativeOnly: boolean; // true for uploaded skill docs (no code execution)
}

const _tenantSkills = new Map<string, TenantSkillDefinition>();

export function registerTenantSkill(skill: TenantSkillDefinition): TenantSkillDefinition {
  const key = `${skill.tenantId}:${skill.id}`;
  const safeSkill: TenantSkillDefinition = {
    ...skill,
    isDeclarativeOnly: skill.tenantId !== "global" ? true : skill.isDeclarativeOnly,
  };
  _tenantSkills.set(key, safeSkill);
  return safeSkill;
}

export function setTenantSkillEnabled(tenantId: string, skillId: string, enabled: boolean): boolean {
  const key = `${tenantId}:${skillId}`;
  const existing = _tenantSkills.get(key);
  if (!existing) return false;
  existing.enabled = enabled;
  _tenantSkills.set(key, existing);
  return true;
}

export function listSkillsForTenant(tenantId: string): TenantSkillDefinition[] {
  return Array.from(_tenantSkills.values()).filter(
    (s) => s.tenantId === "global" || s.tenantId === tenantId,
  );
}

/**
 * Validates whether a skill can be used by a tenant given its enabled state and caller permissions.
 */
export function validateSkillExecution(
  tenantId: string,
  skillId: string,
  callerPermissions: Permission[],
): { allowed: boolean; reason?: string; skill?: TenantSkillDefinition } {
  const skill =
    _tenantSkills.get(`${tenantId}:${skillId}`) ||
    _tenantSkills.get(`global:${skillId}`);

  if (!skill) {
    return { allowed: false, reason: `Skill '${skillId}' not found for tenant '${tenantId}'.` };
  }
  if (!skill.enabled) {
    return { allowed: false, reason: `Skill '${skillId}' is disabled for tenant '${tenantId}'.` };
  }
  const missing = skill.requiredPermissions.filter((p) => !callerPermissions.includes(p));
  if (missing.length > 0) {
    return {
      allowed: false,
      reason: `Missing required permissions for skill '${skillId}': ${missing.join(", ")}`,
    };
  }
  return { allowed: true, skill };
}
