import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../auth-context';
import { connectSocket } from '../socket';
import Avatar from '../components/Avatar';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { formatDate, formatTime, roleLabel, timeAgo, todayISO } from '../utils';

export default function Dashboard() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [threads, setThreads] = useState([]);
  const [stats, setStats] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      if (user.role === 'admin') {
        const [statsRes, apptRes] = await Promise.all([
          api.get('/admin/stats'),
          api.get('/appointments')
        ]);
        setStats(statsRes.data);
        setAppointments(apptRes.data);
      } else {
        const requests = [
          api.get('/appointments'),
          api.get('/assessments/mine'),
          api.get('/messages/threads')
        ];
        if (user.role === 'professional') requests.push(api.get('/professionals/me/profile'));
        const [apptRes, assessmentRes, threadRes, profileRes] = await Promise.all(requests);
        setAppointments(apptRes.data);
        setAssessments(assessmentRes.data);
        setThreads(threadRes.data);
        if (profileRes) setProfile(profileRes.data);
      }
    } finally {
      setLoading(false);
    }
  }, [user.role]);

  useEffect(() => {
    load();
    const socket = connectSocket();
    if (!socket) return undefined;
    const refresh = () => load();
    socket.on('appointment:new', refresh);
    socket.on('appointment:updated', refresh);
    socket.on('message:new', refresh);
    return () => {
      socket.off('appointment:new', refresh);
      socket.off('appointment:updated', refresh);
      socket.off('message:new', refresh);
    };
  }, [load]);

  const today = todayISO();

  const upcoming = useMemo(
    () =>
      appointments
        .filter((appt) => ['pending', 'approved'].includes(appt.status) && appt.appointment_date >= today)
        .sort((a, b) => `${a.appointment_date}${a.appointment_time}`.localeCompare(`${b.appointment_date}${b.appointment_time}`)),
    [appointments, today]
  );

  const pending = appointments.filter((appt) => appt.status === 'pending');
  const unread = threads.reduce((sum, thread) => sum + thread.unread, 0);
  const clients = new Set(appointments.map((appt) => (user.role === 'professional' ? appt.patient_id : appt.professional_id)));
  const latestAssessment = assessments[0];

  const statCards = useMemo(() => {
    if (user.role === 'admin') {
      return [
        { label: 'Patients', value: stats?.patients ?? '—', icon: 'users', tone: 'blue' },
        { label: 'Professionals', value: stats?.professionals ?? '—', icon: 'shield', tone: 'green' },
        { label: 'Pending verifications', value: stats?.pending_verifications ?? '—', icon: 'alert', tone: 'amber' },
        { label: 'Appointments', value: stats?.appointments ?? '—', icon: 'calendar', tone: 'violet' }
      ];
    }
    if (user.role === 'professional') {
      return [
        { label: 'Pending requests', value: pending.length, icon: 'clock', tone: 'amber' },
        { label: 'Upcoming sessions', value: upcoming.length, icon: 'calendar', tone: 'blue' },
        { label: 'Clients', value: clients.size, icon: 'users', tone: 'green' },
        { label: 'Unread messages', value: unread, icon: 'chat', tone: 'violet' }
      ];
    }
    return [
      { label: 'Upcoming sessions', value: upcoming.length, icon: 'calendar', tone: 'blue' },
      { label: 'Assessments completed', value: assessments.length, icon: 'heart', tone: 'rose' },
      { label: 'Care team', value: clients.size, icon: 'users', tone: 'green' },
      { label: 'Unread messages', value: unread, icon: 'chat', tone: 'violet' }
    ];
  }, [user.role, stats, pending.length, upcoming.length, clients.size, unread, assessments.length]);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const firstName = user.full_name?.split(' ')[0] || 'there';

  const quickLinks = useMemo(() => {
    if (user.role === 'patient') {
      return [
        { to: '/professionals', label: 'Find a professional', description: 'Browse verified specialists and book a session.', icon: 'users' },
        { to: '/assessments', label: 'Self-assessment', description: 'Check in with a guided screening tool.', icon: 'heart' },
        { to: '/resources', label: 'Resource library', description: 'Read practical wellbeing guidance.', icon: 'book' },
        { to: '/messages', label: 'Messages', description: 'Continue a conversation with your care team.', icon: 'chat' }
      ];
    }
    if (user.role === 'professional') {
      return [
        { to: '/appointments', label: 'Review requests', description: 'Approve, reschedule or complete sessions.', icon: 'calendar' },
        { to: '/assessments', label: 'Client assessments', description: 'Review screening results from your clients.', icon: 'heart' },
        { to: '/resources', label: 'Publish a resource', description: 'Share guidance with the community.', icon: 'book' },
        { to: '/messages', label: 'Messages', description: 'Respond to your clients securely.', icon: 'chat' }
      ];
    }
    return [
      { to: '/admin', label: 'Verify professionals', description: 'Review credentials and approve clinicians.', icon: 'shield' },
      { to: '/admin', label: 'Manage users', description: 'Suspend or reactivate accounts.', icon: 'users' },
      { to: '/resources', label: 'Manage resources', description: 'Create and curate the wellbeing library.', icon: 'book' },
      { to: '/appointments', label: 'All appointments', description: 'See activity across the platform.', icon: 'calendar' }
    ];
  }, [user.role]);

  if (loading) {
    return (
      <div className="page">
        <div className="skeleton skeleton-hero" />
        <div className="skeleton-row">
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</span>
          <h1>{greeting}, {firstName}.</h1>
          <p>
            {user.role === 'patient' && 'This is your private space to check in, find support and keep track of your care.'}
            {user.role === 'professional' && 'Here is a snapshot of your practice, requests and client activity.'}
            {user.role === 'admin' && 'Monitor the platform, verify clinicians and keep the community safe.'}
          </p>
          <div className="hero-actions">
            {user.role === 'patient' ? (
              <>
                <Link to="/professionals" className="btn btn-primary">Book a session</Link>
                <Link to="/assessments" className="btn btn-ghost">Take an assessment</Link>
              </>
            ) : null}
            {user.role === 'professional' ? (
              <>
                <Link to="/appointments" className="btn btn-primary">Review requests</Link>
                <Link to="/messages" className="btn btn-ghost">Open messages</Link>
              </>
            ) : null}
            {user.role === 'admin' ? (
              <>
                <Link to="/admin" className="btn btn-primary">Open administration</Link>
                <Link to="/resources" className="btn btn-ghost">Manage resources</Link>
              </>
            ) : null}
          </div>
        </div>
        <div className="hero-note">
          <span className="hero-note-icon"><Icon name="shield" size={20} /></span>
          <div>
            <strong>Private by design</strong>
            <p>Your conversations and records are only visible to you and your care team.</p>
          </div>
        </div>
      </section>

      <section className="stat-grid">
        {statCards.map((card) => (
          <article key={card.label} className={`stat-card tone-${card.tone}`}>
            <span className="stat-icon"><Icon name={card.icon} size={20} /></span>
            <div>
              <span className="stat-value">{card.value}</span>
              <span className="stat-label">{card.label}</span>
            </div>
          </article>
        ))}
      </section>

      {user.role === 'professional' && profile && profile.verification_status !== 'verified' ? (
        <div className="alert alert-warning">
          Your professional profile is <strong>{profile.verification_status}</strong>. An administrator must verify
          your credentials before patients can book with you.
        </div>
      ) : null}

      <div className="dashboard-grid">
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Upcoming sessions</h2>
              <p>{user.role === 'professional' ? 'Confirmed and requested appointments with your clients.' : 'Your next scheduled conversations.'}</p>
            </div>
            <Link to="/appointments" className="link-arrow">View all <Icon name="arrowRight" size={16} /></Link>
          </div>

          {upcoming.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="No upcoming sessions"
              message={user.role === 'patient' ? 'Book a session with a verified professional to get started.' : 'New appointment requests will appear here.'}
              action={user.role === 'patient' ? <Link to="/professionals" className="btn btn-primary btn-sm">Find a professional</Link> : null}
            />
          ) : (
            <ul className="appointment-list">
              {upcoming.slice(0, 4).map((appt) => {
                const otherName = user.role === 'professional' ? appt.patient_name : appt.professional_name;
                const otherColor = user.role === 'professional' ? appt.patient_color : appt.professional_color;
                const otherId = user.role === 'professional' ? appt.patient_id : appt.professional_id;
                return (
                  <li key={appt.id} className="appointment-row">
                    <Avatar name={otherName} color={otherColor} size={42} />
                    <div className="appointment-main">
                      <strong>{otherName}</strong>
                      <span>
                        {formatDate(appt.appointment_date)} · {formatTime(appt.appointment_time)}
                      </span>
                    </div>
                    <StatusBadge status={appt.status} />
                    {appt.status === 'approved' && user.role !== 'admin' ? (
                      <Link to={`/call/${appt.id}?mode=video`} className="icon-btn" title="Join video session">
                        <Icon name="video" size={18} />
                      </Link>
                    ) : null}
                    <Link to={`/messages/${otherId}`} className="icon-btn" title="Message">
                      <Icon name="chat" size={18} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h2>{user.role === 'admin' ? 'Platform activity' : 'Wellbeing snapshot'}</h2>
              <p>{user.role === 'admin' ? 'Key figures across eMindCare.' : 'A quick look at your recent activity.'}</p>
            </div>
          </div>

          {user.role === 'admin' ? (
            <ul className="mini-stats">
              <li><span>Resources published</span><strong>{stats?.resources ?? '—'}</strong></li>
              <li><span>Messages exchanged</span><strong>{stats?.messages ?? '—'}</strong></li>
              <li><span>Professional accounts</span><strong>{stats?.professionals ?? '—'}</strong></li>
              <li><span>Registered patients</span><strong>{stats?.patients ?? '—'}</strong></li>
            </ul>
          ) : (
            <>
              <div className="snapshot">
                <div className="snapshot-item">
                  <span className="snapshot-label">Latest assessment</span>
                  {latestAssessment ? (
                    <div className="snapshot-value">
                      <strong>{latestAssessment.condition_label}</strong>
                      <span className="snapshot-meta">
                        <StatusBadge status={latestAssessment.severity} /> · {timeAgo(latestAssessment.created_at)}
                      </span>
                    </div>
                  ) : (
                    <span className="muted">No assessments yet</span>
                  )}
                </div>
                <div className="snapshot-item">
                  <span className="snapshot-label">Account</span>
                  <div className="snapshot-value">
                    <strong>{roleLabel(user.role)}</strong>
                    <span className="snapshot-meta">Member since {formatDate(user.created_at, { month: 'short', year: 'numeric' })}</span>
                  </div>
                </div>
                <div className="snapshot-item">
                  <span className="snapshot-label">Unread messages</span>
                  <div className="snapshot-value">
                    <strong>{unread}</strong>
                    <span className="snapshot-meta">{unread ? 'Waiting for your reply' : 'You are all caught up'}</span>
                  </div>
                </div>
              </div>
              <Link to={user.role === 'patient' ? '/assessments' : '/assessments'} className="btn btn-ghost btn-block">
                {user.role === 'patient' ? 'Start a new assessment' : 'Review client assessments'}
              </Link>
            </>
          )}
        </section>
      </div>

      <section className="quick-grid">
        {quickLinks.map((link) => (
          <Link key={`${link.to}-${link.label}`} to={link.to} className="quick-card">
            <span className="quick-icon"><Icon name={link.icon} size={20} /></span>
            <strong>{link.label}</strong>
            <p>{link.description}</p>
            <span className="quick-arrow"><Icon name="arrowRight" size={16} /></span>
          </Link>
        ))}
      </section>

      <div className="crisis-note">
        <Icon name="alert" size={18} />
        <p>
          If you or someone you know is in immediate danger, contact your local emergency number. eMindCare is
          not an emergency service.
        </p>
      </div>
    </div>
  );
}
