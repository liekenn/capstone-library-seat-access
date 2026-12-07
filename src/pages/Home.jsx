import { Link } from 'react-router-dom';
import {
  ArrowRight, Armchair, CalendarClock, CircleHelp, LayoutGrid, LogOut, Monitor, QrCode, Search, ShieldCheck, Timer, Users,
} from 'lucide-react';
import { useDemo } from '../hooks/useDemo.jsx';
import { PHASE1_AREAS } from '../data/areas.js';
import { areaSummary } from '../domain/seatStatus.js';
import { SimBadge } from '../components/ui/Badges.jsx';
import { isOpen } from '../domain/time.js';

const img = (f) => `${import.meta.env.BASE_URL}images/${f}`;
const AREA_ICON = { 'ML-IND': Armchair, 'ML-PC': Monitor, 'ML-CUB': LayoutGrid, 'ML-G6': Users };

export default function Home() {
  const { state, now, mode } = useDemo();
  const summaries = PHASE1_AREAS.map((a) => ({ area: a, s: areaSummary(state, a.id, now) }));
  const open = isOpen(now, state.calendar, state.demoPractice);

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-media">
          <picture>
            <source media="(max-width: 900px)" srcSet={img('adam-kurniawan-library-mobile.webp')} type="image/webp" />
            <source srcSet={`${img('adam-kurniawan-library-1200.webp')} 1200w, ${img('adam-kurniawan-library-1900.webp')} 1900w`} sizes="100vw" type="image/webp" />
            <img src={img('adam-kurniawan-library.jpg')} alt="Reference collection shelves at the Adam Kurniawan Library, with a framed portrait above the Reference sign" fetchPriority="high" />
          </picture>
          <span className="hero-credit">Photo: Adam Kurniawan Library official website · permission pending · <Link to="/about#photo">details</Link></span>
        </div>
        <div className="hero-content">
          <div className="container">
            <div className="hero-copy">
              <span className="eyebrow">Adam Kurniawan Library · Academic prototype</span>
              <h1 id="hero-title">Know your seat <em>before</em> you walk in.</h1>
              <p>
                Check verified seat status by area, hold a specific seat, and confirm it with the QR label at the seat.
                A controlled demo of the QR reservation concept from our capstone report.
              </p>
              <div className="row">
                <Link to="/find" className="btn btn-accent btn-lg"><Search aria-hidden="true" />Find a seat</Link>
                <Link to="/how-it-works" className="btn btn-light btn-lg">How it works</Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container stat-strip">
        <div className="card" role="list" aria-label="Phase 1 pilot facts">
          <div className="stat" role="listitem"><div className="num">84</div><div className="lbl">Phase 1 positions in four areas</div><div className="src">Registry, report Table 6.7</div></div>
          <div className="stat" role="listitem"><div className="num">42</div><div className="lbl">Maximum advance holds (50%)</div><div className="src">Proposed cap, Table 6.8</div></div>
          <div className="stat" role="listitem"><div className="num">{state.demoPractice ? 30 : 15}<small style={{ fontSize: '1rem' }}> {state.demoPractice ? 'sec' : 'min'}</small></div><div className="lbl">{state.demoPractice ? 'Demo check-in countdown after booking' : 'Arrival grace after start time'}</div><div className="src">{state.demoPractice ? 'Academic demo override only' : 'Proposed, Table 6.2'}</div></div>
          <div className="stat" role="listitem"><div className="num">3<small style={{ fontSize: '1rem' }}> h</small></div><div className="lbl">Maximum session after check-in</div><div className="src">Proposed, Table 6.2</div></div>
        </div>
      </div>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Phase 1 pilot areas</span>
              <h2>Choose the kind of seat you need</h2>
              <p>Only these four Main Library areas take QR reservations in Phase 1. The other 111 positions stay walk-in only until the pilot gate is passed.</p>
            </div>
            <SimBadge>Counts from a simulated fixture{open ? '' : ' · library closed'}</SimBadge>
          </div>
          <div className="area-tiles">
            {summaries.map(({ area, s }) => {
              const Icon = AREA_ICON[area.id];
              return (
                <Link key={area.id} to={`/find?area=${area.id}`} className="card card-hover area-tile">
                  <span className="tile-icon"><Icon aria-hidden="true" /></span>
                  <div>
                    <span className="area-code">{area.id}</span>
                    <h3 style={{ marginTop: 8 }}>{area.name}</h3>
                  </div>
                  <p>{area.blurb}</p>
                  <div className="tile-meta">
                    <span><b>{s.counts.AVAILABLE}</b> available of {area.count}</span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">The student journey</span>
              <h2>Four screens, one clear path</h2>
              <p>Screens S1–S4 follow report Table 6.9. Each one enforces the rule written next to it.</p>
            </div>
            <Link to="/how-it-works" className="btn btn-outline">Full walkthrough <ArrowRight aria-hidden="true" /></Link>
          </div>
          <div className="steps">
            <div className="step"><span className="code">S1</span><span className="step-no">01</span><div className="step-icon"><Search aria-hidden="true" /></div><h3>Find a seat</h3><p>Filter by seat type and area. Every count shows when it was last verified; stale data becomes UNKNOWN.</p></div>
            <div className="step"><span className="code">S2</span><span className="step-no">02</span><div className="step-icon"><CalendarClock aria-hidden="true" /></div><h3>Hold a specific seat</h3><p>Reserve only a recently verified, available seat within the area cap. You get a Booking ID and a deadline.</p></div>
            <div className="step"><span className="code">S3</span><span className="step-no">03</span><div className="step-icon"><QrCode aria-hidden="true" /></div><h3>Scan at the seat</h3><p>{state.demoPractice ? 'Use the shared demo QR within 30 seconds of booking. A missed deadline expires the hold.' : 'Check-in needs the right seat label, your own active hold and the 15-minute arrival window.'}</p></div>
            <div className="step"><span className="code">S4</span><span className="step-no">04</span><div className="step-icon"><CircleHelp aria-hidden="true" /></div><h3>Report a problem</h3><p>If the seat is taken or broken, report it. The seat turns UNKNOWN and waits for staff verification.</p></div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container promise-grid">
          <div className="card card-navy card-pad">
            <span className="eyebrow" style={{ color: 'var(--teal-400)' }}>Honest by design</span>
            <h2>A booking is not proof that a seat is empty</h2>
            <p style={{ color: '#c9d5e8' }}>The prototype keeps two separate records, exactly as the report requires.</p>
            <ul className="promise-list">
              <li><ShieldCheck aria-hidden="true" /><div><b>Booking state</b><span>REQUESTED → HELD → CHECKED_IN → CHECKED_OUT, or CANCELLED, EXPIRED, DISPUTED.</span></div></li>
              <li><LayoutGrid aria-hidden="true" /><div><b>Physical seat status</b><span>Available, occupied, belongings only, temporarily away, held, out of service or unknown.</span></div></li>
              <li><Timer aria-hidden="true" /><div><b>Expiry never frees a seat</b><span>When a hold expires or you check out, the seat shows UNKNOWN until it is verified again.</span></div></li>
              <li><LogOut aria-hidden="true" /><div><b>Reminders you cannot miss</b><span>A banner that stays on screen, with alerts at 30, 15 and 5 minutes and at session end.</span></div></li>
            </ul>
          </div>
          <div className="card card-wood card-pad stack">
            <span className="eyebrow" style={{ color: 'var(--wood-700)' }}>Before you try it</span>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem', fontWeight: 600 }}>What this demo is, and is not</h3>
            <p>Seat statuses come from a <strong>simulated verification fixture</strong>, not from the library. {mode === 'online' ? 'Bookings are kept in a shared demo database, so your laptop and phone see the same booking.' : 'In this local demo build, data is saved only in this browser.'}</p>
            <p>You sign in as <strong>Demo Student A, B or C</strong>. No NIM, password or personal data is used, and a demo session is not university authentication.</p>
            <p>The time limits and caps are <strong>proposed design parameters</strong> under test. They are not approved library policy.</p>
            <div className="row">
              <Link to="/about" className="btn btn-primary">Read the disclaimer</Link>
              <Link to="/rules" className="btn btn-outline">See the rules</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section-tight" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="cta-band">
            <div>
              <h2>Ready to try the full journey?</h2>
              <p>Find a seat, hold it, scan the demo QR label and check out, all in a few minutes.</p>
            </div>
            <div className="row">
              <Link to="/find" className="btn btn-accent btn-lg">Start with S1 <ArrowRight aria-hidden="true" /></Link>
              <Link to="/demo" className="btn btn-light btn-lg">Demo Toolkit</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
