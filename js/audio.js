/**
 * Procedural Web Audio API Sound Engine
 * Synthesizes dynamic engine rumble, coin chimes, fuel glugs, jumps, stunts, and UI clicks.
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});

  let ctx = null;
  let masterGain = null;
  let engineNodes = null;
  let lastBrakeSoundTime = 0;

  const PRESETS = {
    buggy: { baseFreq: 52, wave: 'sawtooth', filterFreq: 360 },
    dune: { baseFreq: 64, wave: 'sawtooth', filterFreq: 440 },
    jeep: { baseFreq: 44, wave: 'sawtooth', filterFreq: 290 },
    monster: { baseFreq: 35, wave: 'square', filterFreq: 230 },
    supercar: { baseFreq: 76, wave: 'sawtooth', filterFreq: 620 },
    rover: { baseFreq: 96, wave: 'triangle', filterFreq: 520 }
  };

  function getSettings() {
    return HCR.Storage.get().settings;
  }

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.connect(ctx.destination);
      applyVolume();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function applyVolume() {
    if (!masterGain || !ctx) return;
    const s = getSettings();
    const vol = Math.max(0, Math.min(1, (s.volume ?? 75) / 100));
    masterGain.gain.setTargetAtTime(vol * 0.45, ctx.currentTime, 0.03);
  }

  function playTone(freqStart, freqEnd, duration, type, volume, delay = 0) {
    const s = getSettings();
    if (!s.sfx) return;
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoiseBurst(duration, filterFreq, volume) {
    const s = getSettings();
    if (!s.sfx) return;
    const ac = ensureContext();
    if (!ac) return;

    const bufferSize = Math.floor(ac.sampleRate * duration);
    const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const src = ac.createBufferSource();
    src.buffer = buffer;

    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;

    const gain = ac.createGain();
    gain.gain.setValueAtTime(volume, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start();
  }

  HCR.Audio = {
    unlock() {
      ensureContext();
    },
    applySettings() {
      applyVolume();
      if (!getSettings().engineSfx) {
        this.stopEngine();
      }
    },
    startEngine(presetKey) {
      const s = getSettings();
      if (!s.engineSfx) return;
      const ac = ensureContext();
      if (!ac) return;
      this.stopEngine();

      const p = PRESETS[presetKey] || PRESETS.buggy;
      const osc1 = ac.createOscillator();
      const osc2 = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();

      osc1.type = p.wave;
      osc1.frequency.value = p.baseFreq;
      osc2.type = 'triangle';
      osc2.frequency.value = p.baseFreq * 1.98;

      filter.type = 'lowpass';
      filter.frequency.value = p.filterFreq;
      filter.Q.value = 2.5;

      gain.gain.value = 0.04;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);

      osc1.start();
      osc2.start();

      engineNodes = { osc1, osc2, filter, gain, preset: p };
    },
    updateEngine(speedRatio, throttle, airborne) {
      const s = getSettings();
      if (!s.engineSfx) {
        if (engineNodes) this.stopEngine();
        return;
      }
      if (!engineNodes || !ctx) return;

      const p = engineNodes.preset;
      const clampedSpeed = Math.max(0, Math.min(1.4, speedRatio));
      const rpm = 0.25 + clampedSpeed * 0.85 + (throttle ? 0.35 : 0) + (airborne && throttle ? 0.25 : 0);
      const targetFreq = p.baseFreq * (0.85 + rpm * 1.45);
      const now = ctx.currentTime;

      engineNodes.osc1.frequency.setTargetAtTime(targetFreq, now, 0.05);
      engineNodes.osc2.frequency.setTargetAtTime(targetFreq * 2.01, now, 0.05);
      engineNodes.filter.frequency.setTargetAtTime(p.filterFreq * (0.7 + rpm * 0.9), now, 0.06);
      engineNodes.gain.gain.setTargetAtTime(throttle ? 0.14 : 0.055, now, 0.06);
    },
    stopEngine() {
      if (!engineNodes) return;
      try {
        engineNodes.osc1.stop();
        engineNodes.osc2.stop();
        engineNodes.osc1.disconnect();
        engineNodes.osc2.disconnect();
        engineNodes.gain.disconnect();
      } catch (e) {}
      engineNodes = null;
    },
    playCoin(combo = 0) {
      const pitchBoost = Math.min(12, combo) * 45;
      playTone(980 + pitchBoost, 1320 + pitchBoost, 0.11, 'sine', 0.22);
      playTone(1480 + pitchBoost, 1760 + pitchBoost, 0.12, 'triangle', 0.14, 0.045);
    },
    playFuel() {
      playTone(320, 520, 0.12, 'sine', 0.24);
      playTone(480, 760, 0.16, 'triangle', 0.22, 0.08);
      playTone(720, 960, 0.14, 'sine', 0.18, 0.16);
    },
    playJump() {
      playTone(170, 420, 0.18, 'triangle', 0.18);
    },
    playLand(intensity = 0.5) {
      const vol = Math.min(0.32, 0.1 + intensity * 0.22);
      playTone(115, 42, 0.16, 'sine', vol);
      playNoiseBurst(0.14, 420, vol * 0.7);
    },
    playBrakeScreech() {
      const now = performance.now();
      if (now - lastBrakeSoundTime < 350) return;
      lastBrakeSoundTime = now;
      playNoiseBurst(0.18, 1200, 0.07);
    },
    playStunt() {
      playTone(523.25, 523.25, 0.09, 'triangle', 0.2);
      playTone(659.25, 659.25, 0.09, 'triangle', 0.2, 0.07);
      playTone(783.99, 1046.5, 0.22, 'sine', 0.24, 0.14);
    },
    playGameOver(reason) {
      if (reason === 'head_crash') {
        playNoiseBurst(0.28, 600, 0.32);
      }
      playTone(340, 260, 0.18, 'sawtooth', 0.2, 0.04);
      playTone(260, 190, 0.2, 'sawtooth', 0.2, 0.22);
      playTone(190, 110, 0.42, 'sawtooth', 0.22, 0.42);
    },
    playClick() {
      playTone(620, 440, 0.045, 'triangle', 0.12);
    },
    playUpgrade() {
      playTone(440, 660, 0.08, 'square', 0.12);
      playTone(660, 990, 0.15, 'triangle', 0.18, 0.07);
    },
    playUnlock() {
      playTone(523, 659, 0.12, 'triangle', 0.2);
      playTone(659, 784, 0.12, 'triangle', 0.2, 0.1);
      playTone(784, 1046, 0.26, 'sine', 0.24, 0.2);
    },
    playAchievement() {
      playTone(587, 587, 0.1, 'triangle', 0.2);
      playTone(880, 1174, 0.28, 'sine', 0.25, 0.09);
    }
  };
})(window);
