export const PLUGIN_CATALOG = Object.freeze([
  { id: 'awesome-mcp-servers', name: 'awesome-mcp-servers', category: 'MCP directory', status: 'reference', licence: 'UNVERIFIED', url: 'https://github.com/punkpeye/awesome-mcp-servers' },
  { id: 'context7', name: 'Context7', category: 'Documentation lookup', status: 'planned', licence: 'UNVERIFIED', url: 'https://github.com/upstash/context7' },
  { id: 'fastmcp', name: 'FastMCP', category: 'MCP server framework', status: 'planned', licence: 'UNVERIFIED', url: 'https://github.com/PrefectHQ/fastmcp' },
  { id: 'bezalel-pattern', name: 'Unified MCP gateway pattern', category: 'Architecture reference', status: 'reference', licence: 'UNVERIFIED', url: 'https://bezalel.sh' },
  { id: 'graphify', name: 'Graphify', category: 'Code knowledge graph', status: 'planned', licence: 'UNVERIFIED', url: 'https://github.com/graphifyy/graphify' },
  { id: 'magic-mcp', name: '21st MCP', category: 'UI component search', status: 'planned', licence: 'UNVERIFIED', url: 'https://github.com/21st-dev/magic-mcp' },
  { id: 'strix', name: 'Strix', category: 'Security review reference', status: 'reference-only', licence: 'UNVERIFIED', url: 'https://github.com/usestrix/strix' },
]);

export function getPluginReference(id) { return PLUGIN_CATALOG.find((item) => item.id === id) ?? null; }
export function validatePluginMetadata(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, code: 'invalid_input' };
  if (Object.keys(input).some((key) => !['key', 'name', 'reference_url'].includes(key))) return { ok: false, code: 'unknown_field' };
  if (typeof input.key !== 'string' || !/^[a-z0-9]+(?:[a-z0-9-]{0,62})$/.test(input.key)) return { ok: false, code: 'invalid_key' };
  if (typeof input.name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 ._:+()/-]{0,79}$/.test(input.name)) return { ok: false, code: 'invalid_name' };
  if (input.reference_url !== undefined && (typeof input.reference_url !== 'string' || !/^https:\/\/[a-z0-9.-]+(?:\/[-A-Za-z0-9._~%!$&'()*+,;=:@/]*)?$/.test(input.reference_url))) return { ok: false, code: 'invalid_reference_url' };
  return { ok: true, value: { key: input.key, name: input.name, reference_url: input.reference_url ?? null } };
}
