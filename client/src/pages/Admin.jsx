import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { apiError } from '../api';
import Avatar from '../components/Avatar';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { useToast } from '../components/toast-context';
import { formatDate, roleLabel } from '../utils';

const overviewCards = [
  { key: 'patients', label: 'Patients', icon: 'users', tone: 'blue' },
  { key: 'professionals', label: 'Professionals', icon: 'shield', tone: 'green' },
  { key: 'pending_verifications', label: 'Pending verification', icon: 'alert', tone: 'amber' },
  { key: 'appointments', label: 'Appointments', icon: 'calendar', tone: 'violet' },
  { key: 'resources', label: 'Resources', icon: 'book', tone: 'rose' },
  { key: 'messages', label: 'Messages', icon: 'chat', tone: 'teal' }
];

export default function Admin() {
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [professionals, setProfessionals] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userQuery, setUserQuery] = useState('');
  const [workingId, setWorkingId] = useState(null);

  const load = useCallback(async () => {
    try {
      const [statsRes, proRes, userRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/professionals'),
        api.get('/admin/users')
      ]);
      setStats(statsRes.data);
      setProfessionals(proRes.data);
      setUsers(userRes.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pending = professionals.filter((pro) => pro.verification_status === 'pending');

  const filteredUsers = useMemo(() => {
    const term = userQuery.trim().toLowerCase();
    if (!term) return users;
    return users.filter((item) =>
      [item.full_name, item.email, item.role].filter(Boolean).some((value) => String(value).toLowerCase().includes(term))
    );
  }, [users, userQuery]);

  const verify = async (pro, status) => {
    setWorkingId(pro.id);
    try {
      await api.put(`/admin/professionals/${pro.id}/verify`, { status });
      toast(`${pro.full_name} marked as ${status}.`, 'success');
      await load();
    } catch (err) {
      toast(apiError(err, 'Unable to update verification.'), 'error');
    } finally {
      setWorkingId(null);
    }
  };

  const toggleStatus = async (account) => {
    const next = account.status === 'active' ? 'suspended' : 'active';
    setWorkingId(account.id);
    try {
      await api.put(`/admin/users/${account.id}/status`, { status: next });
      toast(`${account.full_name} is now ${next}.`, 'success');
      await load();
    } catch (err) {
      toast(apiError(err, 'Unable to update this account.'), 'error');
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <div className="page">
      <section className="page-head">
        <div>
          <span className="eyebrow">Administration</span>
          <h1>Platform control</h1>
          <p>Verify clinicians, manage accounts and monitor activity across eMindCare.</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={load}>
          <Icon name="clock" size={16} /> Refresh
        </button>
      </section>

      <div className="filter-tabs" role="tablist">
        {[
          ['overview', 'Overview'],
          ['verifications', `Verifications${pending.length ? ` (${pending.length})` : ''}`],
          ['users', 'Users']
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? 'filter-tab active' : 'filter-tab'}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="stack">
          <div className="skeleton skeleton-hero" />
          <div className="skeleton skeleton-tall" />
        </div>
      ) : (
        <>
          {tab === 'overview' ? (
            <>
              <section className="stat-grid">
                {overviewCards.map((card) => (
                  <article key={card.key} className={`stat-card tone-${card.tone}`}>
                    <span className="stat-icon"><Icon name={card.icon} size={20} /></span>
                    <div>
                      <span className="stat-value">{stats?.[card.key] ?? 0}</span>
                      <span className="stat-label">{card.label}</span>
                    </div>
                  </article>
                ))}
              </section>

              <section className="card">
                <div className="card-head">
                  <div>
                    <h2>Awaiting verification</h2>
                    <p>Review credentials before these professionals appear in the directory.</p>
                  </div>
                  <button type="button" className="link-arrow" onClick={() => setTab('verifications')}>
                    Open queue <Icon name="arrowRight" size={16} />
                  </button>
                </div>

                {pending.length === 0 ? (
                  <EmptyState icon="check" title="All caught up" message="There are no professionals waiting for verification." />
                ) : (
                  <ul className="stack">
                    {pending.slice(0, 4).map((pro) => (
                      <li key={pro.id} className="verify-row">
                        <Avatar name={pro.full_name} color={pro.avatar_color} size={40} />
                        <div className="verify-main">
                          <strong>{pro.full_name}</strong>
                          <span>{pro.specialty} · License {pro.license_number || 'not provided'}</span>
                        </div>
                        <button type="button" className="btn btn-primary btn-sm" disabled={workingId === pro.id} onClick={() => verify(pro, 'verified')}>
                          Verify
                        </button>
                        <button type="button" className="btn btn-danger-ghost btn-sm" disabled={workingId === pro.id} onClick={() => verify(pro, 'rejected')}>
                          Reject
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          ) : null}

          {tab === 'verifications' ? (
            <section className="card">
              <div className="card-head">
                <div>
                  <h2>Professional verification</h2>
                  <p>{professionals.length} professional account{professionals.length === 1 ? '' : 's'} on the platform.</p>
                </div>
              </div>

              {professionals.length === 0 ? (
                <EmptyState icon="shield" title="No professionals yet" message="Registered professionals will appear here." />
              ) : (
                <ul className="stack">
                  {professionals.map((pro) => (
                    <li key={pro.id} className="verify-row">
                      <Avatar name={pro.full_name} color={pro.avatar_color} size={44} />
                      <div className="verify-main">
                        <div className="verify-title">
                          <strong>{pro.full_name}</strong>
                          <StatusBadge status={pro.verification_status} />
                        </div>
                        <span>{pro.specialty} · {pro.years_experience || 0} yrs · License {pro.license_number || 'not provided'}</span>
                        <span className="muted">{pro.email}{pro.verified_at ? ` · verified ${formatDate(pro.verified_at)}` : ''}</span>
                      </div>
                      <div className="verify-actions">
                        {pro.verification_status !== 'verified' ? (
                          <button type="button" className="btn btn-primary btn-sm" disabled={workingId === pro.id} onClick={() => verify(pro, 'verified')}>
                            Approve
                          </button>
                        ) : null}
                        {pro.verification_status !== 'rejected' ? (
                          <button type="button" className="btn btn-danger-ghost btn-sm" disabled={workingId === pro.id} onClick={() => verify(pro, 'rejected')}>
                            Reject
                          </button>
                        ) : null}
                        {pro.verification_status !== 'pending' ? (
                          <button type="button" className="btn btn-ghost btn-sm" disabled={workingId === pro.id} onClick={() => verify(pro, 'pending')}>
                            Reset
                          </button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {tab === 'users' ? (
            <section className="card">
              <div className="card-head">
                <div>
                  <h2>Accounts</h2>
                  <p>{users.length} registered user{users.length === 1 ? '' : 's'}.</p>
                </div>
                <div className="search-box compact">
                  <Icon name="search" size={17} />
                  <input
                    value={userQuery}
                    onChange={(event) => setUserQuery(event.target.value)}
                    placeholder="Search people"
                    aria-label="Search users"
                  />
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <EmptyState icon="users" title="No matching accounts" message="Try a different search term." />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Account</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Joined</th>
                        <th className="align-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((account) => (
                        <tr key={account.id}>
                          <td>
                            <div className="table-user">
                              <Avatar name={account.full_name} color={account.avatar_color} size={34} />
                              <div>
                                <strong>{account.full_name}</strong>
                                <span>{account.email}</span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="pill">{roleLabel(account.role)}</span>
                            {account.verification_status ? <StatusBadge status={account.verification_status} /> : null}
                          </td>
                          <td><StatusBadge status={account.status} /></td>
                          <td className="muted">{formatDate(account.created_at, { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                          <td className="align-right">
                            {account.role === 'admin' ? (
                              <span className="muted">Protected</span>
                            ) : (
                              <button
                                type="button"
                                className={account.status === 'active' ? 'btn btn-danger-ghost btn-sm' : 'btn btn-primary btn-sm'}
                                disabled={workingId === account.id}
                                onClick={() => toggleStatus(account)}
                              >
                                {account.status === 'active' ? 'Suspend' : 'Activate'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
