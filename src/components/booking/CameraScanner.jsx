import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, RefreshCw, SwitchCamera } from 'lucide-react';
import { startScanner } from '../../services/qrScanner.js';

/** Scans the QR printed on the physical seat; never confuses it with booking handoff. */
export function CameraScanner({ onScan, disabled }) {
  const videoRef = useRef(null);
  const scannerRef = useRef(null);
  const runRef = useRef(0);
  const onScanRef = useRef(onScan);
  const [status, setStatus] = useState('idle');
  const [facing, setFacing] = useState('environment');
  const [error, setError] = useState('');
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const stopScanner = useCallback(() => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner) {
      try { scanner.stop(); } catch { /* already stopped */ }
      try { scanner.destroy(); } catch { /* already destroyed */ }
    }
    const video = videoRef.current;
    if (video) {
      const stream = video.srcObject;
      if (stream && typeof stream.getTracks === 'function') {
        stream.getTracks().forEach((track) => track.stop());
      }
      try { video.pause(); } catch { /* browser already stopped it */ }
      video.srcObject = null;
    }
  }, []);

  useEffect(() => () => {
    runRef.current += 1;
    stopScanner();
  }, [stopScanner]);

  const stop = () => {
    runRef.current += 1;
    stopScanner();
    setStatus('idle');
    setError('');
  };

  const start = async (camera = facing) => {
    const run = ++runRef.current;
    stopScanner();
    setFacing(camera);
    setStatus('starting');
    setError('');
    try {
      if (!window.isSecureContext) {
        throw new Error('Camera access requires HTTPS. Open the published GitHub Pages address.');
      }
      const scanner = await startScanner(videoRef.current, (text) => {
        if (run !== runRef.current) return;
        runRef.current += 1;
        stopScanner();
        setStatus('idle');
        onScanRef.current(text);
      }, { camera });
      if (run !== runRef.current) {
        scanner.stop();
        scanner.destroy();
        return;
      }
      scannerRef.current = scanner;
      setStatus('scanning');
    } catch (e) {
      if (run !== runRef.current) return;
      stopScanner();
      setStatus('error');
      const message = e?.name === 'NotAllowedError'
        ? 'Camera permission was denied. Enable camera access in your browser settings.'
        : e?.name === 'NotReadableError'
          ? 'The camera is being used by another app. Close that app and try again.'
          : (e?.message || String(e));
      setError(message);
    }
  };

  const live = status === 'starting' || status === 'scanning';

  return (
    <div className="stack">
      <div className="scanner" data-camera-state={status}>
        {/* Keep video VISIBLE even while starting, before scanner.start() resolves. */}
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label="Live camera preview for scanning the physical seat QR"
          style={{ display: live ? 'block' : 'none', position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', background: '#080f1c' }}
        />
        {status === 'scanning' && <><span className="frame" aria-hidden="true" /><span className="line" aria-hidden="true" /></>}
        {status !== 'scanning' && (
          <div className={`scanner-msg${status === 'starting' ? ' scanner-msg-loading' : ''}`}>
            {status === 'error' ? <CameraOff aria-hidden="true" /> : <Camera aria-hidden="true" />}
            <div role={status === 'error' ? 'alert' : 'status'}>
              {status === 'starting' && 'Starting camera…'}
              {status === 'idle' && 'Point your camera at the printed shared demo QR. The actual design uses a separate QR for each seat.'}
              {status === 'error' && <><strong style={{ color: '#fff' }}>Camera unavailable.</strong> {error}</>}
            </div>
            {status !== 'starting' && (
              <button type="button" className="btn btn-accent" onClick={() => start()} disabled={disabled}>
                <Camera aria-hidden="true" />{status === 'error' ? 'Try again' : 'Start camera'}
              </button>
            )}
          </div>
        )}
      </div>
      {status === 'scanning' && (
        <div className="row">
          <button type="button" className="btn btn-outline" disabled={disabled} onClick={() => start(facing === 'environment' ? 'user' : 'environment')}>
            <SwitchCamera aria-hidden="true" />Switch camera
          </button>
          <button type="button" className="btn btn-outline" disabled={disabled} onClick={() => start(facing)}>
            <RefreshCw aria-hidden="true" />Restart preview
          </button>
          <button type="button" className="btn btn-ghost" onClick={stop}>Stop camera</button>
        </div>
      )}
      {status === 'error' && (
        <button type="button" className="btn btn-outline" onClick={() => start(facing === 'environment' ? 'user' : 'environment')} disabled={disabled}>
          <SwitchCamera aria-hidden="true" />Try another camera
        </button>
      )}
      <p className="small muted" style={{ margin: 0 }}>
        If the preview stays black, close other camera apps and tap <strong>Switch camera</strong> or <strong>Restart preview</strong>.
        You can also scan the printed seat QR using your phone's regular Camera app: it opens this website's check-in confirmation directly.
      </p>
    </div>
  );
}
