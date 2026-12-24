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
