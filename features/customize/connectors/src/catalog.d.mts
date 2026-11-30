export type ConnectorProvider = { id: string; name: string; state: string; category: string; note: string };
export const CONNECTOR_PROVIDERS: readonly ConnectorProvider[];
export const CONNECTOR_TRANSPORTS: readonly string[];
export const CONNECTOR_PERMISSIONS: readonly string[];
export function getConnectorProvider(id: string): ConnectorProvider | null;
export function validateConnectorMetadata(input: unknown, urlPolicy: (url: string) => { ok: true; url: string } | { ok: false; code: string }): { ok: true; value: { key: string; name: string; provider: string; transport: string; endpoint: string; permissions: string[] } } | { ok: false; code: string };
