export type PowerClass = 'A' | 'B' | 'C';

export type PowerPolicyInput = {
  id: string;
  name?: string | null;
  description?: string | null;
  reversible: boolean;
  tags?: string[] | null;
  max_level: number;
};

export type PowerPolicy = {
  power_class: PowerClass;
  class_max_level: 2 | 3 | 4;
  max_level: number;
  personal_or_irreversible: boolean;
};

const CLASS_C_ACTION = /(?:^|[.-])(delete|export|send|call|install|pair|share|payment|checkout|backup|reveal|forget|sign)(?:$|[.-])/i;
const CLASS_A_ACTION = /(?:^|[.-])(read|view|list|lookup|display|compare|diagnose|status|history|inspect)(?:$|[.-])/i;
const SENSITIVE_TAGS = new Set(['personal', 'money', 'health', 'secret', 'message']);

/**
 * Class A is read-only, B is reversible, C is externally consequential,
 * personal-tagged, or irreversible. Ambiguous/unknown powers are never
 * promoted to A; reversible unknowns stay B and non-reversible ones are C.
 */
export function classifyPower(power: PowerPolicyInput): PowerPolicy {
  const tags = Array.isArray(power.tags) ? power.tags : [];
  const personalOrIrreversible = !power.reversible || tags.includes('personal');
  const sensitive = tags.some((tag) => SENSITIVE_TAGS.has(tag));
  const classC = personalOrIrreversible || sensitive || CLASS_C_ACTION.test(power.id);
  const readOnly = !classC && CLASS_A_ACTION.test(power.id);
  const powerClass: PowerClass = classC ? 'C' : readOnly ? 'A' : 'B';
  const classMaxLevel = powerClass === 'A' ? 4 : powerClass === 'B' ? 3 : 2;
  const hardCap = personalOrIrreversible ? 2 : classMaxLevel;
  const dbCap = Number.isInteger(power.max_level) ? Math.max(0, Math.min(4, power.max_level)) : 0;
  return {
    power_class: powerClass,
    class_max_level: classMaxLevel,
    max_level: Math.min(dbCap, classMaxLevel, hardCap),
    personal_or_irreversible: personalOrIrreversible,
  };
}

export function canSetPowerLevel(power: PowerPolicyInput, requestedLevel: number): boolean {
  if (!Number.isInteger(requestedLevel) || requestedLevel < 0 || requestedLevel > 4) return false;
  return requestedLevel <= classifyPower(power).max_level;
}
