import { describe, expect, it, beforeAll } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { DemoProvider } from '../../src/hooks/useDemo.jsx';
import { AppRoutes } from '../../src/routes.jsx';
import { SCENARIO_T0 } from '../../src/domain/scenarios.js';

const T = { timeout: 4000 };

beforeAll(() => {
  // Put the demo clock on a weekday inside opening hours (Monday 12:30 WIB).
  localStorage.clear();
  localStorage.setItem('akl-seat-demo:clock-offset:v1', String(SCENARIO_T0 - Date.now()));
});

const renderAt = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <DemoProvider><AppRoutes /></DemoProvider>
  </MemoryRouter>,
);

// T15 (R2, R4): find (S1) → detail (S2) → reserve → check in (S3) → report a problem (S4).
describe('T15 student interface journey', () => {
  it('completes S1 → S2 → reserve → S3 → S4 in order with timestamps and reasons', async () => {
    const user = userEvent.setup();
    renderAt('/find');

    // S1: counts by physical state with a timestamp; schematic label.
    expect(await screen.findByRole('heading', { name: 'Find a seat', level: 1 }, T)).toBeInTheDocument();
    expect(screen.getAllByText(/Oldest status 12:30 WIB/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Schematic – not a surveyed floor plan/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Computer Area' }));
    await user.click(await screen.findByRole('link', { name: 'ML-PC-03, Available' }, T));

    // S2: seat detail requires a demo session, then reserve.
    expect(await screen.findByText('ML-PC-03', { selector: '.seat-id' }, T)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue as Demo Student A/ }));
    // Immediate check-in scenario: select the current test minute.
    fireEvent.change(screen.getByLabelText(/Start time/i), {
      target: { value: '12:30' },
    });
    // Immediate check-in scenario: select the current test minute.
    fireEvent.change(screen.getByLabelText(/Start time/i), {
      target: { value: '12:30' },
    });
    const reserveButton = await screen.findByRole('button', { name: 'Reserve this seat' }, T);
    expect(reserveButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Reason for reservation/i), { target: { value: 'Completing an assignment' } });
    expect(reserveButton).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /I agree to use the seat/i }));
    expect(reserveButton).toBeEnabled();
    await user.click(reserveButton);
    expect(await screen.findByText('Completing an assignment', {}, T)).toBeInTheDocument();
    expect(await screen.findByText('BK-0401', {}, T)).toBeInTheDocument();
    expect(screen.getByText(/12:45 WIB \(15-minute arrival grace\)/)).toBeInTheDocument();

    // S3: wrong seat is rejected, right seat is accepted.
    await user.click(screen.getByRole('link', { name: /Check in at seat/ }));
    await user.click(await screen.findByRole('tab', { name: /Demo scan/ }, T));
    await user.click(screen.getByRole('button', { name: 'ML-PC' }));
    await user.click(screen.getByRole('button', { name: 'Scan label at ML-PC-04' }));
    const refused = await screen.findByRole('alert', {}, T);
    expect(within(refused).getByText(/Wrong seat/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Scan label at ML-PC-03' }));
    expect(await screen.findByText('Check-in accepted', {}, T)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Active session' })).toHaveTextContent(/In session at ML-PC-03/);
  });

  it('shows the reason when a reservation is blocked (out-of-service seat)', async () => {
    // Student A already holds a session from the previous test; use Student B.
    sessionStorage.setItem('akl-seat-demo:current-student:v1', 'B');
    renderAt('/seat/ML-IND-039');
    expect(await screen.findByText(/Reservation not possible/, {}, T)).toBeInTheDocument();
    expect(screen.getByText(/status is OUT_OF_SERVICE/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reserve this seat' })).toBeDisabled();
  });

  it('S4 report sets Pending Staff Verification and never claims resolution', async () => {
    const user = userEvent.setup();
    renderAt('/report/ML-IND-017');
    await user.click(await screen.findByRole('radio', { name: /occupied by someone else/ }, T));
    await user.click(screen.getByRole('button', { name: /Send report/ }));
    expect(await screen.findByRole('heading', { name: /INC-0001 · Pending Staff Verification/ }, T)).toBeInTheDocument();
    expect(screen.getByText(/This prototype has no staff console/)).toBeInTheDocument();
    expect(screen.queryByText(/resolved by staff/i)).not.toBeInTheDocument();
  });

  it('homepage shows the library photo and the prototype disclaimer', async () => {
    renderAt('/');
    expect(screen.getByRole('img', { name: /Adam Kurniawan Library/ })).toBeInTheDocument();
    expect(screen.getAllByText(/Not an official President University/).length).toBeGreaterThan(0);
    expect(screen.getByText(/permission pending/)).toBeInTheDocument();
  });
});
