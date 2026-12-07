/**
 * Scan a physical seat QR using a live camera stream.
 * The video must already be VISIBLE before start(): some mobile browsers do not
 * render or deliver frames to a video that is display:none at start time.
 */
export async function startScanner(videoEl, onResult, { camera = 'environment' } = {}) {
  if (!videoEl) throw new Error('Camera preview element is not ready. Please try again.');
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser does not support camera access. Open the HTTPS site in Chrome or Safari, or scan the seat label using the phone Camera app.');
  }

  const { default: QrScanner } = await import('qr-scanner');
  videoEl.muted = true;
  videoEl.autoplay = true;
  videoEl.playsInline = true;
  videoEl.setAttribute('playsinline', '');

  const scanner = new QrScanner(videoEl, (result) => {
    const data = typeof result === 'string' ? result : result?.data;
    if (data) onResult(data);
  }, {
    preferredCamera: camera,
    highlightScanRegion: true,
    highlightCodeOutline: true,
    maxScansPerSecond: 5,
  });

  try {
    // No preliminary hasCamera() call: it can open a second camera stream on mobile.
    await scanner.start();
    if (videoEl.paused) await videoEl.play();
    const active = videoEl.srcObject?.getVideoTracks?.().some((track) => track.readyState === 'live');
    if (!active) throw new Error('The browser did not start a live camera stream. Close other camera apps and try again.');
    return scanner;
  } catch (error) {
    scanner.stop();
    scanner.destroy();
    throw error;
  }
}
