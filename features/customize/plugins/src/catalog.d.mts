export type PluginReference = { id: string; name: string; category: string; status: string; licence: 'UNVERIFIED'; url: string };
export const PLUGIN_CATALOG: readonly PluginReference[];
export function getPluginReference(id: string): PluginReference | null;
export function validatePluginMetadata(input: unknown): { ok: true; value: { key: string; name: string; reference_url: string | null } } | { ok: false; code: string };
