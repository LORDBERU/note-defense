/* ==========================================================================
   NOTE DEFENSE — Synchronized Web Audio Engine (audio.js)
   Separate Music & SFX gains, beat sequencer, browser-safe unlock
   ========================================================================== */

(() => {
  'use strict';

  const SETTINGS_KEY = 'note_defense_audio_v2';

  class AudioManager {
    constructor() {
      this.ctx = null;
      this.musicGain = null;
      this.sfxGain = null;

      const saved = this.loadSettings();
      this.musicVolume = saved.musicVolume;
      this.sfxVolume = saved.sfxVolume;
      this.muted = saved.muted;

      this.isPlayingMusic = false;
      this.bpm = 104;
      this.beatIndex = 0;
      this.beatTimer = 0;
      this.onBeatCallback = null;

      this.chordProg = [
        [261.63, 329.63, 392.0], // C
        [220.0, 261.63, 329.63], // Am
        [174.61, 220.0, 261.63], // F
        [196.0, 246.94, 293.66], // G
      ];
      this.bassNotes = [130.81, 110.0, 87.31, 98.0];
    }

    loadSettings() {
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw) {
          const data = JSON.parse(raw);
          return {
            musicVolume: typeof data.musicVolume === 'number' ? data.musicVolume : 0.65,
            sfxVolume: typeof data.sfxVolume === 'number' ? data.sfxVolume : 0.8,
            muted: Boolean(data.muted),
          };
        }
      } catch (_) {}
      return { musicVolume: 0.65, sfxVolume: 0.8, muted: false };
    }

    saveSettings() {
      try {
        localStorage.setItem(
          SETTINGS_KEY,
          JSON.stringify({
            musicVolume: this.musicVolume,
            sfxVolume: this.sfxVolume,
            muted: this.muted,
          })
        );
      } catch (_) {}
    }

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain.connect(this.ctx.destination);
        this.sfxGain.connect(this.ctx.destination);
        this.applyVolumes();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    applyVolumes() {
      if (!this.musicGain || !this.sfxGain || !this.ctx) return;
      const now = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(this.muted ? 0 : this.musicVolume * 0.42, now, 0.02);
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume * 0.55, now, 0.02);
    }

    setMusicVolume(v) {
      this.musicVolume = Math.max(0, Math.min(1, v));
      this.applyVolumes();
      this.saveSettings();
    }

    setSfxVolume(v) {
      this.sfxVolume = Math.max(0, Math.min(1, v));
      this.applyVolumes();
      this.saveSettings();
    }

    setMuted(m) {
      this.muted = Boolean(m);
      this.applyVolumes();
      this.saveSettings();
    }

    startMusic(bpm = 104, onBeat = null) {
      this.bpm = bpm;
      this.onBeatCallback = onBeat;
      this.isPlayingMusic = true;
      this.beatIndex = 0;
      this.beatTimer = 0;
    }

    stopMusic() {
      this.isPlayingMusic = false;
      this.onBeatCallback = null;
    }

    update(dt) {
      if (!this.isPlayingMusic) return;
      const beatDuration = 60 / this.bpm;
      this.beatTimer += dt;
      if (this.beatTimer >= beatDuration) {
        this.beatTimer -= beatDuration;
        this.triggerBeat(this.beatIndex);
        if (this.onBeatCallback) this.onBeatCallback(this.beatIndex);
        this.beatIndex++;
      }
    }

    triggerBeat(idx) {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      const now = this.ctx.currentTime;
      const step = idx % 4;
      const bar = Math.floor(idx / 4) % this.chordProg.length;

      // Kick drum on every beat
      const kick = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(step === 0 ? 155 : 132, now);
      kick.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      kGain.gain.setValueAtTime(step === 0 ? 0.42 : 0.28, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      kick.connect(kGain);
      kGain.connect(this.musicGain);
      kick.start(now);
      kick.stop(now + 0.17);

      // Subtle off-beat hi-hat pulse
      const hat = this.ctx.createOscillator();
      const hGain = this.ctx.createGain();
      hat.type = 'square';
      hat.frequency.setValueAtTime(step % 2 === 1 ? 1400 : 980, now);
      hGain.gain.setValueAtTime(0.04, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      hat.connect(hGain);
      hGain.connect(this.musicGain);
      hat.start(now);
      hat.stop(now + 0.05);

      // Bass note on beat 0 and 2
      if (step === 0 || step === 2) {
        const bass = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        bass.type = 'triangle';
        bass.frequency.setValueAtTime(this.bassNotes[bar], now);
        bGain.gain.setValueAtTime(0.22, now);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        bass.connect(bGain);
        bGain.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 0.36);
      }

      // Warm chord stab on beat 0
      if (step === 0) {
        const chord = this.chordProg[bar];
        chord.forEach((f) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now);
          g.gain.setValueAtTime(0.06, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
          osc.connect(g);
          g.connect(this.musicGain);
          osc.start(now);
          osc.stop(now + 0.5);
        });
      }
    }

    playTone(freq, duration = 0.14, type = 'triangle', peak = 0.18, slideTo = null, delay = 0) {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      const start = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), start + duration);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    }

    playClick() {
      this.unlock();
      this.playTone(580, 0.06, 'sine', 0.14, 720);
    }

    playShield() {
      this.playTone(360, 0.09, 'triangle', 0.12, 540);
    }

    playPerfect() {
      this.playTone(659.25, 0.16, 'triangle', 0.22, 880, 0);
      this.playTone(987.77, 0.2, 'sine', 0.18, 1318.5, 0.04);
    }

    playGood() {
      this.playTone(523.25, 0.13, 'triangle', 0.18, 659.25);
    }

    playMiss() {
      this.playTone(155, 0.26, 'sawtooth', 0.2, 65);
      this.playTone(120, 0.2, 'square', 0.1, 52);
    }

    playAttackSpawn() {
      this.playTone(280, 0.06, 'sine', 0.06, 220);
    }

    playBossWarn() {
      this.playTone(220, 0.22, 'sawtooth', 0.18, 440, 0);
      this.playTone(220, 0.22, 'sawtooth', 0.18, 440, 0.24);
    }

    playVictory() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.playTone(f, 0.28, 'triangle', 0.2, null, i * 0.1);
      });
    }

    playLose() {
      [329.63, 293.66, 246.94, 196.0].forEach((f, i) => {
        this.playTone(f, 0.28, 'sawtooth', 0.15, null, i * 0.12);
      });
    }

    playTestChime() {
      this.unlock();
      this.playPerfect();
    }
  }

  window.AudioManager = AudioManager;
})();
