import { Link } from 'react-router-dom';
import { useDemo } from '../../hooks/useDemo.jsx';
import { SyncStatus } from './SyncStatus.jsx';

export function ProtoBar() {
  const { mode, config, sync } = useDemo();
  return (
    <>
      <div className="proto-bar" role="note">
        <strong>Academic prototype</strong> · Capstone Group 3 · Simulated seat data and anonymous demo sessions only. Not an official
        President University or library booking service. <Link to="/about">Read the disclaimer</Link>{' '}
        <SyncStatus />
      </div>
      {mode !== 'online' && (
        <div className="local-mode-bar" role="note">
          <strong>Local demo mode:</strong> bookings are stored only in this browser and are NOT shared with other devices.
          {config?.misconfigured ? ` ${config.reason}` : ' Connect Supabase to enable cross-device booking (docs/SUPABASE-SETUP.md).'}
        </div>
      )}
      {mode === 'online' && sync.error && sync.connection !== 'online' && (
        <div className="local-mode-bar" role="status"><strong>Shared backend problem:</strong> {sync.error}</div>
      )}
    </>
  );
}
