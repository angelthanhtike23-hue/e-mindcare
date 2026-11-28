import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth-context';
import { apiError } from '../api';
import Icon from '../components/Icon';

const demoAccounts = [
  { label: 'Patient', email: 'patient@emindcare.com', password: 'Patient123!' },
  { label: 'Professional', email: 'sarah.bennett@emindcare.com', password: 'Doctor123!' },
  { label: 'Administrator', email: 'admin@emindcare.com', password: 'Admin123!' }
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(apiError(err, 'Unable to sign in.'));
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    setError('');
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
          <h1>Support for your mind, whenever you need it.</h1>
          <p>
            Connect with verified mental health professionals, track your wellbeing and find trusted
            guidance in a private, secure space.
          </p>
          <ul className="auth-points">
            <li><Icon name="shield" size={18} /> Verified, credential-checked professionals</li>
            <li><Icon name="chat" size={18} /> Private messaging and live sessions</li>
            <li><Icon name="heart" size={18} /> Guided self-assessments based on GAD-7 and PHQ-9</li>
          </ul>
        </div>
        <p className="auth-brand-foot">eMindCare is a support platform, not an emergency service.</p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-card-head">
            <span className="eyebrow">Welcome back</span>
            <h2>Sign in to your account</h2>
            <p>Enter your details to continue to your dashboard.</p>
          </div>

          {error ? <div className="alert alert-error">{error}</div> : null}

          <form onSubmit={submit} className="form">
            <label className="field">
              <span>Email address</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Your password"
                autoComplete="current-password"
                required
              />
            </label>
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <div className="demo-block">
            <span className="demo-title">Try a demo account</span>
            <div className="demo-buttons">
              {demoAccounts.map((account) => (
                <button key={account.label} type="button" className="btn btn-ghost btn-sm" onClick={() => fillDemo(account)}>
                  {account.label}
                </button>
              ))}
            </div>
          </div>

          <p className="auth-switch">
            New to eMindCare? <Link to="/register">Create an account</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
