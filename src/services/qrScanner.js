/**
 * Camera QR scanning, loaded on demand. Requires HTTPS (GitHub Pages is HTTPS) and camera permission.
 */
export async function startScanner(videoEl, onResult) {
  const { default: QrScanner } = await import('qr-scanner');
  const hasCamera = await QrScanner.hasCamera();
  if (!hasCamera) throw new Error('No camera was found on this device.');
  const scanner = new QrScanner(videoEl, (result) => onResult(result.data), {
    preferredCamera: 'environment',
    highlightScanRegion: true,
    highlightCodeOutline: true,
    maxScansPerSecond: 4,
  });
  await scanner.start();
  return scanner;
}
