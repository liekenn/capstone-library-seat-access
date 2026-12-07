import { BellRing, CircleCheck, Info, OctagonAlert, X } from 'lucide-react';
import { useDemo } from '../../hooks/useDemo.jsx';

const ICON = { warn: BellRing, ok: CircleCheck, danger: OctagonAlert, info: Info };

export function Toasts() {
  const { toasts, dismissToast } = useDemo();
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => {
        const Icon = ICON[t.tone] ?? Info;
        return (
          <div key={t.id} className={`toast ${t.tone}`} role={t.tone === 'warn' || t.tone === 'danger' ? 'alert' : 'status'}>
            <Icon aria-hidden="true" />
            <div><b>{t.title}</b>{t.body && <p>{t.body}</p>}</div>
            <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss notification"><X size={18} aria-hidden="true" /></button>
          </div>
        );
      })}
    </div>
  );
}
