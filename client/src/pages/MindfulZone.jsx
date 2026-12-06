import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { SOUND_PRESETS, audioEngine } from '../audio-engine';

const BREATH_PATTERNS = [
  {
    key: 'box',
    label: 'Box breathing',
    hint: '4 in · 4 hold · 4 out · 4 hold',
    phases: [
      { label: 'Breathe in', seconds: 4, scale: 1, tone: 392 },
      { label: 'Hold', seconds: 4, scale: 1, tone: null },
      { label: 'Breathe out', seconds: 4, scale: 0.55, tone: 294 },
      { label: 'Hold', seconds: 4, scale: 0.55, tone: null }
    ]
  },
  {
    key: '478',
    label: '4-7-8 relaxing breath',
    hint: '4 in · 7 hold · 8 out',
    phases: [
      { label: 'Breathe in', seconds: 4, scale: 1, tone: 392 },
      { label: 'Hold', seconds: 7, scale: 1, tone: null },
      { label: 'Breathe out', seconds: 8, scale: 0.55, tone: 294 }
    ]
  },
  {
    key: 'calm',
    label: 'Calm breath',
    hint: '4 in · 6 out',
    phases: [
      { label: 'Breathe in', seconds: 4, scale: 1, tone: 392 },
      { label: 'Breathe out', seconds: 6, scale: 0.55, tone: 294 }
    ]
  }
];

const CHIME_NOTES = [261.63, 293.66, 329.63, 392, 440];
const TIMER_OPTIONS = [0, 5, 10, 15, 30];

function formatClock(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function BreatheTab() {
  const [patternKey, setPatternKey] = useState('box');
  const [running, setRunning] = useState(false);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [left, setLeft] = useState(0);
  const [cycles, setCycles] = useState(0);

  const pattern = BREATH_PATTERNS.find((item) => item.key === patternKey) || BREATH_PATTERNS[0];
  const activePhase = pattern.phases[phaseIndex] || pattern.phases[0];

  useEffect(() => {
    if (!running) return undefined;
    audioEngine.ensure();
    let index = 0;
    let remaining = pattern.phases[0].seconds;
    if (pattern.phases[0].tone) audioEngine.playChime(pattern.phases[0].tone);

    const timer = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        index = (index + 1) % pattern.phases.length;
        remaining = pattern.phases[index].seconds;
        if (index === 0) setCycles((count) => count + 1);
        setPhaseIndex(index);
        if (pattern.phases[index].tone) audioEngine.playChime(pattern.phases[index].tone);
      }
      setLeft(remaining);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [running, pattern]);

  const start = () => {
    audioEngine.unlock();
    setCycles(0);
    setPhaseIndex(0);
    setLeft(pattern.phases[0].seconds);
    setRunning(true);
  };

  const scale = running ? activePhase.scale : 0.7;
  const transition = running ? activePhase.seconds : 0.6;

  return (
    <div className="mindful-panel">
      <div className="breathe-stage">
        <div
          className="breathe-orb"
          style={{ transform: `scale(${scale})`, transitionDuration: `${transition}s` }}
        >
          <div className="breathe-orb-inner">
            <span className="breathe-orb-label">{running ? activePhase.label : 'Ready'}</span>
            <span className="breathe-orb-count">{running ? left : '·'}</span>
            <span className="breathe-orb-hint">{running ? `${pattern.label}` : 'Press start'}</span>
          </div>
        </div>
      </div>

      <div className="breathe-controls">
        <div>
          <h3 className="mindful-section-title">Guided breathing</h3>
          <p className="mindful-hint">Follow the expanding circle. A soft tone marks each change of phase.</p>
        </div>

        <div className="pattern-list">
          {BREATH_PATTERNS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={patternKey === item.key ? 'pattern-option active' : 'pattern-option'}
              onClick={() => {
                setRunning(false);
                setPatternKey(item.key);
              }}
            >
              <span>
                <strong>{item.label}</strong>
                <span>{item.hint}</span>
              </span>
              {patternKey === item.key ? <Icon name="check" size={18} /> : null}
            </button>
          ))}
        </div>

        <div className="breathe-actions">
          <button type="button" className="btn btn-primary" onClick={running ? () => setRunning(false) : start}>
            <Icon name={running ? 'pause' : 'play'} size={16} />
            {running ? 'Pause' : 'Start breathing'}
          </button>
          <span className="cycle-pill">Cycles completed: {cycles}</span>
        </div>
      </div>
    </div>
  );
}

function SoundsTab() {
  const [active, setActive] = useState(null);
  const [volume, setVolume] = useState(0.7);
  const [timerMinutes, setTimerMinutes] = useState(0);
  const [remaining, setRemaining] = useState(null);

  useEffect(() => {
    audioEngine.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    if (!active || !timerMinutes) return undefined;
    const timer = window.setInterval(() => {
      setRemaining((value) => {
        if (value === null) return null;
        if (value <= 1) {
          audioEngine.stop();
          setActive(null);
          return null;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active, timerMinutes]);

  useEffect(() => () => audioEngine.stop(), []);

  const toggle = (key) => {
    audioEngine.unlock();
    if (active === key) {
      audioEngine.stop();
      setActive(null);
      setRemaining(null);
      return;
    }
    audioEngine.play(key);
    setActive(key);
    setRemaining(timerMinutes ? timerMinutes * 60 : null);
  };

  const selectTimer = (minutes) => {
    setTimerMinutes(minutes);
    if (active) setRemaining(minutes ? minutes * 60 : null);
  };

  const activePreset = SOUND_PRESETS.find((item) => item.key === active);

  return (
    <div className="mindful-panel">
      <div>
        <h3 className="mindful-section-title">Sound therapy</h3>
        <p className="mindful-hint">Pick a soundscape. Audio is generated live in your browser, so there is nothing to download.</p>
        <p className="mindful-hint">On a phone, turn the volume up and switch off Silent mode if you can&apos;t hear anything.</p>
        <div className="sound-grid">
          {SOUND_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              className={active === preset.key ? 'sound-card sound-card-active' : 'sound-card'}
              onClick={() => toggle(preset.key)}
            >
              <span className="sound-card-icon"><Icon name={preset.icon} size={20} /></span>
              <strong>{preset.label}</strong>
              <span>{preset.hint}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="sound-now">
        <div className="now-playing">
          <span className="eq">
            <span /><span /><span /><span />
          </span>
          <div>
            <strong>{activePreset ? activePreset.label : 'Nothing playing'}</strong>
            <p className="mindful-hint">
              {activePreset
                ? remaining !== null ? `Stops in ${formatClock(remaining)}` : 'Playing softly'
                : 'Choose a soundscape to begin'}
            </p>
          </div>
        </div>

        <div className="volume-row">
          <span className="mindful-hint">Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            aria-label="Volume"
          />
        </div>

        <div>
          <span className="mindful-hint">Sleep timer</span>
          <div className="timer-row">
            {TIMER_OPTIONS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                className={timerMinutes === minutes ? 'timer-chip active' : 'timer-chip'}
                onClick={() => selectTimer(minutes)}
              >
                {minutes === 0 ? 'Off' : `${minutes} min`}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function GameTab() {
  const [playing, setPlaying] = useState(false);
  const [bubbles, setBubbles] = useState([]);
  const [popped, setPopped] = useState(0);
  const nextId = useRef(1);

  useEffect(() => {
    if (!playing) return undefined;
    const spawn = () => {
      const id = nextId.current;
      nextId.current += 1;
      setBubbles((current) => {
        const next = [
          ...current,
          {
            id,
            left: 4 + Math.random() * 88,
            size: 36 + Math.random() * 44,
            duration: 6 + Math.random() * 5,
            hue: 180 + Math.random() * 140
          }
        ];
        return next.slice(-26);
      });
    };
    spawn();
    const timer = window.setInterval(spawn, 700);
    return () => window.clearInterval(timer);
  }, [playing]);

  const remove = (id) => {
    setBubbles((current) => current.filter((bubble) => bubble.id !== id));
  };

  const pop = (bubble) => {
    audioEngine.unlock();
    audioEngine.playChime(CHIME_NOTES[bubble.id % CHIME_NOTES.length]);
    remove(bubble.id);
    setPopped((count) => count + 1);
  };

  const reset = () => {
    setBubbles([]);
    setPopped(0);
  };

  return (
    <div className="game-panel">
      <div className="game-bar">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            audioEngine.unlock();
            setPlaying((value) => !value);
          }}
        >
          <Icon name={playing ? 'pause' : 'play'} size={16} />
          {playing ? 'Pause' : 'Start'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={reset}>
          Reset
        </button>
        <span className="mindful-hint">Tap the floating bubbles. Every pop plays a soft note.</span>
        <span className="score-pill">{popped} popped</span>
      </div>

      <div className="calm-bubble-stage">
        {bubbles.map((bubble) => (
          <button
            key={bubble.id}
            type="button"
            className="calm-bubble"
            aria-label="Pop bubble"
            onClick={() => pop(bubble)}
            onAnimationEnd={() => remove(bubble.id)}
            style={{
              left: `${bubble.left}%`,
              width: bubble.size,
              height: bubble.size,
              animationDuration: `${bubble.duration}s`,
              background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.95), hsla(${bubble.hue}, 85%, 72%, 0.85) 45%, hsla(${bubble.hue}, 80%, 60%, 0.35) 100%)`
            }}
          />
        ))}
        {bubbles.length === 0 ? (
          <div className="calm-bubble-empty">
            <Icon name="sparkles" size={30} />
            <p>{playing ? 'Bubbles are rising...' : 'Press start, then tap the floating bubbles to release a calm note.'}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

const TABS = [
  { key: 'breathe', label: 'Breathe', icon: 'wind' },
  { key: 'sounds', label: 'Sound therapy', icon: 'music' },
  { key: 'play', label: 'Calm game', icon: 'sparkles' }
];

export default function MindfulZone() {
  const [tab, setTab] = useState('breathe');

  useEffect(() => {
    const unlock = () => audioEngine.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  return (
    <div className="page mindful-page">
      <section className="mindful-hero">
        <div>
          <span className="eyebrow">Mindful Zone</span>
          <h1>Take a calming moment</h1>
          <p>Free tools to ease anxiety: guided breathing, soothing soundscapes and a gentle focus game. Everything runs in your browser.</p>
        </div>
        <span className="mindful-hero-badge"><Icon name="heart" size={16} /> Always free</span>
      </section>

      <div className="mindful-tabs" role="tablist">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={tab === item.key ? 'mindful-tab mindful-tab-active' : 'mindful-tab'}
            onClick={() => setTab(item.key)}
          >
            <Icon name={item.icon} size={18} /> {item.label}
          </button>
        ))}
      </div>

      {tab === 'breathe' ? <BreatheTab /> : null}
      {tab === 'sounds' ? <SoundsTab /> : null}
      {tab === 'play' ? <GameTab /> : null}
    </div>
  );
}
