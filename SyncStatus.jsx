import { useDemo } from '../../hooks/useDemo.jsx';

/** Honest connection indicator: live (Realtime), polling fallback, stale/error, or local-only. */
export function SyncStatus() {
  const { mode, sync } = useDemo();
  if (mode !== 'online') return <span className="sync-chip local" title="Data lives only in this browser"><span className="dot" aria-hidden="true" />Local only</span>;
  let cls = 'polling';
  let text = 'Connecting…';
  if (sync.connection === 'error' || sync.connection === 'stale') { cls = 'error'; text = sync.connection === 'stale' ? 'Offline – showing last data' : 'Backend unreachable'; }
  else if (sync.connection === 'online') {
    cls = sync.realtime === 'live' ? 'live' : 'polling';
    text = sync.realtime === 'live' ? 'Live sync' : 'Sync every 15 s';
  }
  const title = sync.lastSyncAt ? `Last synced at ${new Date(sync.lastSyncAt).toLocaleTimeString()}${sync.error ? ` · ${sync.error}` : ''}` : sync.error ?? '';
  return <span className={`sync-chip ${cls}`} title={title} role="status"><span className="dot" aria-hidden="true" />{text}</span>;
}
