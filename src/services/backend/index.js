import { createLocalBackend } from './localBackend.js';
import { createOnlineBackend } from './onlineBackend.js';

/**
 * Chooses the data backend at build time.
 * - VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY set → shared online backend (cross-device).
 * - Otherwise → local single-browser demo, loudly labelled in the UI as NOT cross-device.
 * Only the publishable (client-safe) key is ever read here. Never put a secret / service_role key in VITE_ variables.
 */
function jwtRole(key) {
  if (!key.startsWith('eyJ')) return null;
  try {
    const payload = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).role ?? null;
  } catch {
    return null;
  }
}

export function backendConfig(env = import.meta.env) {
  const url = (env.VITE_SUPABASE_URL ?? '').trim();
  const publishableKey = (env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
  if (!url || !publishableKey) return { mode: 'local', reason: 'VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY not set' };
  if (/^sb_secret_/i.test(publishableKey) || jwtRole(publishableKey) === 'service_role') {
    return { mode: 'local', reason: 'Refused: a SECRET key was supplied. Use the publishable key only.', misconfigured: true };
  }
  return { mode: 'online', url, publishableKey };
}

let instance = null;
export function getBackend() {
  if (!instance) {
    const cfg = backendConfig();
    instance = cfg.mode === 'online' ? createOnlineBackend(cfg) : createLocalBackend();
    instance.config = cfg;
    instance.init();
  }
  return instance;
}

/** Test helper: install a specific backend instance. */
export function setBackendForTests(b) {
  instance = b;
  if (b && !b.config) b.config = { mode: b.mode };
}
