# Physical seat QR labels & camera check-in (Capstone Group 3)

## Two different codes

**Seat QR:** unique stable label for each of the 84 Phase 1 positions, generated from the existing database `private.seat_tokens`. The physical seat label is printed once and used whenever a student arrives at that seat. A student who scans it in the phone's normal Camera app is sent to `/#/c/<opaque-seat-token>`, where the application verifies session, booking, selected seat and allowed time window. The code is not generated anew on every booking.

**Booking handoff QR:** a temporary code allowing a student to open their own booking on another device. This does not count as a check-in. It may remain as an optional convenience, separate from physical seat check-in.

## To print QR labels for the current controlled demo

1. With your project owner account, open **Supabase SQL Editor** and run **only this SELECT query**:

   ```sql
   SELECT seat_id, token
   FROM private.seat_tokens
   WHERE seat_id = 'ML-IND-014';
   ```

   Change the ID to the seat you want to demonstrate. For all pilot seats, omit the WHERE clause and add `ORDER BY seat_id`.
2. Select **Export → CSV**. Keep it private; these tokens are the contents of the physical seat labels. Do not upload this CSV to a public GitHub repository.
3. In GitHub Codespaces, save that CSV under `private-labels/seats.csv` (the folder is Git-ignored by the patch). Run:

   ```bash
   npm ci
   node scripts/print-seat-labels.mjs private-labels/seats.csv
   ```
4. In Codespaces Explorer, right-click `private-labels/seat-qr-labels.html` and download it to your laptop. Open it in Chrome and print the label(s). The QR code is generated locally with the existing `qrcode` dependency, not sent to a third-party QR generator.
5. During the demo, show the printed label or the label HTML on a different screen, then use the **phone's built-in Camera** to scan it. The website's Camera tab is also supported.

**Academic demo mode:** The website QR-label listing was removed. Use the standalone `capstone-shared-demo-seat-qr.png` image from the patch archive instead. This one QR is reusable for any existing authorized Phase 1 HELD booking; unlike real seat-specific QR labels, it does not verify physical chair location. The separate private CSV print generator remains available for demonstrating the report-faithful per-seat mechanism.

## Camera troubleshooting

- The QR scanner now renders the video element while camera start is pending, with `autoplay`, `muted`, `playsInline` and a visible preview.
- Close other camera apps and browser tabs using the camera.
- Use **Switch camera** or **Restart preview** if a preview is black.
- Use HTTPS (GitHub Pages is HTTPS), give browser camera permission, and use Chrome or Safari on the phone.
- Reliable fallback: open the seat QR with the phone's normal Camera app. The route `/#/c/<token>` is already implemented in the prototype; it prompts to confirm check-in within the valid window.

Never deploy a publicly accessible API or page that reveals all seat tokens outside a supervised demo. These printed codes are for physical pilot fixtures; actual placement requires library permission.
