import QRCode from 'qrcode';

export function qrDataUrl(text, size = 220) {
  return QRCode.toDataURL(text, { width: size, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0f2340', light: '#ffffff' } });
}
