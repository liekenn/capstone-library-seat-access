import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <h4>Seat Access · Prototype</h4>
            <p>
              Student-facing controlled prototype of <em>Concept 1: QR-Based Seat Reservation</em> from the Capstone Design
              report <strong style={{ color: '#fff' }}>Library Seat Availability and User Access</strong> (Industrial Engineering, Group 3).
            </p>
          </div>
          <div>
            <h4>Students</h4>
            <ul>
              <li><Link to="/find">Find a Seat</Link></li>
              <li><Link to="/check-in">Check In at Seat</Link></li>
              <li><Link to="/my-booking">My Booking</Link></li>
              <li><Link to="/my-session">My Session</Link></li>
              <li><Link to="/report">Report a Problem</Link></li>
            </ul>
          </div>
          <div>
            <h4>Learn</h4>
            <ul>
              <li><Link to="/how-it-works">How It Works</Link></li>
              <li><Link to="/rules">Rules &amp; Parameters</Link></li>
              <li><Link to="/about">About &amp; Disclaimer</Link></li>
              <li><Link to="/help">Desk-assisted access</Link></li>
            </ul>
          </div>
          <div>
            <h4>Academic testing</h4>
            <ul>
              <li><Link to="/demo">Demo Toolkit</Link></li>
              <li><Link to="/demo/labels">Demo QR labels</Link></li>
            </ul>
          </div>
        </div>
        <div className="footer-legal">
          <span>Academic prototype only. Seat statuses are a simulated fixture, not live library occupancy. Demo student sessions are not university authentication.</span>
          <span>Not an official President University or Adam Kurniawan Library service. Rules shown are proposed design parameters, not approved library policy.</span>
          <span>Homepage photograph: Adam Kurniawan Library official website. Republication permission not confirmed – see About.</span>
        </div>
      </div>
    </footer>
  );
}
