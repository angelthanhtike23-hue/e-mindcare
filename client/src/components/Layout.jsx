import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth-context';
import { connectSocket, disconnectSocket, getSocket } from '../socket';
import Avatar from './Avatar';
import Icon from './Icon';

const navByRole = {
  patient: [
    { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
    { to: '/professionals', label: 'Find a professional', icon: 'users' },
    { to: '/appointments', label: 'Appointments', icon: 'calendar' },
    { to: '/assessments', label: 'Self-assessment', icon: 'heart' },
    { to: '/mindful', label: 'Mindful Zone', icon: 'sparkles' },
    { to: '/resources', label: 'Resource library', icon: 'book' },
    { to: '/messages', label: 'Messages', icon: 'chat' },
    { to: '/profile', label: 'My profile', icon: 'user' }
  ],
  professional: [
    { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
    { to: '/appointments', label: 'Appointments', icon: 'calendar' },
    { to: '/assessments', label: 'Client assessments', icon: 'heart' },
    { to: '/mindful', label: 'Mindful Zone', icon: 'sparkles' },
    { to: '/resources', label: 'Resource library', icon: 'book' },
    { to: '/messages', label: 'Messages', icon: 'chat' },
    { to: '/profile', label: 'My profile', icon: 'user' }
  ],
  admin: [
    { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
    { to: '/admin', label: 'Administration', icon: 'shield' },
    { to: '/appointments', label: 'All appointments', icon: 'calendar' },
    { to: '/assessments', label: 'Assessments', icon: 'heart' },
    { to: '/mindful', label: 'Mindful Zone', icon: 'sparkles' },
    { to: '/resources', label: 'Resource library', icon: 'book' },
    { to: '/messages', label: 'Messages', icon: 'chat' },
    { to: '/profile', label: 'My profile', icon: 'user' }
  ]
};

const roleLabels = {
  patient: 'Patient',
  professional: 'Professional',
  admin: 'Administrator'
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState(() => Boolean(getSocket()?.connected));
  const [incoming, setIncoming] = useState(null);

  const items = useMemo(() => navByRole[user?.role] || navByRole.patient, [user]);

  useEffect(() => {
    const socket = connectSocket();
    if (!socket) return undefined;
    const onConnect = () => setLive(true);
    const onDisconnect = () => setLive(false);
    const onIncoming = (payload) => {
      if (!payload?.appointmentId) return;
      if (location.pathname.startsWith(`/call/${payload.appointmentId}`)) return;
      setIncoming(payload);
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('call:incoming', onIncoming);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('call:incoming', onIncoming);
    };
  }, [user?.id, location.pathname]);

  useEffect(() => {
    if (!incoming) return undefined;
    const timer = setTimeout(() => setIncoming(null), 60000);
    return () => clearTimeout(timer);
  }, [incoming]);

  useEffect(() => () => disconnectSocket(), []);

  const activeLabel = useMemo(() => {
    const match = [...items]
      .sort((a, b) => b.to.length - a.to.length)
      .find((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)));
    return match?.label || 'eMindCare';
  }, [items, location.pathname]);

  const handleLogout = () => {
    disconnectSocket();
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      {incoming ? (
        <div className="incoming-call" role="alert">
          <div className="incoming-call-icon">
            <Icon name="phone" size={20} />
          </div>
          <div className="incoming-call-text">
            <strong>{incoming.fromName} is calling</strong>
            <span>Tap join to enter the secure session.</span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setIncoming(null);
              navigate(`/call/${incoming.appointmentId}?mode=video`);
            }}
          >
            Join
          </button>
          <button type="button" className="icon-btn" onClick={() => setIncoming(null)} aria-label="Dismiss">
            <Icon name="close" size={16} />
          </button>
        </div>
      ) : null}

      {open ? <button type="button" className="scrim" aria-label="Close menu" onClick={() => setOpen(false)} /> : null}

      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <span className="brand-mark">
            <Icon name="heart" size={20} />
          </span>
          <div>
            <strong>eMindCare</strong>
            <span>Care for your mind</span>
          </div>
          <button type="button" className="icon-btn sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu">
            <Icon name="close" size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="presence">
            <span className={`presence-dot ${live ? 'presence-online' : ''}`} />
            {live ? 'Connected' : 'Offline'}
          </div>
          <div className="sidebar-user">
            <Avatar name={user?.full_name} color={user?.avatar_color} size={40} />
            <div className="sidebar-user-meta">
              <strong>{user?.full_name}</strong>
              <span>{roleLabels[user?.role]}</span>
            </div>
            <button type="button" className="icon-btn" onClick={handleLogout} aria-label="Log out" title="Log out">
              <Icon name="logout" size={18} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <button type="button" className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="Open menu">
            <Icon name="menu" size={20} />
          </button>
          <div className="topbar-title">{activeLabel}</div>
          <div className="topbar-actions">
            <span className="topbar-role">{roleLabels[user?.role]}</span>
            <Avatar name={user?.full_name} color={user?.avatar_color} size={34} />
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
