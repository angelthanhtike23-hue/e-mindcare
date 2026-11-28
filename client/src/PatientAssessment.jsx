import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { apiError } from './api';
import Icon from './components/Icon';
import StatusBadge from './components/StatusBadge';
import { useToast } from './components/toast-context';
import doctorKnowledge from './doctor-knowledge.json';

const defaultOptions = [
  { value: 'not-at-all', label: 'Not at all', points: 0 },
  { value: 'several-days', label: 'Several days', points: 1 },
  { value: 'more-than-half', label: 'More than half the days', points: 2 },
  { value: 'nearly-every-day', label: 'Nearly every day', points: 3 }
];

const stageLabel = (condition) => {
  if (condition.category === 'anxiety') return 'Anxiety stage';
  if (condition.category === 'depression') return 'Depression stage';
  return 'Screening stage';
};

const resolveBand = (condition, score, maxScore) => {
  if (Array.isArray(condition.bands) && condition.bands.length > 0) {
    return (
      condition.bands.find((band) => score >= band.min && score <= band.max) ||
      condition.bands[condition.bands.length - 1]
    );
  }
  const ratio = maxScore ? score / maxScore : 0;
  const severity = ratio >= 0.65 ? 'high' : ratio >= 0.3 ? 'moderate' : 'low';
  return {
    severity,
    stage: severity === 'high' ? 'High symptoms' : severity === 'moderate' ? 'Moderate symptoms' : 'Low symptoms'
  };
};

export default function PatientAssessment({ onCompleted }) {
  const toast = useToast();
  const [conditionId, setConditionId] = useState(doctorKnowledge[0].id);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const condition = useMemo(
    () => doctorKnowledge.find((item) => item.id === conditionId) || doctorKnowledge[0],
    [conditionId]
  );

  const options = condition.options?.length ? condition.options : defaultOptions;
  const total = condition.questions.length;
  const maxScore = total * Math.max(...options.map((option) => option.points));
  const answered = Object.keys(answers).length;
  const progress = Math.round((answered / total) * 100);

  const changeCondition = (event) => {
    setConditionId(event.target.value);
    setAnswers({});
    setResult(null);
    setError('');
  };

  const choose = (index, value) => {
    setAnswers((current) => ({ ...current, [index]: value }));
  };

  const pointsFor = (value) => options.find((option) => option.value === value)?.points || 0;

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (Object.keys(answers).length < total) {
      setError('Please answer every question before submitting.');
      return;
    }

    const score = Object.values(answers).reduce((sum, value) => sum + pointsFor(value), 0);
    const band = resolveBand(condition, score, maxScore);
    const crisis = condition.category === 'depression' && pointsFor(answers[total - 1]) > 0;

    let recommendation = `${band.stage}: ${score} of ${maxScore} symptom points. ${condition.initial_guidance}`;
    if (band.severity === 'moderate') {
      recommendation += ' Consider booking a session with a licensed professional to talk things through.';
    }
    if (band.severity === 'high') {
      recommendation += ` We strongly recommend speaking with a licensed professional soon. Red flags to monitor: ${condition.red_flags.join(', ')}.`;
    }
    if (crisis) {
      recommendation +=
        ' You indicated thoughts of self-harm. Please contact your local emergency number or a crisis line right away — you deserve immediate support.';
    }

    setBusy(true);
    try {
      const { data } = await api.post('/assessments', {
        condition_key: condition.id,
        condition_label: condition.condition,
        score,
        severity: band.severity,
        answers,
        recommendation
      });
      setResult({
        ...data.assessment,
        score,
        severity: band.severity,
        stage: band.stage,
        max_score: maxScore,
        recommendation,
        crisis
      });
      toast('Assessment saved to your record.', 'success');
      onCompleted?.(data.assessment);
    } catch (err) {
      setError(apiError(err, 'Unable to save your assessment.'));
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="card assessment-result">
        <div className="result-head">
          <span className="result-icon"><Icon name="check" size={22} /></span>
          <div>
            <h3>Assessment complete</h3>
            <p>{condition.condition}</p>
          </div>
          <StatusBadge status={result.severity} />
        </div>

        <div className="result-stage">
          <div>
            <span className="eyebrow">{stageLabel(condition)}</span>
            <h2>{result.stage}</h2>
          </div>
          <div className="result-stage-score">
            <strong>{result.score}</strong>
            <span>of {result.max_score} points</span>
          </div>
        </div>

        <p className="result-advice">{result.recommendation}</p>

        {result.crisis ? (
          <div className="alert alert-error">
            <strong>Immediate support:</strong> If you are thinking about harming yourself, please contact your local
            emergency number or a crisis helpline now. You do not have to face this alone.
          </div>
        ) : null}

        {result.severity === 'high' ? (
          <div className="alert alert-warning">
            <strong>Red flags to monitor:</strong> {condition.red_flags.join(', ')}
          </div>
        ) : null}

        <div className="result-disclaimer">
          <Icon name="alert" size={16} />
          <p>{condition.disclaimer}</p>
        </div>
        <p className="result-reference">{condition.reference}</p>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => { setResult(null); setAnswers({}); }}>
            Retake assessment
          </button>
          <Link to="/professionals" className="btn btn-primary">Book a session</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="card assessment-form">
      <div className="card-head">
        <div>
          <h2>Guided self-assessment</h2>
          <p>Screening questions shaped by validated clinical frameworks (GAD-7 / PHQ-9).</p>
        </div>
      </div>

      <label className="field">
        <span>What would you like to check in about?</span>
        <select value={conditionId} onChange={changeCondition}>
          {doctorKnowledge.map((item) => (
            <option key={item.id} value={item.id}>{item.condition}</option>
          ))}
        </select>
      </label>

      <div className="reference-box">
        <strong>Clinical reference</strong>
        <p>{condition.reference}</p>
      </div>

      {condition.bands?.length ? (
        <div className="band-list" aria-label="Scoring stages">
          {condition.bands.map((band) => (
            <span key={band.stage} className={`band band-${band.severity}`}>
              {band.stage}
              <small>{band.min}–{band.max}</small>
            </span>
          ))}
        </div>
      ) : null}

      {condition.category === 'depression' ? (
        <div className="alert alert-warning">
          <Icon name="alert" size={17} />
          <span>
            If you are having thoughts of self-harm, please contact your local emergency number or a crisis line
            immediately. eMindCare is not an emergency service.
          </span>
        </div>
      ) : null}

      <form onSubmit={submit}>
        <div className="progress">
          <div className="progress-bar" style={{ width: `${progress}%` }} />
        </div>
        <span className="progress-label">{answered} of {total} questions answered</span>

        {error ? <div className="alert alert-error">{error}</div> : null}

        <ol className="question-list">
          {condition.questions.map((question, index) => (
            <li key={question} className="question">
              <p>{index + 1}. {question}</p>
              <div className="option-grid">
                {options.map((option) => (
                  <label key={option.value} className={answers[index] === option.value ? 'option active' : 'option'}>
                    <input
                      type="radio"
                      name={`question-${index}`}
                      value={option.value}
                      checked={answers[index] === option.value}
                      onChange={() => choose(index, option.value)}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ol>

        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving...' : 'Submit assessment'}
        </button>
      </form>
    </div>
  );
}
