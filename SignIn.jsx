import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleCheck } from 'lucide-react';
import { useDemo } from '../hooks/useDemo.jsx';
import { DEMO_STUDENTS } from '../domain/engine.js';
import { activeBookingForSession } from '../domain/seatStatus.js';
import { Notice } from '../components/ui/Notice.jsx';
import { Dialog } from '../components/ui/Dialog.jsx';

export default function SignIn() {
  const { state, studentKey, student, signIn, signOut, mode } = useDemo();
  const navigate = useNavigate();
  const [pending, setPending] = useState(null); // key awaiting confirmation (online switch)
  const [error, setError] = useState('');
  const myActive = student ? activeBookingForSession(state, student.sessionId) : null;

  const go = async (k) => {
    setPending(null); setError('');
    const res = await signIn(k);
    if (res && res.ok === false) { setError(res.message); return; }
    navigate('/find');
  };
  const pick = (k) => {
    if (mode === 'online' && student && studentKey !== k) setPending(k);
    else go(k);
  };

  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow">Demo student session</span>
        <h1>Choose who you are in this demo</h1>
        <p className="lead">
          Every booking is bound to the session that made it, and check-in only works for that session (or a device it handed the booking to).
          {mode === 'online'
            ? ' Each browser or phone is its own anonymous session. Use a second device or a private window as another student to test wrong-user and duplicate-booking cases.'
            : ' Switch between students to test wrong-user and duplicate-booking cases.'}
        </p>
      </header>
      <div className="student-cards">
        {DEMO_STUDENTS.map((k) => {
          const s = state.students[k];
          const current = studentKey === k;
          const active = s?.sessionId ? activeBookingForSession(state, s.sessionId) : null;
          return (
            <button key={k} type="button" className={`student-card${current ? ' current' : ''}`} onClick={() => pick(k)}>
              <div className="row-between">
                <span className="avatar-lg">{k}</span>
                {current && <span className="badge badge-confirmed"><CircleCheck aria-hidden="true" />This device</span>}
              </div>
              <strong style={{ fontSize: '1.1rem', color: 'var(--navy-900)' }}>{current ? student.label : `Demo Student ${k}`}</strong>
              <span className="small muted">{current ? (active ? `Active booking ${active.id} · ${active.seatId}` : 'No active booking') : mode === 'online' ? 'Start an anonymous session as this student' : (active ? `Active booking ${active.id} · ${active.seatId}` : 'No active booking')}</span>
              {s?.sessionId && <code>Session ID …{s.sessionId.slice(-12)}</code>}
            </button>
          );
        })}
      </div>
      {studentKey === 'L' && student && (
        <Notice tone="info" title={`This device: ${student.label}.`}>It joined a booking through a handoff QR and has its own anonymous session (…{student.sessionId.slice(-12)}).</Notice>
      )}
      {error && <div style={{ marginTop: 16 }}><Notice tone="danger" title="Demo session not started.">{error}</Notice></div>}
      <div className="stack" style={{ marginTop: 28 }}>
        <Notice tone="warn" title="A demo session is not university authentication.">
          There is no NIM, password, PIN, campus account or personal data here.{mode === 'online' ? ' The session is an anonymous Supabase sign-in that only links bookings to this device.' : ' The random session ID only links bookings to a test user.'}{' '}
          It lets the report&rsquo;s user–booking–seat check be demonstrated (Table 6.1, Section 6.5.1). The report expects real sign-in only after
          IT and privacy approval (OI-4, OI-8).
        </Notice>
        {mode !== 'online' && <Notice tone="info">The chosen student is remembered per browser tab, so you can open two tabs as Student A and Student B.</Notice>}
        {student && <div><button type="button" className="btn btn-outline" onClick={() => (mode === 'online' && myActive ? setPending('LEAVE') : signOut())}>Leave demo session</button></div>}
      </div>

      <Dialog open={Boolean(pending)} onClose={() => setPending(null)} labelledBy="switch-title">
        <h2 id="switch-title">{pending === 'LEAVE' ? 'Leave this demo session?' : `Start a new session as Demo Student ${pending}?`}</h2>
        <p className="muted">
          On the shared backend, a different student means a new anonymous session on this device. Bookings of the current session
          ({student?.label}) stay in the database but this device can no longer open them{myActive ? ` – including active booking ${myActive.id}` : ''}.
          To keep access, first open the booking on your phone with its handoff QR.
        </p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-outline" onClick={() => setPending(null)}>Stay as {student?.label}</button>
          <button type="button" className="btn btn-danger-solid" onClick={() => (pending === 'LEAVE' ? (setPending(null), signOut()) : go(pending))}>
            {pending === 'LEAVE' ? 'Leave session' : 'Start new session'}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
