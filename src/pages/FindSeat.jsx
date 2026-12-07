import { useSearchParams, Link } from 'react-router-dom';
import { Armchair, LayoutGrid, LifeBuoy, Monitor, SearchX, Users } from 'lucide-react';
import { useDemo } from '../hooks/useDemo.jsx';
import { AREAS, PHASE, PHASE1_AREAS, SEAT_TYPES, areaById } from '../data/areas.js';
import { seatsInArea } from '../data/registry.js';
import { activeBookingForSession, areaSummary, effectiveStatus, heldAdvanceCount, isOfferable } from '../domain/seatStatus.js';
import { AreaCard } from '../components/seats/AreaCard.jsx';
import { SeatMap } from '../components/seats/SeatMap.jsx';
import { StatusLegend } from '../components/seats/StatusLegend.jsx';
import { SimBadge } from '../components/ui/Badges.jsx';
import { Empty } from '../components/ui/Empty.jsx';
import { SystemNotices } from '../components/booking/SystemNotices.jsx';
import { FreshnessStamp } from '../components/seats/FreshnessStamp.jsx';

const TYPE_ICON = { INDIVIDUAL: Armchair, WITH_PC: Monitor, CUBICLE: LayoutGrid, GROUP6: Users };

export default function FindSeat() {
  const { state, now, sessionId } = useDemo();
  const [params, setParams] = useSearchParams();
  const type = params.get('type') ?? 'ALL';
  const requestedArea = params.get('area');
  const onlyFree = params.get('free') === '1';

  const visibleAreas = PHASE1_AREAS.filter((a) => type === 'ALL' || a.seatType === type);
  const areaId = visibleAreas.some((a) => a.id === requestedArea) ? requestedArea : visibleAreas[0]?.id;
  const area = areaById(areaId);
  const mine = sessionId ? activeBookingForSession(state, sessionId) : null;

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v == null ? next.delete(k) : next.set(k, v)));
    setParams(next, { replace: true });
  };

  const freeSeats = seatsInArea(areaId).filter((s) => isOfferable(state, s.seatId, now)).map((s) => s.seatId);
  const summary = areaSummary(state, areaId, now);
  const phase2 = AREAS.filter((a) => a.phase !== PHASE.ONE);

  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow"><span className="screen-code">S1</span> Find a seat</span>
        <h1>Find a seat</h1>
        <p className="lead">Choose a seat type and an area. Counts are grouped by physical status, and every figure shows when it was last verified.</p>
      </header>

      <SystemNotices />

      <div className="card find-toolbar">
        <div className="toolbar-row">
          <div className="chip-group" role="group" aria-label="Seat type">
            <span className="label">Seat type</span>
            <button type="button" className="chip" aria-pressed={type === 'ALL'} onClick={() => update({ type: null })}>All types</button>
            {Object.values(SEAT_TYPES).map((t) => {
              const Icon = TYPE_ICON[t.id];
              return (
                <button key={t.id} type="button" className="chip" aria-pressed={type === t.id} onClick={() => update({ type: t.id, area: null })}>
                  <Icon aria-hidden="true" />{t.label}
                </button>
              );
            })}
          </div>
          <SimBadge>Simulated verified fixture – not live occupancy</SimBadge>
        </div>
        <div className="toolbar-row">
          <label className="toggle">
            <input type="checkbox" checked={onlyFree} onChange={(e) => update({ free: e.target.checked ? '1' : null })} />
            Show free seats only
          </label>
          <Link to="/help" className="btn btn-ghost btn-sm"><LifeBuoy aria-hidden="true" />I cannot use a phone: desk help</Link>
        </div>
      </div>

      <div className="area-cards">
        {visibleAreas.map((a) => (
          <AreaCard key={a.id} area={a} summary={areaSummary(state, a.id, now)} now={now} selected={a.id === areaId}
            heldAdvance={heldAdvanceCount(state, a.id)} practiceMode={state.demoPractice} onSelect={(id) => update({ area: id })} />
        ))}
      </div>

      {area && (
        <section className="card map-card" aria-labelledby="map-title">
          <div className="map-head">
            <div>
              <h2 id="map-title" style={{ fontSize: '1.45rem', marginBottom: 4 }}>{area.name} <span className="muted" style={{ fontFamily: 'var(--font-sans)', fontSize: '1rem' }}>· {area.id}</span></h2>
              <p className="muted small" style={{ margin: 0 }}>{SEAT_TYPES[area.seatType].long} · {area.count} positions · {area.scheme}</p>
            </div>
            <span className="schematic-tag">Schematic – not a surveyed floor plan</span>
          </div>
          <SeatMap areaId={area.id} state={state} now={now} onlyAvailable={onlyFree} mySeatId={mine?.seatId} />
          <div className="row-between" style={{ marginTop: 18 }}>
            <StatusLegend />
            <FreshnessStamp verifiedAt={summary.newestVerifiedAt} now={now} prefix="Newest status" practiceMode={state.demoPractice} />
          </div>

          <div style={{ marginTop: 22 }}>
            <h3 style={{ fontSize: '1rem' }}>Verified available now in {area.id}</h3>
            {freeSeats.length ? (
              <div className="alt-list">
                {freeSeats.map((id) => <Link key={id} to={`/seat/${id}`}>{id}</Link>)}
              </div>
            ) : (
              <Empty icon={SearchX} title={`No verified available ${SEAT_TYPES[area.seatType].label.toLowerCase()} seat right now`}>
                Seats of another type are not shown as a match. Try again later, choose another seat type, or use the desk route.
              </Empty>
            )}
          </div>
        </section>
      )}

      <section style={{ marginTop: 32 }} aria-labelledby="p2-title">
        <h2 id="p2-title" style={{ fontSize: '1.35rem' }}>Other areas (not in the Phase 1 pilot)</h2>
        <p className="muted">These areas are in the registry so totals reconcile (199 records), but they cannot be reserved with QR in Phase 1. Their status is not audited in this prototype, so it is shown as UNKNOWN.</p>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Area</th><th>Location</th><th>Positions</th><th>Access in Phase 1</th><th>Status shown</th></tr></thead>
            <tbody>
              {phase2.map((a) => (
                <tr key={a.id}>
                  <td><span className="area-code">{a.id}</span> {a.name}</td>
                  <td>{a.location}</td>
                  <td>{a.count}</td>
                  <td>{a.phase === PHASE.EXCLUDED ? 'Not a student seat (excluded)' : 'Walk-in only – no QR advance hold'}</td>
                  <td>{effectiveStatus(state, seatsInArea(a.id)[0].seatId, now).status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
