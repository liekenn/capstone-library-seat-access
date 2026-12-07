/**
 * PRIVATE owner-side tool. Export private.seat_tokens to CSV in Supabase SQL Editor.
 * The resulting HTML and the CSV MUST NOT be committed to a public repository.
 * Usage: node scripts/print-seat-labels.mjs private-labels/seats.csv
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';

const input = process.argv[2];
const out = path.resolve('private-labels/seat-qr-labels.html');
const base = 'https://liekenn.github.io/capstone-library-seat-access/#/c/';

if (!input) {
  console.error('Usage: node scripts/print-seat-labels.mjs private-labels/seats.csv');
  process.exit(1);
}

function parseCsvLine(line) {
  const fields = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i += 1; }
      else quoted = !quoted;
    } else if (c === ',' && !quoted) {
      fields.push(value.trim()); value = '';
    } else value += c;
  }
  fields.push(value.trim());
  return fields;
}

const csv = (await fs.readFile(path.resolve(input), 'utf8')).replace(/^\uFEFF/, '').trim();
const lines = csv.split(/\r?\n/).filter(Boolean).map(parseCsvLine);
const header = lines.shift()?.map((v) => v.toLowerCase());
if (!header || !header.includes('seat_id') || !header.includes('token')) {
  throw new Error('CSV must have columns named seat_id and token, exported from private.seat_tokens.');
}
const iSeat = header.indexOf('seat_id');
const iToken = header.indexOf('token');
const seats = lines.map((r) => ({ seatId: r[iSeat], token: r[iToken] }));
const seen = new Set();
for (const s of seats) {
  if (!/^ML-(IND|PC|CUB|G6)-[A-Z0-9-]+$/.test(s.seatId) || !/^s[0-9a-f]{32}$/i.test(s.token)) {
    throw new Error('Unexpected seat ID or token format; refused to create printable labels.');
  }
  if (seen.has(s.seatId)) throw new Error(`Duplicate seat ID: ${s.seatId}`);
  seen.add(s.seatId);
}
if (!seats.length || seats.length > 84) throw new Error('Expected between 1 and 84 Phase 1 seat labels.');

const cards = await Promise.all(seats.sort((a, b) => a.seatId.localeCompare(b.seatId)).map(async (s) => {
  const image = await QRCode.toDataURL(`${base}${s.token}`, { width: 400, margin: 2, errorCorrectionLevel: 'M' });
  return `<article class="label"><div class="brand">PRESIDENT UNIVERSITY · CAPSTONE PROTOTYPE</div><img alt="Seat QR ${s.seatId}" src="${image}"><strong>${s.seatId}</strong><p>Scan this QR on arrival to check in</p><small>Controlled academic pilot — not an official library service</small></article>`;
}));

const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Private Prototype Seat QR Labels</title><style>
@page {size:A4;margin:12mm} *{box-sizing:border-box}body{margin:0;padding:16px;font-family:Arial,sans-serif;color:#152943;background:#f6f6f6}
.notice{max-width:800px;margin:0 auto 20px;color:#694520}.labels{max-width:900px;margin:auto;display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.label{background:#fff;border:2px solid #183254;border-radius:14px;text-align:center;padding:12px;page-break-inside:avoid;break-inside:avoid}
.brand{font-size:8px;letter-spacing:.07em;font-weight:bold;color:#147c80}.label img{display:block;width:100%;max-width:190px;margin:6px auto}
.label strong{display:block;font-size:19px;letter-spacing:.04em}.label p{font-size:11px;margin:8px 0 5px}.label small{display:block;font-size:8px;color:#64748b}
@media print{body{background:white;padding:0}.notice{display:none}.labels{gap:8px}.label{border-radius:8px}}
</style></head><body><p class="notice">Private project-owner file with QR labels for ${seats.length} seats. Print these and do not upload this HTML or the CSV to public GitHub.</p><section class="labels">${cards.join('')}</section></body></html>`;
await fs.mkdir(path.dirname(out), { recursive: true });
await fs.writeFile(out, html, { mode: 0o600 });
console.log(`Created ${seats.length} QR labels in: ${out}`);
console.log('Download this private HTML file from Codespaces and print it. Do not commit it.');
