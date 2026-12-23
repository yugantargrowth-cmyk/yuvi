export function sanitizeIntegrationError(msg: string): string;
export function encryptCredentials(credentialsObj: Record<string, string>, masterKeyOverride?: string): string;
export function decryptCredentials(blob: string, masterKeyOverride?: string): Record<string, string>;
export function validateProviderCredentials(
  providerId: string,
  creds: Record<string, string>,
): Promise<{ ok: boolean; status: string; detail: string }>;
export default function handler(req: any, res: any): Promise<void>;
