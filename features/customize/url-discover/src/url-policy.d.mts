export function inspectUrl(input: unknown): { ok: true; url: string; host: string; origin: string; provider: string | null; fetched: false } | { ok: false; code: string };
