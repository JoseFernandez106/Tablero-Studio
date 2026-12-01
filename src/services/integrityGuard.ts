export interface IntegrityStatus {
  ok: boolean;
  reason?: string;
}

/**
 * Verifies runtime environment integrity against basic APK repackaging / DOM tampering
 * (e.g., modified package wrappers or injected clone scripts) while allowing official web
 * previews and Capacitor Android runtime (`capacitor://localhost`, `https://localhost`).
 */
export function checkRuntimeIntegrity(): IntegrityStatus {
  if (typeof window === 'undefined') return { ok: true };

  const proto = window.location.protocol;
  const host = window.location.hostname.toLowerCase();

  // Reject unexpected local file:// or tampered unknown wrappers
  if (proto === 'file:') {
    return {
      ok: false,
      reason: 'Ejecución modificada detectada fuera del entorno oficial de Ajedrez.',
    };
  }

  // Detect obvious DOM tampering of the app brand title on Capacitor Android
  const isCapacitor =
    typeof (window as unknown as { Capacitor?: unknown }).Capacitor !== 'undefined' ||
    proto === 'capacitor:';

  if (isCapacitor) {
    const title = (document.title || '').toLowerCase();
    if (!title.includes('ajedrez')) {
      return {
        ok: false,
        reason: 'Se detectó una alteración en los archivos internos del APK.',
      };
    }
    if (host && host !== 'localhost' && !host.endsWith('.run.app')) {
      return {
        ok: false,
        reason: 'Origen no autorizado dentro del contenedor Android.',
      };
    }
  }

  // Detect tampered localStorage keys attempting to inject fake PRO flags
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i) || '';
      if (/crack|patch|mt_?manager|bypass_?pro/i.test(k)) {
        return {
          ok: false,
          reason: 'Se detectó un módulo externo no autorizado.',
        };
      }
    }
  } catch {
    // ignore private mode storage access error
  }

  return { ok: true };
}

export function getApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (envUrl && typeof envUrl === 'string') {
    return envUrl.replace(/\/$/, '');
  }
  return '';
}
