import { BrowserRouter, Link, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './AuthContext';
import { useAuth } from './auth-context';
import { ToastProvider } from './components/Toast';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Register from './pages/Register';
import Professionals from './pages/Professionals';
import Appointments from './pages/Appointments';
import Call from './pages/Call';
import Assessments from './pages/Assessments';
import Resources from './pages/Resources';
import MindfulZone from './pages/MindfulZone';
import Messages from './pages/Messages';
import Profile from './pages/Profile';
import Admin from './pages/Admin';
import './App.css';

function Loader() {
  return (
    <div className="app-loader">
      <span className="loader-heart" />
      <p>Loading eMindCare...</p>
    </div>
  );
}

function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  if (user) return <Navigate to="/" replace />;
  return children;
}

function RoleRoute({ roles, children }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function NotFound() {
  const { user } = useAuth();
  return (
    <div className="not-found">
      <span className="eyebrow">404</span>
      <h1>This page could not be found</h1>
      <p>The page you are looking for may have moved or no longer exists.</p>
      <Link to={user ? '/' : '/login'} className="btn btn-primary">
        {user ? 'Back to dashboard' : 'Go to sign in'}
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
            <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />

            <Route element={<RequireAuth />}>
              <Route path="call/:id" element={<Call />} />
              <Route element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route
                  path="professionals"
                  element={<RoleRoute roles={['patient']}><Professionals /></RoleRoute>}
                />
                <Route path="appointments" element={<Appointments />} />
                <Route path="assessments" element={<Assessments />} />
                <Route path="mindful" element={<MindfulZone />} />
                <Route path="resources" element={<Resources />} />
                <Route path="messages" element={<Messages />} />
                <Route path="messages/:userId" element={<Messages />} />
                <Route path="profile" element={<Profile />} />
                <Route path="admin" element={<RoleRoute roles={['admin']}><Admin /></RoleRoute>} />
              </Route>
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
