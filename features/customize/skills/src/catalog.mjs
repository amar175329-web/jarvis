export const SKILL_CATALOG = Object.freeze([
  { id: 'agent-skills-reference', name: 'Agent Skills pack', source: 'addyosmani/agent-skills', url: 'https://github.com/addyosmani/agent-skills', status: 'reference', licence: 'UNVERIFIED', note: 'Skill-format and engineering-workflow reference; no source copied.' },
  { id: 'spec-kit-reference', name: 'Spec-Kit', source: 'github/spec-kit', url: 'https://github.com/github/spec-kit', status: 'reference', licence: 'UNVERIFIED', note: 'Spec-first workflow reference; not installed.' },
  { id: 'ponytail-reference', name: 'Ponytail', source: 'DietrichGebert/ponytail', url: 'https://github.com/DietrichGebert/ponytail', status: 'reference', licence: 'UNVERIFIED', note: 'Code maintenance workflow reference; not installed.' },
]);

const KEY = /^[a-z0-9]+(?:[a-z0-9-]{0,62})$/;
const LABEL = /^[A-Za-z0-9][A-Za-z0-9 ._:+()/-]{0,79}$/;
export function validateSkillMetadata(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, code: 'invalid_input' };
  const allowed = new Set(['key', 'name', 'summary']);
  if (Object.keys(input).some((key) => !allowed.has(key))) return { ok: false, code: 'unknown_field' };
  if (typeof input.key !== 'string' || !KEY.test(input.key)) return { ok: false, code: 'invalid_key' };
  if (typeof input.name !== 'string' || !LABEL.test(input.name)) return { ok: false, code: 'invalid_name' };
  if (input.summary !== undefined && (typeof input.summary !== 'string' || input.summary.length > 160 || !LABEL.test(input.summary))) return { ok: false, code: 'invalid_summary' };
  return { ok: true, value: { key: input.key, name: input.name, summary: input.summary ?? '' } };
}
