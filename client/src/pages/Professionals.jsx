import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { apiError } from '../api';
import Avatar from '../components/Avatar';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { useToast } from '../components/toast-context';
import { availabilitySlots, formatDate, getDayName, parseAvailability, todayISO } from '../utils';

export default function Professionals() {
  const navigate = useNavigate();
  const toast = useToast();
  const [professionals, setProfessionals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ date: '', time: '', notes: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/professionals')
      .then(({ data }) => {
        if (active) setProfessionals(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return professionals;
    return professionals.filter((pro) =>
      [pro.full_name, pro.specialty, pro.languages, pro.bio]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    );
  }, [professionals, query]);

  const openBooking = (pro) => {
    setSelected(pro);
    setForm({ date: '', time: '', notes: '' });
    setError('');
  };

  const closeBooking = () => {
    if (busy) return;
    setSelected(null);
    setError('');
  };

  const slots = useMemo(() => (selected ? availabilitySlots(selected, form.date) : []), [selected, form.date]);

  const submit = async (event) => {
    event.preventDefault();
    if (!selected) return;
    if (!form.date || !form.time) {
      setError('Please choose a date and time.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.post('/appointments', {
        professional_id: selected.id,
        appointment_date: form.date,
        appointment_time: form.time,
        notes: form.notes
      });
      toast('Appointment requested successfully.', 'success');
      setSelected(null);
      navigate('/appointments');
    } catch (err) {
      setError(apiError(err, 'Unable to request this appointment.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <section className="page-head">
        <div>
          <span className="eyebrow">Care directory</span>
          <h1>Find the right professional</h1>
          <p>Every professional listed here has had their credentials reviewed by our team.</p>
        </div>
        <div className="search-box">
          <Icon name="search" size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, specialty or language"
            aria-label="Search professionals"
          />
        </div>
      </section>

      {loading ? (
        <div className="card-grid">
          <div className="skeleton skeleton-tall" />
          <div className="skeleton skeleton-tall" />
          <div className="skeleton skeleton-tall" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="users"
          title="No professionals found"
          message={query ? 'Try a different search term.' : 'Verified professionals will appear here once approved.'}
        />
      ) : (
        <div className="card-grid">
          {filtered.map((pro) => {
            const days = parseAvailability(pro.availability).map((entry) => entry.day);
            return (
              <article key={pro.id} className="pro-card">
                <div className="pro-card-top">
                  <Avatar name={pro.full_name} color={pro.avatar_color} size={56} />
                  <div className="pro-identity">
                    <h3>{pro.full_name}</h3>
                    <span className="pro-specialty">{pro.specialty}</span>
                  </div>
                  <StatusBadge status="verified" />
                </div>

                <p className="pro-bio">{pro.bio}</p>

                <ul className="pro-meta">
                  <li><Icon name="shield" size={16} /> {pro.years_experience || 0} years experience</li>
                  <li><Icon name="book" size={16} /> {pro.languages || 'English'}</li>
                  <li><Icon name="calendar" size={16} /> {days.length ? days.join(', ') : 'Contact for availability'}</li>
                </ul>

                <div className="pro-foot">
                  <div className="pro-rate">
                    <strong>{pro.hourly_rate ? `$${Number(pro.hourly_rate).toFixed(0)}` : '—'}</strong>
                    <span>per session</span>
                  </div>
                  <div className="pro-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(`/messages/${pro.id}`)}>
                      <Icon name="chat" size={16} /> Message
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => openBooking(pro)}>
                      Book session
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal open={Boolean(selected)} title={selected ? `Book with ${selected.full_name}` : ''} onClose={closeBooking}>
        {selected ? (
          <form onSubmit={submit} className="form">
            <div className="booking-summary">
              <Avatar name={selected.full_name} color={selected.avatar_color} size={44} />
              <div>
                <strong>{selected.specialty}</strong>
                <span>{selected.languages || 'English'} · {selected.years_experience || 0} years experience</span>
              </div>
            </div>

            {error ? <div className="alert alert-error">{error}</div> : null}

            <label className="field">
              <span>Preferred date</span>
              <input
                type="date"
                min={todayISO()}
                value={form.date}
                onChange={(event) => setForm((current) => ({ ...current, date: event.target.value, time: '' }))}
                required
              />
            </label>

            {form.date ? (
              slots.length > 0 ? (
                <div className="field">
                  <span>Available slots on {getDayName(form.date)}</span>
                  <div className="slot-grid">
                    {slots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        className={form.time === slot ? 'slot active' : 'slot'}
                        onClick={() => setForm((current) => ({ ...current, time: slot }))}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <label className="field">
                  <span>Preferred time</span>
                  <input
                    type="time"
                    value={form.time}
                    onChange={(event) => setForm((current) => ({ ...current, time: event.target.value }))}
                    required
                  />
                </label>
              )
            ) : null}

            {form.date && form.time ? (
              <div className="alert alert-info">
                Requesting {formatDate(form.date)} at {form.time}. The professional will confirm your request.
              </div>
            ) : null}

            <label className="field">
              <span>What would you like support with? <small>(optional)</small></span>
              <textarea
                rows={4}
                value={form.notes}
                onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Share anything you would like the professional to know before the session."
              />
            </label>

            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={closeBooking} disabled={busy}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Sending request...' : 'Request appointment'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
