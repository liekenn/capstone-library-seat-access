import { CircleCheck, FlaskConical, Info, OctagonAlert, TriangleAlert } from 'lucide-react';

const ICONS = { info: Info, warn: TriangleAlert, danger: OctagonAlert, ok: CircleCheck, sim: FlaskConical };

export function Notice({ tone = 'info', title, children, role }) {
  const Icon = ICONS[tone] ?? Info;
  return (
    <div className={`notice notice-${tone}`} role={role}>
      <Icon aria-hidden="true" />
      <div>
        {title && <strong>{title}</strong>}
        {title && children ? ' ' : null}
        {children}
      </div>
    </div>
  );
}
