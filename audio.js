/* FocusPrep Offline Ambient Focus Sound Synthesizer (Web Audio API, Zero Assets) */

let ctx = null;
let activeNodes = [];
let tickInterval = null;
let currentMode = 'off'; // 'off' | 'brown' | 'rain' | 'tick'
let masterGain = null;
let currentVolume = 0.32;

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    masterGain = ctx.createGain();
    masterGain.gain.value = currentVolume;
    masterGain.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function getAmbientMode() {
  return currentMode;
}

export function getAmbientVolume() {
  return currentVolume;
}

export function setAmbientVolume(vol) {
  currentVolume = Math.min(1, Math.max(0.05, Number(vol) || 0.32));
  if (masterGain && ctx) {
    masterGain.gain.setTargetAtTime(currentVolume, ctx.currentTime, 0.06);
  }
}

export function stopAmbient() {
  if (tickInterval) {
    clearInterval(tickInterval);
    tickInterval = null;
  }
  for (const node of activeNodes) {
    try {
      if (node.stop) node.stop();
      if (node.disconnect) node.disconnect();
    } catch {
      // ignore
    }
  }
  activeNodes = [];
  currentMode = 'off';
}

function createNoiseBuffer(audioCtx, type = 'brown') {
  const length = audioCtx.sampleRate * 3;
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;

  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (type === 'brown') {
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.8;
    } else {
      // Pinkish soft rain texture
      data[i] = (lastOut + 0.09 * white) / 1.09;
      lastOut = data[i];
      data[i] *= 1.5;
    }
  }
  return buffer;
}

export function setAmbientMode(mode) {
  if (mode === currentMode && mode !== 'off') {
    stopAmbient();
    return 'off';
  }
  stopAmbient();
  if (!mode || mode === 'off') return 'off';

  const audioCtx = ensureCtx();
  if (!audioCtx) return 'off';

  if (mode === 'brown') {
    const src = audioCtx.createBufferSource();
    src.buffer = createNoiseBuffer(audioCtx, 'brown');
    src.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;

    const gain = audioCtx.createGain();
    gain.gain.value = 0.72;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start();
    activeNodes = [src, filter, gain];
    currentMode = 'brown';
  } else if (mode === 'rain') {
    const src = audioCtx.createBufferSource();
    src.buffer = createNoiseBuffer(audioCtx, 'rain');
    src.loop = true;

    const hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 600;

    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2800;

    const gain = audioCtx.createGain();
    gain.gain.value = 0.55;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(masterGain);
    src.start();
    activeNodes = [src, hp, lp, gain];
    currentMode = 'rain';
  } else if (mode === 'tick') {
    const playTick = () => {
      try {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(920, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(280, audioCtx.currentTime + 0.03);
        g.gain.setValueAtTime(0.18, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.045);
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.05);
      } catch {
        // ignore
      }
    };
    playTick();
    tickInterval = setInterval(playTick, 1000);
    currentMode = 'tick';
  }

  return currentMode;
}
