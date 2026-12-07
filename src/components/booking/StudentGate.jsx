import { useState } from 'react';
import { CircleUserRound } from 'lucide-react';
import { useDemo } from '../../hooks/useDemo.jsx';
import { DEMO_STUDENTS } from '../../domain/engine.js';
import { Notice } from '../ui/Notice.jsx';

/** Shown where an authenticated booking context is required (Section 6.5.1). */
export function StudentGate({ children, purpose = 'continue' }) {
  const { student, signIn, mode } = useDemo();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (student) return children;
  const choose = async (k) => {
    setBusy(true); setError('');
    const res = await signIn(k);
    setBusy(false);
    if (res && res.ok === false) setError(res.message);
  };
  return (
    <div className="card card-pad gate">
      <div className="gate-icon"><CircleUserRound aria-hidden="true" /></div>
      <h3>Choose a demo student session to {purpose}</h3>
      <p className="muted">
        The report binds every booking to a signed-in user. This prototype uses clearly labelled demo sessions instead –
        no NIM, password, campus account or personal data. <strong>A demo session is not university authentication.</strong>
        {mode === 'online' && ' This device gets its own anonymous session; to use a booking made on another device, scan its handoff QR.'}
      </p>
      <div className="row">
        {DEMO_STUDENTS.map((k) => (
          <button key={k} type="button" className="btn btn-primary" disabled={busy} onClick={() => choose(k)}>
            Continue as Demo Student {k}
          </button>
        ))}
      </div>
      {error && <Notice tone="danger" title="Demo session not started.">{error}</Notice>}
    </div>
  );
}
