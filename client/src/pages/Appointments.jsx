import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { apiError } from '../api';
import { useAuth } from '../auth-context';
import { connectSocket } from '../socket';
import Avatar from '../components/Avatar';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { useToast } from '../components/toast-context';
import { formatDate, formatTime } from '../utils';

const filters = ['All', 'Pending', 'Approved', 'Completed', 'Cancelled', 'Rejected'];

export default function Appointments() {
  const { user } = useAuth();
  const toast = useToast();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('All');
  const [completeTarget, setCompleteTarget] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/appointments');
      setAppointments(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const socket = connectSocket();
    if (!socket) return undefined;
    const refresh = () => load();
    socket.on('appointment:new', refresh);
    socket.on('appointment:updated', refresh);
    return () => {
      socket.off('appointment:new', refresh);
      socket.off('appointment:updated', refresh);
    };
  }, [load]);

  const counts = useMemo(() => {
    const map = { All: appointments.length };
    appointments.forEach((appt) => {
      const key = appt.status.charAt(0).toUpperCase() + appt.status.slice(1);
      map[key] = (map[key] || 0) + 1;
    });
    return map;
  }, [appointments]);

  const visible = useMemo(
    () => (filter === 'All' ? appointments : appointments.filter((appt) => appt.status === filter.toLowerCase())),
    [appointments, filter]
  );

  const updateStatus = async (appt, status, professionalNote = '') => {
    setBusy(true);
    setError('');
    try {
      await api.put(`/appointments/${appt.id}/status`, { status, professional_note: professionalNote || undefined });
      toast(`Appointment ${status}.`, 'success');
      setCompleteTarget(null);
      setNote('');
      await load();
    } catch (err) {
      const message = apiError(err, 'Unable to update this appointment.');
      setError(message);
      toast(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const openComplete = (appt) => {
    setCompleteTarget(appt);
    setNote('');
    setError('');
  };

  const otherParty = (appt) =>
    user.role === 'professional'
      ? { name: appt.patient_name, color: appt.patient_color, id: appt.patient_id, role: 'Patient' }
      : { name: appt.professional_name, color: appt.professional_color, id: appt.professional_id, role: appt.professional_specialty || 'Professional' };

  return (
    <div className="page">
      <section className="page-head">
        <div>
          <span className="eyebrow">Sessions</span>
          <h1>{user.role === 'admin' ? 'All appointments' : 'Your appointments'}</h1>
          <p>
            {user.role === 'patient' && 'Track requests, confirmations and completed sessions.'}
            {user.role === 'professional' && 'Manage requests and keep your schedule up to date.'}
            {user.role === 'admin' && 'A platform-wide view of booked sessions.'}
          </p>
        </div>
        {user.role === 'patient' ? (
          <Link to="/professionals" className="btn btn-primary">
            <Icon name="plus" size={17} /> New appointment
          </Link>
        ) : null}
      </section>

      <div className="filter-tabs" role="tablist">
        {filters.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={filter === item}
            className={filter === item ? 'filter-tab active' : 'filter-tab'}
            onClick={() => setFilter(item)}
          >
            {item}
            <span className="filter-count">{counts[item] || 0}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="stack">
          <div className="skeleton skeleton-tall" />
          <div className="skeleton skeleton-tall" />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="Nothing here yet"
          message={
            user.role === 'patient'
              ? 'When you request a session it will show up in this list.'
              : 'Appointment activity will appear here.'
          }
          action={user.role === 'patient' ? <Link to="/professionals" className="btn btn-primary btn-sm">Find a professional</Link> : null}
        />
      ) : (
        <ul className="stack">
          {visible.map((appt) => {
            const other = otherParty(appt);
            const date = new Date(`${appt.appointment_date}T00:00:00`);
            const canCancel = user.role === 'patient' && ['pending', 'approved'].includes(appt.status);
            const canReview = user.role === 'professional' && appt.status === 'pending';
            const canComplete = user.role === 'professional' && appt.status === 'approved';
            const canCall = user.role !== 'admin' && appt.status === 'approved';
            return (
              <li key={appt.id} className="card appt-card">
                <div className="date-block">
                  <span className="date-month">{date.toLocaleDateString(undefined, { month: 'short' })}</span>
                  <span className="date-day">{date.getDate()}</span>
                  <span className="date-weekday">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                </div>

                <div className="appt-main">
                  <div className="appt-head">
                    <Avatar name={other.name} color={other.color} size={42} />
                    <div>
                      <strong>{other.name}</strong>
                      <span>{other.role}</span>
                    </div>
                    <StatusBadge status={appt.status} />
                  </div>

                  <div className="appt-meta">
                    <span><Icon name="clock" size={15} /> {formatTime(appt.appointment_time)}</span>
                    <span><Icon name="calendar" size={15} /> {formatDate(appt.appointment_date)}</span>
                    <span><Icon name="video" size={15} /> {appt.duration_minutes || 50} minutes</span>
                  </div>

                  {appt.notes ? (
                    <p className="appt-note"><strong>Patient note:</strong> {appt.notes}</p>
                  ) : null}
                  {appt.professional_note ? (
                    <p className="appt-note appt-note-pro"><strong>Professional note:</strong> {appt.professional_note}</p>
                  ) : null}

                  <div className="appt-actions">
                    {canCall ? (
                      <>
                        <Link to={`/call/${appt.id}?mode=video`} className="btn btn-primary btn-sm">
                          <Icon name="video" size={16} /> Video call
                        </Link>
                        <Link to={`/call/${appt.id}?mode=audio`} className="btn btn-ghost btn-sm">
                          <Icon name="phone" size={16} /> Phone call
                        </Link>
                      </>
                    ) : null}
                    <Link to={`/messages/${other.id}`} className="btn btn-ghost btn-sm">
                      <Icon name="chat" size={16} /> Message
                    </Link>
                    {canCancel ? (
                      <button type="button" className="btn btn-danger-ghost btn-sm" disabled={busy} onClick={() => updateStatus(appt, 'cancelled')}>
                        Cancel
                      </button>
                    ) : null}
                    {canReview ? (
                      <>
                        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => updateStatus(appt, 'approved')}>
                          <Icon name="check" size={16} /> Approve
                        </button>
                        <button type="button" className="btn btn-danger-ghost btn-sm" disabled={busy} onClick={() => updateStatus(appt, 'rejected')}>
                          <Icon name="x" size={16} /> Reject
                        </button>
                      </>
                    ) : null}
                    {canComplete ? (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => openComplete(appt)}>
                        Mark completed
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={Boolean(completeTarget)}
        title="Complete appointment"
        onClose={() => (busy ? null : setCompleteTarget(null))}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setCompleteTarget(null)} disabled={busy}>Cancel</button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => completeTarget && updateStatus(completeTarget, 'completed', note)}
            >
              {busy ? 'Saving...' : 'Complete session'}
            </button>
          </>
        }
      >
        {error ? <div className="alert alert-error">{error}</div> : null}
        <p className="muted">
          Add an optional session note. A brief summary helps the patient keep track of their care.
        </p>
        <label className="field">
          <span>Session note</span>
          <textarea rows={5} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Summary, next steps or follow-up guidance..." />
        </label>
      </Modal>
    </div>
  );
}
