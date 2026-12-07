import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { PHASE1_AREAS } from '../data/areas.js';
import { PHASE1_SEATS } from '../data/registry.js';
import { checkInUrlForToken } from '../services/qrToken.js';
import { useSeatLabels } from '../hooks/useSeatLabels.js';
import { qrDataUrl } from '../services/qrImage.js';
import { Notice } from '../components/ui/Notice.jsx';
import { SkeletonBlock } from '../components/ui/Empty.jsx';

export default function DemoLabels() {
  const [area, setArea] = useState('ML-PC');
  const [images, setImages] = useState({});
  const [error, setError] = useState('');
  const labels = useSeatLabels();
  const seats = PHASE1_SEATS.filter((s) => s.areaId === area);

  useEffect(() => {
    let alive = true;
    if (labels.status !== 'ok') return undefined;
    Promise.all(seats.map(async (s) => [s.seatId, await qrDataUrl(checkInUrlForToken(labels.tokens[s.seatId]))]))
      .then((pairs) => { if (alive) setImages((m) => ({ ...m, ...Object.fromEntries(pairs) })); })
      .catch((e) => alive && setError(String(e?.message ?? e)));
    return () => { alive = false; };
  }, [area, labels]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="container page">
      <header className="page-head no-print">
        <span className="eyebrow">Demo Toolkit · Academic testing only</span>
        <h1>Demo QR seat labels</h1>
        <p className="lead">Show these on a second screen or print them, then scan with a phone camera to test the real QR check-in flow. Each code holds a check-in link with an opaque token, not the seat ID.</p>
      </header>
      <div className="stack no-print" style={{ marginBottom: 20 }}>
        <Notice tone="warn" title="Demo labels only.">Not for placement in the library. Label design, printing and placement need library approval (Figure 6.3, Table 6.13).</Notice>
        <div className="row-between">
          <div className="chip-group" role="group" aria-label="Area">
            {PHASE1_AREAS.map((a) => <button key={a.id} type="button" className="chip" aria-pressed={area === a.id} onClick={() => setArea(a.id)}>{a.id} · {a.count}</button>)}
          </div>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer aria-hidden="true" />Print this area</button>
        </div>
      </div>
      {labels.status === 'closed' && <Notice tone="warn" title="Seat labels are not available right now.">{labels.message}</Notice>}
      {error && <Notice tone="danger" title="QR images could not be generated.">{error}</Notice>}
      {labels.status !== 'closed' && (
      <div className="labels-grid">
        {seats.map((s) => (
          <div key={s.seatId} className="qr-label">
            {images[s.seatId] ? <img src={images[s.seatId]} alt={`QR label for ${s.seatId}`} /> : <SkeletonBlock height={150} />}
            <div className="lbl-id">{s.seatId}</div>
            <div className="lbl-sub">Scan to check in · Demo label</div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
}
