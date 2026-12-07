import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Empty } from '../components/ui/Empty.jsx';

export default function NotFound() {
  return (
    <div className="container page">
      <Empty icon={Compass} title="Page not found" action={<Link className="btn btn-primary" to="/">Go to the homepage</Link>}>
        The link may be outdated. Seat QR labels open the check-in screen automatically.
      </Empty>
    </div>
  );
}
