import { Link } from 'react-router-dom';
import { useDemo } from '../hooks/useDemo.jsx';
const img = (f) => `${import.meta.env.BASE_URL}images/${f}`;
export default function About() {
  const { mode } = useDemo();
  return (
    <div className="container page">
      <header className="page-head">
        <h1>About Seat Access</h1>
        <p className="lead">Library Seat Availability and User Access · Capstone Design · Industrial Engineering · Group 3.</p>
      </header>
      <div className="split">
        <div className="prose">
          <h2>Project overview</h2>
          <p>Find a seat, reserve, check in, receive session reminders, check out and report seat problems.</p>
          <p>Academic prototype using simulated seat data and anonymous test sessions. It does not create real library reservations and is not an official university service.</p>
          <details>
            <summary><strong>System details and limitations</strong></summary>
            <ul>
              <li>Only the QR reservation concept is implemented; sensors and virtual queues are separate designs.</li>
              <li>{mode === 'online' ? 'Shared Supabase storage enforces booking rules through database operations; campus IT review and load testing remain pending.' : 'Local storage is limited to this browser and does not provide shared database conflict protection.'}</li>
              <li>Practice Mode allows 24-hour access, unrestricted start-time selection, early check-in, a shared QR and a relaxed freshness limit. Shared QR check-in is not physical location verification.</li>
              <li>Seat-specific QR labels can be photographed; a handoff code grants booking access to its first recipient and expires after five minutes.</li>
              <li>Staff console, assisted bookings, staff verification, renewal approval and belongings enforcement are not implemented. Reports remain pending.</li>
              <li>Booking parameters and study-seat guidelines require library approval. Automated tests are not field validation.</li>
              <li>Do not enter names, student numbers or other personal information in booking reasons or reports.</li>
            </ul>
          </details>
          <h2 id="photo">Homepage photograph</h2>
          <p>Source: Adam Kurniawan Library website. Republication permission has not been confirmed.</p>
          <img src={img('adam-kurniawan-library-1200.webp')} alt="Adam Kurniawan Library reference shelves" style={{ borderRadius: 16, marginTop: 12 }} loading="lazy" />
        </div>
        <aside className="sticky-col stack">
          <div className="card card-pad stack">
            <h3>Quick links</h3>
            <Link to="/how-it-works">How it works</Link>
            <Link to="/rules">Rules &amp; regulations</Link>
            <Link to="/demo">Demo Toolkit</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
