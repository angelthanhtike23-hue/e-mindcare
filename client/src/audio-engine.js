const NOISE_SECONDS = 4;

function createNoiseBuffer(ctx, type) {
  const length = Math.floor(ctx.sampleRate * NOISE_SECONDS);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (type === 'brown') {
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 2.8;
    }
  } else if (type === 'pink') {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  } else {
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  }

  return buffer;
}

const PRESETS = {
  ocean: { type: 'noise', noise: 'brown', filter: 520, gain: 0.85, lfoRate: 0.12, lfoDepth: 0.55 },
  rain: { type: 'noise', noise: 'pink', filter: 3000, gain: 0.7, lfoRate: 0.7, lfoDepth: 0.12 },
  breeze: { type: 'noise', noise: 'pink', filter: 900, gain: 0.75, lfoRate: 0.09, lfoDepth: 0.5 },
  brown: { type: 'noise', noise: 'brown', filter: 800, gain: 0.8 },
  white: { type: 'noise', noise: 'white', filter: 6000, gain: 0.45 },
  bowl: { type: 'tone', freq: 196, gain: 0.26 }
};

export const SOUND_PRESETS = [
  { key: 'ocean', label: 'Ocean waves', hint: 'Slow rolling surf', icon: 'waves' },
  { key: 'rain', label: 'Soft rain', hint: 'Steady gentle rainfall', icon: 'rain' },
  { key: 'breeze', label: 'Gentle breeze', hint: 'Soft moving air', icon: 'wind' },
  { key: 'brown', label: 'Brown noise', hint: 'Deep warm hum', icon: 'music' },
  { key: 'white', label: 'White noise', hint: 'Bright masking hiss', icon: 'music' },
  { key: 'bowl', label: 'Singing bowl', hint: 'Warm resonant tone', icon: 'music' }
];

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.current = null;
    this.volume = 0.7;
    this.silent = null;
    this.ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  silentWavUrl() {
    const sampleRate = 8000;
    const samples = sampleRate;
    const buffer = new ArrayBuffer(44 + samples * 2);
    const view = new DataView(buffer);
    const write = (offset, text) => {
      for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
    };
    write(0, 'RIFF');
    view.setUint32(4, 36 + samples * 2, true);
    write(8, 'WAVE');
    write(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    write(36, 'data');
    view.setUint32(40, samples * 2, true);
    return URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
  }

  ensure() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    if ('audioSession' in navigator && navigator.audioSession) navigator.audioSession.type = 'playback';
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensure();
    if (this.ios && !this.silent) {
      try {
        const audio = new Audio(this.silentWavUrl());
        audio.loop = true;
        audio.volume = 0.01;
        audio.setAttribute('playsinline', '');
        this.silent = audio;
        audio.play().catch(() => {});
      } catch {
        this.silent = null;
      }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  setVolume(value) {
    this.volume = value;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(value, this.ctx.currentTime, 0.05);
    }
  }

  stop() {
    if (!this.current || !this.ctx) return;
    const { nodes } = this.current;
    const now = this.ctx.currentTime;
    nodes.forEach((node) => {
      node.gain?.setTargetAtTime(0, now, 0.15);
    });
    window.setTimeout(() => {
      nodes.forEach((node) => {
        node.stop?.();
        node.disconnect?.();
      });
    }, 400);
    this.current = null;
  }

  play(key) {
    const preset = PRESETS[key];
    if (!preset) return;
    this.stop();
    const ctx = this.ensure();
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.master);
    const nodes = [out];

    if (preset.type === 'tone') {
      [preset.freq, preset.freq * 1.5, preset.freq * 2.01, preset.freq * 2.74].forEach((freq, index) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.value = preset.gain / (index + 1);
        lfo.frequency.value = 0.12 + index * 0.05;
        lfoGain.gain.value = (preset.gain / (index + 1)) * 0.45;
        lfo.connect(lfoGain).connect(gain.gain);
        osc.connect(gain).connect(out);
        osc.start();
        lfo.start();
        nodes.push(osc, gain, lfo, lfoGain);
      });
    } else {
      const source = ctx.createBufferSource();
      source.buffer = createNoiseBuffer(ctx, preset.noise);
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = preset.filter;

      source.connect(filter);
      nodes.push(source, filter);

      let tail = filter;
      if (preset.lfoRate) {
        const shimmer = ctx.createGain();
        shimmer.gain.value = preset.gain;
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = preset.lfoRate;
        lfoGain.gain.value = preset.gain * preset.lfoDepth;
        lfo.connect(lfoGain).connect(shimmer.gain);
        tail.connect(shimmer);
        lfo.start();
        nodes.push(shimmer, lfo, lfoGain);
        tail = shimmer;
      } else {
        const gain = ctx.createGain();
        gain.gain.value = preset.gain;
        tail.connect(gain);
        nodes.push(gain);
        tail = gain;
      }

      tail.connect(out);
      source.start();
    }

    out.gain.setTargetAtTime(1, ctx.currentTime, 0.4);
    this.current = { key, nodes };
  }

  playChime(frequency = 440) {
    const ctx = this.ensure();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 1.3);
  }
}

export const audioEngine = new AudioEngine();
