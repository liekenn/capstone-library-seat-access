import { FlaskConical, ShieldCheck, Sparkles, TriangleAlert } from 'lucide-react';
import { PROVENANCE } from '../../config/policy.js';

export function SimBadge({ children = 'Simulated data' }) {
  return <span className="badge badge-sim"><FlaskConical aria-hidden="true" />{children}</span>;
}

export function ProvenanceBadge({ provenance }) {
  if (provenance === 'REPORT_CONFIRMED') {
    return <span className="badge badge-confirmed" title={PROVENANCE[provenance]}><ShieldCheck aria-hidden="true" />Confirmed in report</span>;
  }
  if (provenance === 'DEMO_ASSUMPTION') {
    return <span className="badge badge-demo" title={PROVENANCE[provenance]}><Sparkles aria-hidden="true" />Demo assumption</span>;
  }
  return <span className="badge badge-proposed" title={PROVENANCE[provenance]}><TriangleAlert aria-hidden="true" />Proposed, not approved</span>;
}
