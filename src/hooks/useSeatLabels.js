import { useEffect, useState } from 'react';
import { useDemo } from './useDemo.jsx';

/**
 * Seat label tokens for the demo printer and the desktop "demo scan".
 * Local mode: the client-side demo tokens. Online mode: fetched from the server only while the
 * project owner has opened the demo toolkit (seat tokens are otherwise never sent to browsers).
 */
export function useSeatLabels() {
  const { demo, mode, toolkit } = useDemo();
  const [result, setResult] = useState({ status: 'loading', tokens: {}, message: '' });
  const open = mode !== 'online' || toolkit?.labels;

  useEffect(() => {
    let alive = true;
    if (!open) return undefined;
    demo.labels().then((res) => {
      if (!alive) return;
      if (res?.ok) setResult({ status: 'ok', tokens: Object.fromEntries(res.labels.map((l) => [l.seatId, l.token])), message: '' });
      else setResult({ status: 'closed', tokens: {}, message: res?.message ?? 'Labels unavailable.' });
    });
    return () => { alive = false; };
  }, [demo, open]);

  if (!open) return { status: 'closed', tokens: {}, message: toolkit?.reason ?? 'Labels unavailable.' };
  return result;
}
