import { createInitialState } from '../domain/engine.js';

/**
 * LocalDemoStore – browser-only persistence for the academic demo.
 *
 * - Data lives in this browser's localStorage. It is NOT shared between devices or users.
 * - Writes in different tabs of the same browser are serialised with the Web Locks API when
 *   available. This prevents two tabs of ONE browser from double-holding a seat in the demo,
 *   but it is NOT the server/database atomic lock the report requires for production (Table 6.1).
 * - A production adapter (e.g. Supabase with RLS and an atomic reserve function) would replace
 *   this module behind the same interface; see docs/production-backend-plan.md.
 */

const STATE_KEY = 'akl-seat-demo:state:v1';
const CLOCK_KEY = 'akl-seat-demo:clock-offset:v1';
const STUDENT_KEY = 'akl-seat-demo:current-student:v1';

const hasWindow = typeof window !== 'undefined';
const ls = () => (hasWindow ? window.localStorage : null);
const ss = () => (hasWindow ? window.sessionStorage : null);

const listeners = new Set();
let cache = null;
let offsetMs = 0;

function readOffset() {
  const raw = ls()?.getItem(CLOCK_KEY);
  const n = raw == null ? 0 : Number(raw);
  return Number.isFinite(n) ? n : 0;
}

export const now = () => Date.now() + offsetMs;
export const getClockOffset = () => offsetMs;

function readState() {
  try {
    const raw = ls()?.getItem(STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.schemaVersion === 1) return parsed;
    }
  } catch {
    // Corrupt demo data: fall through and rebuild the fixture.
  }
  const fresh = createInitialState(now());
  writeState(fresh);
  return fresh;
}

function writeState(state) {
  try {
    ls()?.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked (private mode). The demo keeps working in memory for this tab.
  }
}

function emit() {
  for (const l of listeners) l();
}

export function init() {
  offsetMs = readOffset();
  cache = readState();
  if (hasWindow) {
    window.addEventListener('storage', (e) => {
      if (e.key === STATE_KEY || e.key === CLOCK_KEY || e.key === null) {
        offsetMs = readOffset();
        cache = readState();
        emit();
      }
    });
  }
}

export function getState() {
  if (!cache) init();
  return cache;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function applyLocked(fn) {
  cache = readState(); // re-read inside the lock so another tab's write is not lost
  const result = fn(cache, now());
  if (result?.state && result.state !== cache) {
    cache = result.state;
    writeState(cache);
    emit();
  }
  return result;
}

/** Run an engine operation `(state, now) => result` under a same-browser lock. */
export function dispatch(fn) {
  const locks = hasWindow ? navigator.locks : undefined;
  if (locks?.request) {
    return locks.request('akl-seat-demo-store', () => applyLocked(fn));
  }
  return Promise.resolve(applyLocked(fn));
}

export function resetDemo() {
  ls()?.removeItem(STATE_KEY);
  setClockOffset(0);
  cache = null;
  cache = readState();
  emit();
}

export function setClockOffset(ms) {
  offsetMs = ms;
  if (ms === 0) ls()?.removeItem(CLOCK_KEY);
  else ls()?.setItem(CLOCK_KEY, String(ms));
  emit();
}

export function getCurrentStudent() {
  return ss()?.getItem(STUDENT_KEY) ?? ls()?.getItem(STUDENT_KEY) ?? null;
}

export function setCurrentStudent(key) {
  if (key) {
    ss()?.setItem(STUDENT_KEY, key);
    ls()?.setItem(STUDENT_KEY, key);
  } else {
    ss()?.removeItem(STUDENT_KEY);
    ls()?.removeItem(STUDENT_KEY);
  }
  emit();
}
