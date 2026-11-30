export type SkillReference = { id: string; name: string; source: string; url: string; status: string; licence: 'UNVERIFIED'; note: string };
export const SKILL_CATALOG: readonly SkillReference[];
export function validateSkillMetadata(input: unknown): { ok: true; value: { key: string; name: string; summary: string } } | { ok: false; code: string };
