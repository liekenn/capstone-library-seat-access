import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <h4>Seat Access</h4>
            <p>Adam Kurniawan Library · Capstone Group 3</p>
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
              <li><Link to="/rules">Rules</Link></li>
              <li><Link to="/about">About</Link></li>
              <li><Link to="/help">Desk help</Link></li>
            </ul>
          </div>
          <div>
            <h4>Academic testing</h4>
            <ul>
              <li><Link to="/demo">Demo Toolkit</Link></li>
            </ul>
          </div>
        </div>
        <div className="footer-legal"><span>Capstone Design · Industrial Engineering · Group 3</span></div>
      </div>
    </footer>
  );
}
