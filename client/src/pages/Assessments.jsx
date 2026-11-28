import { useCallback, useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth-context';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import PatientAssessment from '../PatientAssessment';
import { formatDate } from '../utils';

export default function Assessments() {
  const { user } = useAuth();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/assessments/mine');
      setHistory(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isPatient = user.role === 'patient';

  return (
    <div className="page">
      <section className="page-head">
        <div>
          <span className="eyebrow">Wellbeing check-in</span>
          <h1>{isPatient ? 'Self-assessment' : 'Client assessments'}</h1>
          <p>
            {isPatient && 'A private way to reflect on how you have been feeling. Results are saved to your record.'}
            {user.role === 'professional' && 'Screening results shared by patients who have booked with you.'}
            {user.role === 'admin' && 'Screening activity across the platform.'}
          </p>
        </div>
      </section>

      {isPatient ? <PatientAssessment onCompleted={load} /> : null}

      {isPatient ? (
        <div className="alert alert-info">
          <Icon name="shield" size={17} />
          <span>These screening tools are educational and do not replace a professional diagnosis.</span>
        </div>
      ) : (
        <div className="alert alert-info">
          <Icon name="shield" size={17} />
          <span>Assessment results are only shared with professionals the patient has an appointment with.</span>
        </div>
      )}

      <section className="card">
        <div className="card-head">
          <div>
            <h2>{isPatient ? 'Your assessment history' : 'Recent assessments'}</h2>
            <p>{history.length} record{history.length === 1 ? '' : 's'}</p>
          </div>
        </div>

        {loading ? (
          <div className="stack">
            <div className="skeleton skeleton-row-item" />
            <div className="skeleton skeleton-row-item" />
          </div>
        ) : history.length === 0 ? (
          <EmptyState
            icon="heart"
            title="No assessments yet"
            message={isPatient ? 'Complete the check-in above to start tracking your wellbeing.' : 'Client assessments will appear here.'}
          />
        ) : (
          <ul className="stack">
            {history.map((item) => (
              <li key={item.id} className="assessment-history">
                <div className="assessment-history-head">
                  <div>
                    <strong>{item.condition_label}</strong>
                    <span>
                      {item.patient_name ? `${item.patient_name} · ` : ''}
                      {formatDate(item.created_at, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                  </div>
                  <div className="assessment-history-meta">
                    <span className="score-pill">{item.score} pts</span>
                    <StatusBadge status={item.severity} />
                  </div>
                </div>
                {item.recommendation ? <p className="assessment-recommendation">{item.recommendation}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
