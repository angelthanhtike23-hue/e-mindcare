import { useState } from 'react';
import api, { apiError } from '../api';
import { useAuth } from '../auth-context';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { useToast } from '../components/toast-context';
import { formatDate, roleLabel } from '../utils';

const emptyPro = {
  specialty: '',
  license_number: '',
  bio: '',
  years_experience: 0,
  hourly_rate: '',
  languages: 'English',
  availability: '[]'
};

export default function Profile() {
  const { user, profile, refresh, setProfile } = useAuth();
  const toast = useToast();
  const [account, setAccount] = useState(() => ({
    full_name: user.full_name || '',
    phone: user.phone || ''
  }));
  const [pro, setPro] = useState(() =>
    profile
      ? {
          specialty: profile.specialty || '',
          license_number: profile.license_number || '',
          bio: profile.bio || '',
          years_experience: profile.years_experience || 0,
          hourly_rate: profile.hourly_rate ?? '',
          languages: profile.languages || 'English',
          availability: profile.availability || '[]'
        }
      : emptyPro
  );
  const [accountBusy, setAccountBusy] = useState(false);
  const [proBusy, setProBusy] = useState(false);
  const [error, setError] = useState('');

  const saveAccount = async (event) => {
    event.preventDefault();
    setAccountBusy(true);
    try {
      await api.put('/auth/me', account);
      await refresh();
      toast('Profile updated.', 'success');
    } catch (err) {
      toast(apiError(err, 'Unable to update your profile.'), 'error');
    } finally {
      setAccountBusy(false);
    }
  };

  const saveProfessional = async (event) => {
    event.preventDefault();
    setError('');
    if (pro.availability.trim()) {
      try {
        const parsed = JSON.parse(pro.availability);
        if (!Array.isArray(parsed)) throw new Error('not an array');
      } catch {
        setError('Availability must be a valid JSON array of days and time slots.');
        return;
      }
    }
    setProBusy(true);
    try {
      const { data } = await api.put('/professionals/me/profile', {
        ...pro,
        years_experience: Number(pro.years_experience) || 0,
        hourly_rate: pro.hourly_rate === '' ? null : Number(pro.hourly_rate)
      });
      setProfile(data.profile);
      toast('Professional profile updated.', 'success');
    } catch (err) {
      toast(apiError(err, 'Unable to update your professional profile.'), 'error');
    } finally {
      setProBusy(false);
    }
  };

  const updateAccount = (key) => (event) => setAccount((current) => ({ ...current, [key]: event.target.value }));
  const updatePro = (key) => (event) => setPro((current) => ({ ...current, [key]: event.target.value }));

  return (
    <div className="page">
      <section className="page-head">
        <div>
          <span className="eyebrow">Account</span>
          <h1>My profile</h1>
          <p>Keep your details accurate so your care team can reach you.</p>
        </div>
      </section>

      <section className="profile-banner card">
        <Avatar name={user.full_name} color={user.avatar_color} size={72} />
        <div className="profile-banner-main">
          <h2>{user.full_name}</h2>
          <p>{user.email}</p>
          <div className="profile-banner-meta">
            <span className="pill">{roleLabel(user.role)}</span>
            <StatusBadge status={user.status} />
            {profile ? <StatusBadge status={profile.verification_status} /> : null}
          </div>
        </div>
        <div className="profile-banner-side">
          <span className="muted">Member since</span>
          <strong>{formatDate(user.created_at, { month: 'long', year: 'numeric' })}</strong>
        </div>
      </section>

      <div className="split-grid">
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Personal details</h2>
              <p>Update how your name and contact number appear.</p>
            </div>
          </div>
          <form onSubmit={saveAccount} className="form">
            <label className="field">
              <span>Full name</span>
              <input value={account.full_name} onChange={updateAccount('full_name')} required />
            </label>
            <label className="field">
              <span>Phone number</span>
              <input value={account.phone} onChange={updateAccount('phone')} placeholder="Optional" />
            </label>
            <label className="field">
              <span>Email address</span>
              <input value={user.email} disabled />
            </label>
            <button type="submit" className="btn btn-primary" disabled={accountBusy}>
              {accountBusy ? 'Saving...' : 'Save changes'}
            </button>
          </form>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h2>Account security</h2>
              <p>Your session and privacy at a glance.</p>
            </div>
          </div>
          <ul className="info-list">
            <li><Icon name="shield" size={18} /><span>Your data is protected with authenticated, encrypted connections.</span></li>
            <li><Icon name="user" size={18} /><span>Only you and the professionals you engage with can see your care records.</span></li>
            <li><Icon name="chat" size={18} /><span>Messages remain private to the two participants in a conversation.</span></li>
          </ul>
          <div className="alert alert-warning">
            <Icon name="alert" size={17} />
            <span>eMindCare is not an emergency service. Contact local emergency services if you are in immediate danger.</span>
          </div>
        </section>
      </div>

      {user.role === 'professional' ? (
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Professional profile</h2>
              <p>This information is shown to patients browsing the care directory.</p>
            </div>
            {profile ? <StatusBadge status={profile.verification_status} /> : null}
          </div>

          {profile && profile.verification_status !== 'verified' ? (
            <div className="alert alert-warning">
              <Icon name="alert" size={17} />
              <span>Your profile is awaiting administrator verification. Patients cannot book until you are verified.</span>
            </div>
          ) : null}

          <form onSubmit={saveProfessional} className="form">
            {error ? <div className="alert alert-error">{error}</div> : null}
            <div className="form-grid">
              <label className="field">
                <span>Specialty</span>
                <input value={pro.specialty} onChange={updatePro('specialty')} required />
              </label>
              <label className="field">
                <span>License number</span>
                <input value={pro.license_number} onChange={updatePro('license_number')} />
              </label>
            </div>
            <label className="field">
              <span>About you</span>
              <textarea rows={4} value={pro.bio} onChange={updatePro('bio')} placeholder="Describe your approach and who you help." />
            </label>
            <div className="form-grid">
              <label className="field">
                <span>Years of experience</span>
                <input type="number" min={0} max={60} value={pro.years_experience} onChange={updatePro('years_experience')} />
              </label>
              <label className="field">
                <span>Session rate (USD)</span>
                <input type="number" min={0} step="1" value={pro.hourly_rate} onChange={updatePro('hourly_rate')} />
              </label>
              <label className="field">
                <span>Languages</span>
                <input value={pro.languages} onChange={updatePro('languages')} />
              </label>
            </div>
            <label className="field">
              <span>Weekly availability (JSON)</span>
              <textarea
                rows={7}
                value={pro.availability}
                onChange={updatePro('availability')}
                className="code-input"
                placeholder='[{"day":"Monday","slots":["09:00","10:00"]}]'
              />
              <small className="field-hint">Use day names and 24-hour time slots. This drives the booking picker for patients.</small>
            </label>
            <button type="submit" className="btn btn-primary" disabled={proBusy}>
              {proBusy ? 'Saving...' : 'Save professional profile'}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
