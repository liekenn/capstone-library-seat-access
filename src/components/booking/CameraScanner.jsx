import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';
import { startScanner } from '../../services/qrScanner.js';

/** Real camera scanning of a seat QR label. Falls back with a clear error, never silently. */
export function CameraScanner({ onScan, disabled }) {
  const videoRef = useRef(null);
  const scannerRef = useRef(null);
  const [status, setStatus] = useState('idle'); // idle | starting | scanning | error
  const [error, setError] = useState('');

  const stop = () => {
    scannerRef.current?.stop();
    scannerRef.current?.destroy();
    scannerRef.current = null;
  };

  useEffect(() => stop, []);

  const start = async () => {
    setStatus('starting');
    setError('');
    try {
      if (!window.isSecureContext) throw new Error('The camera needs a secure (HTTPS) page. GitHub Pages is HTTPS; local previews must use localhost.');
      scannerRef.current = await startScanner(videoRef.current, (text) => {
        stop();
        setStatus('idle');
        onScan(text);
      });
      setStatus('scanning');
    } catch (e) {
      stop();
      setStatus('error');
      const msg = e?.name === 'NotAllowedError' ? 'Camera permission was denied.' : (e?.message || String(e));
      setError(msg);
    }
  };

  return (
    <div className="stack">
      <div className="scanner">
        <video ref={videoRef} muted playsInline style={{ display: status === 'scanning' ? 'block' : 'none', position: 'absolute', inset: 0 }} />
        {status === 'scanning' && <><span className="frame" aria-hidden="true" /><span className="line" aria-hidden="true" /></>}
        {status !== 'scanning' && (
          <div className="scanner-msg">
            {status === 'error' ? <CameraOff aria-hidden="true" /> : <Camera aria-hidden="true" />}
            <div>
              {status === 'starting' && 'Starting camera…'}
              {status === 'idle' && 'Point your camera at the QR label on the seat.'}
              {status === 'error' && <><strong style={{ color: '#fff' }}>Camera unavailable.</strong> {error} Use the demo scan or the seat-number fallback instead.</>}
            </div>
            <button type="button" className="btn btn-accent" onClick={start} disabled={disabled || status === 'starting'}>
              <Camera aria-hidden="true" />{status === 'error' ? 'Try camera again' : 'Start camera'}
            </button>
          </div>
        )}
      </div>
      {status === 'scanning' && <button type="button" className="btn btn-outline" onClick={() => { stop(); setStatus('idle'); }}>Stop camera</button>}
    </div>
  );
}
