import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { getBackend } from '../services/backend/index.js';
import { notifyDevice } from '../services/notifications.js';

const DemoContext = createContext(null);

/**
 * Provides the current data view (from the shared online backend or the labelled local demo),
 * the clock, the demo student session, backend actions and toasts.
 */
export function DemoProvider({ children, backend: injected = null }) {
  const backend = injected ?? getBackend();
  const view = useSyncExternalStore(backend.subscribe, backend.getView, backend.getView);
  const [now, setNow] = useState(() => backend.now());
  const [toasts, setToasts] = useState([]);
  const { state, student, studentKey } = view;
  const sessionId = student?.sessionId ?? null;
  const sessionRef = useRef(sessionId);
  useEffect(() => { sessionRef.current = sessionId; }, [sessionId]);

  const pushToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((t) => [...t.slice(-3), { id, tone: 'info', ...toast }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), toast.sticky ? 12000 : 6000);
  }, []);
  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // One clock for the whole UI. Countdowns are recomputed from absolute timestamps each second.
  useEffect(() => {
    const run = () => {
      setNow(backend.now());
      backend.tick().then((events) => {
        if (events?.length) {
          const last = events[events.length - 1];
          const reminder = last.type === 'REMINDER';
          pushToast({ title: reminder ? 'Session reminder' : 'Booking update', body: last.text, tone: reminder ? 'warn' : 'info', sticky: true });
          notifyDevice('Seat Access (demo)', last.text);
        }
      });
    };
    run();
    const id = setInterval(run, 1000);
    const onVis = () => { if (document.visibilityState === 'visible') run(); };
    document.addEventListener('visibilitychange', onVis);
    const unsub = backend.subscribe(() => setNow(backend.now()));
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis); unsub(); };
  }, [backend, pushToast]);

  const value = useMemo(() => ({
    mode: backend.mode,
    config: backend.config,
    state, now, studentKey, sessionId, student,
    sync: view.status,
    toolkit: view.toolkit,
    actions: backend.actions,
    demo: backend.demo,
    refresh: backend.refresh,
    signIn: backend.signIn,
    signOut: backend.signOut,
    clockOffset: view.clockOffset,
    toasts, pushToast, dismissToast,
  }), [backend, view, state, now, studentKey, sessionId, student, toasts, pushToast, dismissToast]);

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- provider and hook belong together
export function useDemo() {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error('useDemo must be used inside DemoProvider');
  return ctx;
}
