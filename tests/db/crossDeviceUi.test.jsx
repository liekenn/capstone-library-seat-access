/**
 * Cross-device journey through the REAL React pages and the REAL online adapter (onlineBackend.js),
 * with three simulated devices (laptop, phone, another student's phone), each with its own
 * anonymous session, all talking to the same database.
 *
 * EXECUTION LEVEL: jsdom + local PostgreSQL 16 with a Supabase auth stub. supabase-js itself, hosted
 * Supabase Auth/PostgREST/Realtime, real cameras and real phones are NOT exercised here – that is the
 * manual guide in docs/CROSS-DEVICE-TESTING.md. Skipped when TEST_DATABASE_URL is not set.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { DemoProvider } from '../../src/hooks/useDemo.jsx';
import { AppRoutes } from '../../src/routes.jsx';
import { createOnlineBackend } from '../../src/services/backend/onlineBackend.js';
import { freshDb, hasDb } from './pgHarness.js';
import { createSupabaseShim } from './supabaseShim.js';

const T = { timeout: 8000 };

function device(db, opts) {
  const sb = createSupabaseShim(db, opts);
  const backend = createOnlineBackend({ client: sb });
  backend.config = { mode: 'online' };
  backend.init();
  return { sb, backend };
}

function mount(dev, path) {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <DemoProvider backend={dev.backend}><AppRoutes /></DemoProvider>
    </MemoryRouter>,
  );
  return { ...view, q: within(view.container) };
}

describe.skipIf(!hasDb)('Cross-device journey through the UI (online adapter, local PostgreSQL)', () => {
  let db;
  const devices = [];
  beforeAll(async () => { db = await freshDb(); }, 30000);
  afterAll(async () => {
    cleanup();
    devices.forEach((d) => d.backend.dispose());
    await db?.close();
  });

  it('Scenario A: laptop reserves → phone redeems handoff → phone scans seat QR → laptop shows the session; D: another student phone is refused; I: spent handoff code is rejected; G: checkout syncs', async () => {
    const user = userEvent.setup();
    const handoffs = [];
    const laptop = device(db, { onRpc: (fn, _a, r) => { if (fn === 'create_handoff' && r?.ok) handoffs.push(r.token); } });
    const phone = device(db);
    const other = device(db);
    devices.push(laptop, phone, other);

    // Laptop: S2 → demo session → reserve.
    const L = mount(laptop, '/seat/ML-IND-017');
    await user.click(await L.q.findByRole('button', { name: /Continue as Demo Student A/ }, T));

    // The database test clock starts at 10:00 WIB.
    // Explicitly select that time so QR check-in is valid immediately.
    fireEvent.change(await L.q.findByLabelText(/Start time/i, {}, T), {
      target: { value: '10:00' },
    });

    fireEvent.change(await L.q.findByLabelText(/Reason for reservation/i, {}, T), { target: { value: 'Studying for an exam' } });
    await user.click(L.q.getByRole('checkbox', { name: /I agree to use the seat/i }));
    await user.click(await L.q.findByRole('button', { name: 'Reserve this seat' }, T));
    expect(await L.q.findByText('BK-0401', {}, T)).toBeInTheDocument();

    // Laptop: show the one-time handoff QR (purple, "Not a seat check-in").
    expect(L.q.getByText('Not a seat check-in')).toBeInTheDocument();
    await user.click(L.q.getByRole('button', { name: /Show handoff QR/ }));
    await waitFor(() => expect(handoffs).toHaveLength(1), T);
    expect(await L.q.findByText(/Expires in 4:5\d|Expires in 5:00/, {}, T)).toBeInTheDocument();

    // Phone: open the handoff link (what the camera does), confirm, and get the SAME booking, still HELD.
    const P = mount(phone, `/h/${handoffs[0]}`);
    await user.click(await P.q.findByRole('button', { name: /Open booking on this device/ }, T));
    expect(await P.q.findByText('Booking opened here', {}, T)).toBeInTheDocument();
    expect(P.q.getAllByText(/You still need to scan the seat QR/).length).toBeGreaterThan(0);
    expect((await db.booking('BK-0401')).state).toBe('HELD');
    P.unmount();

    // Phone: scan the seat label (seat QR link) and confirm check-in.
    const seatToken = await db.seatToken('ML-IND-017');
    const P2 = mount(phone, `/c/${seatToken}`);
    await user.click(await P2.q.findByRole('button', { name: /Confirm check-in at this seat/ }, T));
    expect(await P2.q.findByText('Check-in accepted', {}, T)).toBeInTheDocument();

    // Laptop: next sync shows the active session started from the phone.
    await laptop.backend.refresh();
    await waitFor(() => expect(L.q.getByRole('region', { name: 'Active session' })).toHaveTextContent(/In session at ML-IND-017/), T);
    P2.unmount();

    // Another student's phone: the same seat label is refused (wrong user); the handoff code is spent.
    const O = mount(other, `/c/${seatToken}`);
    await user.click(await O.q.findByRole('button', { name: /Continue as Demo Student B/ }, T));
    await user.click(await O.q.findByRole('button', { name: /Confirm check-in at this seat/ }, T));
    expect(await O.q.findByText('Check-in refused', {}, T)).toBeInTheDocument();
    expect(O.q.getByText(/Result code: WRONG_USER/)).toBeInTheDocument();
    const replay = await other.backend.actions.redeemHandoff(handoffs[0]);
    expect(replay.code).toBe('HANDOFF_CONSUMED');
    O.unmount();
    L.unmount();

    // G: checkout on the laptop; the phone sees CHECKED_OUT and the seat stays UNKNOWN.
    const L2 = mount(laptop, '/my-session');
    await user.click(await L2.q.findByRole('button', { name: 'Check out' }, T));
    const dialog = await screen.findByRole('dialog', {}, T);
    await user.click(within(dialog).getByRole('button', { name: 'Check out' }));
    await waitFor(async () => {
      await phone.backend.refresh();
      expect(phone.backend.getView().state.bookings.find((x) => x.id === 'BK-0401').state).toBe('CHECKED_OUT');
    }, T);
    const phoneState = phone.backend.getView().state;
    expect(phoneState.seats['ML-IND-017']).toMatchObject({ status: 'UNKNOWN', evidence: 'CHECKOUT_AWAITING_VERIFICATION' });
    L2.unmount();
  }, 60000);

  it('Scenario J: a fresh adapter for the same session (page refresh) restores the booking from the server', async () => {
    const dev = device(db);
    devices.push(dev);
    await dev.backend.signIn('C');
    const r = await dev.backend.actions.reserve({ seatId: 'ML-CUB-C3-B', startAt: null, reservationReason: 'Reading academic references', rulesAccepted: true });
    expect(r.code).toBe('HELD');
    // Simulate reload: a new adapter on the same auth session.
    const reloaded = createOnlineBackend({ client: dev.sb });
    reloaded.init();
    await waitFor(() => expect(reloaded.getView().state.bookings.some((b) => b.id === r.booking.id && b.state === 'HELD')).toBe(true), T);
    expect(reloaded.getView().student.label).toBe('Demo Student C');
    reloaded.dispose();
  }, 30000);
});
