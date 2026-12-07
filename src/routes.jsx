import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell.jsx';
import Home from './pages/Home.jsx';

const FindSeat = lazy(() => import('./pages/FindSeat.jsx'));
const SeatDetail = lazy(() => import('./pages/SeatDetail.jsx'));
const CheckIn = lazy(() => import('./pages/CheckIn.jsx'));
const ReportProblem = lazy(() => import('./pages/ReportProblem.jsx'));
const MyBooking = lazy(() => import('./pages/MyBooking.jsx'));
const MySession = lazy(() => import('./pages/MySession.jsx'));
const HowItWorks = lazy(() => import('./pages/HowItWorks.jsx'));
const Rules = lazy(() => import('./pages/Rules.jsx'));
const About = lazy(() => import('./pages/About.jsx'));
const Help = lazy(() => import('./pages/Help.jsx'));
const SignIn = lazy(() => import('./pages/SignIn.jsx'));
const DemoToolkit = lazy(() => import('./pages/DemoToolkit.jsx'));
const DemoLabels = lazy(() => import('./pages/DemoLabels.jsx'));
const HandoffRedeem = lazy(() => import('./pages/HandoffRedeem.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Home />} />
        <Route path="find" element={<FindSeat />} />
        <Route path="seat/:seatId" element={<SeatDetail />} />
        <Route path="check-in" element={<CheckIn />} />
        <Route path="c/:token" element={<CheckIn />} />
        <Route path="h/:token?" element={<HandoffRedeem />} />
        <Route path="report" element={<ReportProblem />} />
        <Route path="report/:seatId" element={<ReportProblem />} />
        <Route path="my-booking" element={<MyBooking />} />
        <Route path="my-session" element={<MySession />} />
        <Route path="how-it-works" element={<HowItWorks />} />
        <Route path="rules" element={<Rules />} />
        <Route path="about" element={<About />} />
        <Route path="help" element={<Help />} />
        <Route path="sign-in" element={<SignIn />} />
        <Route path="demo" element={<DemoToolkit />} />
        <Route path="demo/labels" element={<DemoLabels />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
