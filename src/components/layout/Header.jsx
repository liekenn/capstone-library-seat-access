import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useDemo } from '../../hooks/useDemo.jsx';
import { activeBookingForSession } from '../../domain/seatStatus.js';

const NAV = [
  { to: '/find', label: 'Find a Seat' },
  { to: '/check-in', label: 'Check In' },
  { to: '/my-booking', label: 'My Booking', badge: true },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/rules', label: 'Rules' },
];

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="Seat Access – Adam Kurniawan Library, home">
      <span className="brand-mark" aria-hidden="true"><span /><span /><span /><span /></span>
      <span className="brand-text">
        <b>Seat Access</b>
        <small>Adam Kurniawan Library</small>
      </span>
    </Link>
  );
}

export function Header() {
  const { student, studentKey, state, sessionId } = useDemo();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  // Close the mobile menu after navigation.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setOpen(false), [pathname]);
  const active = sessionId ? activeBookingForSession(state, sessionId) : null;

  const links = NAV.map((n) => (
    <NavLink key={n.to} to={n.to} className={({ isActive }) => (isActive ? 'active' : undefined)}>
      {n.label}
      {n.badge && active && <span className="nav-count" aria-label="1 active booking">1</span>}
    </NavLink>
  ));

  return (
    <header className="site-header">
      <div className="container">
        <Brand />
        <nav className="nav" aria-label="Main">{links}</nav>
        <div className="header-actions">
          <Link to="/sign-in" className="student-chip" aria-label={student ? `Signed in as ${student.label} (demo session). Switch session` : 'Choose a demo student session'}>
            <span className="avatar" aria-hidden="true">{studentKey ?? '?'}</span>
            <span className="label-wide">
              <small>Demo session</small>
              {student ? student.label : 'Choose student'}
            </span>
          </Link>
          <button type="button" className="btn btn-ghost btn-sm menu-toggle" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((o) => !o)}>
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            <span className="sr-only">Menu</span>
          </button>
          <a href="https://president.ac.id/" className="pu-brand" target="_blank" rel="noreferrer" aria-label="President University official website">
            <img src={`${import.meta.env.BASE_URL}images/library/president-university-mark.webp`} alt="President University emblem" />
            <span>President University</span>
          </a>
        </div>
      </div>
      <nav id="mobile-nav" className={`mobile-nav${open ? ' open' : ''}`} aria-label="Mobile">{links}</nav>
    </header>
  );
}
