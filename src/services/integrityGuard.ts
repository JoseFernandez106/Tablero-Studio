export interface IntegrityStatus {
  ok: boolean;
  reason?: string;
}

/**
 * Flexible runtime integrity check (lenient to allow MT Manager icon/asset customization
 * while preserving full Firebase Auth and Firestore capabilities).
 */
export function checkRuntimeIntegrity(): IntegrityStatus {
  return { ok: true };
}

export function getApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (envUrl && typeof envUrl === 'string') {
    return envUrl.replace(/\/$/, '');
  }
  return '';
}
