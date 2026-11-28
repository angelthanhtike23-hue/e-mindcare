import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth-context';
import { apiError } from '../api';
import Icon from '../components/Icon';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState('patient');
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    specialty: '',
    license_number: ''
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        full_name: form.full_name,
        email: form.email,
        password: form.password,
        role
      };
      if (role === 'professional') {
        payload.specialty = form.specialty;
        payload.license_number = form.license_number;
      }
      await register(payload);
      navigate('/', { replace: true });
    } catch (err) {
      setError(apiError(err, 'Unable to create your account.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-layout">
      <section className="auth-brand">
        <Link to="/login" className="auth-brand-top">
          <span className="brand-mark brand-mark-light">
            <Icon name="heart" size={22} />
          </span>
          <span>eMindCare</span>
        </Link>
        <div className="auth-brand-copy">
          <h1>A calmer, more connected way to care for your mind.</h1>
          <p>
            Whether you are looking for support or offering it, eMindCare gives you the tools to
            connect securely and make progress at your own pace.
          </p>
          <ul className="auth-points">
            <li><Icon name="users" size={18} /> Book sessions with verified professionals</li>
            <li><Icon name="calendar" size={18} /> Manage appointments in one place</li>
            <li><Icon name="book" size={18} /> Explore a curated wellbeing library</li>
          </ul>
        </div>
        <p className="auth-brand-foot">Your information is handled with care and confidentiality.</p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-card-head">
            <span className="eyebrow">Get started</span>
            <h2>Create your account</h2>
            <p>Choose how you will be using eMindCare.</p>
          </div>

          <div className="role-toggle" role="group" aria-label="Account type">
            <button
              type="button"
              className={role === 'patient' ? 'role-option active' : 'role-option'}
              onClick={() => setRole('patient')}
            >
              <Icon name="user" size={18} />
              <span>
                <strong>Patient</strong>
                <small>Seek support</small>
              </span>
            </button>
            <button
              type="button"
              className={role === 'professional' ? 'role-option active' : 'role-option'}
              onClick={() => setRole('professional')}
            >
              <Icon name="shield" size={18} />
              <span>
                <strong>Professional</strong>
                <small>Provide care</small>
              </span>
            </button>
          </div>

          {error ? <div className="alert alert-error">{error}</div> : null}

          <form onSubmit={submit} className="form">
            <label className="field">
              <span>Full name</span>
              <input
                value={form.full_name}
                onChange={update('full_name')}
                placeholder="Your full name"
                autoComplete="name"
                required
              />
            </label>
            <label className="field">
              <span>Email address</span>
              <input
                type="email"
                value={form.email}
                onChange={update('email')}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={form.password}
                onChange={update('password')}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>

            {role === 'professional' ? (
              <div className="form-grid">
                <label className="field">
                  <span>Specialty</span>
                  <input
                    value={form.specialty}
                    onChange={update('specialty')}
                    placeholder="e.g. Clinical Psychologist"
                  />
                </label>
                <label className="field">
                  <span>License number</span>
                  <input
                    value={form.license_number}
                    onChange={update('license_number')}
                    placeholder="e.g. PSY-48291"
                  />
                </label>
              </div>
            ) : null}

            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Creating account...' : 'Create account'}
            </button>
          </form>

          {role === 'professional' ? (
            <div className="alert alert-info">
              Professional accounts are reviewed by an administrator before they appear in the directory.
            </div>
          ) : null}

          <p className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
