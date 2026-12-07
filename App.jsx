import { HashRouter } from 'react-router-dom';
import { DemoProvider } from './hooks/useDemo.jsx';
import { AppRoutes } from './routes.jsx';

/** HashRouter keeps deep links and refreshes working on GitHub Pages without server rewrites. */
export default function App() {
  return (
    <HashRouter>
      <DemoProvider>
        <AppRoutes />
      </DemoProvider>
    </HashRouter>
  );
}
