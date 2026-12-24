/* ==========================================================================
   NOTE DEFENSE — Complete 2D Rhythm Defense Engine (game.js)
   Two levels, boss encounter, obstacles, dynamic hazards, localStorage save
   ========================================================================== */

(() => {
  'use strict';

  const W = 1280;
  const H = 720;
  const STAGE_TOP = 160;
  const STAGE_BOTTOM = 625;
  const SAVE_KEY = 'note_defense_save_v2';

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const rand = (min, max) => min + Math.random() * (max - min);

  /* ------------------------------------------------------------------------
     1. SAVE SYSTEM (localStorage)
     ------------------------------------------------------------------------ */
  class SaveSystem {
    constructor() {
      this.data = this.load();
    }

    defaultData() {
      return {
        unlockedLevel: 1,
        levels: {
          1: { bestScore: 0, bestAcc: 0, bestCombo: 1, completed: false },
          2: { bestScore: 0, bestAcc: 0, bestCombo: 1, completed: false },
        },
      };
    }

    load() {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return { ...this.defaultData(), ...parsed, levels: { ...this.defaultData().levels, ...(parsed.levels || {}) } };
        }
      } catch (_) {}
      return this.defaultData();
    }

    save() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
      } catch (_) {}
    }

    recordWin(level, score, acc, maxCombo) {
      const rec = this.data.levels[level];
      rec.completed = true;
      rec.bestScore = Math.max(rec.bestScore, score);
      rec.bestAcc = Math.max(rec.bestAcc, acc);
      rec.bestCombo = Math.max(rec.bestCombo, maxCombo);
      if (level === 1 && this.data.unlockedLevel < 2) {
        this.data.unlockedLevel = 2;
      }
      this.save();
    }
  }

  /* ------------------------------------------------------------------------
     2. PARTICLE & FLOATING FEEDBACK FX
     ------------------------------------------------------------------------ */
  class FXSystem {
    constructor() {
      this.particles = [];
      this.rings = [];
      this.texts = [];
    }

    reset() {
      this.particles.length = 0;
      this.rings.length = 0;
      this.texts.length = 0;
    }

    burst(x, y, color, count = 14, speed = 210) {
      const glyphs = ['♪', '♫', '✦', '•'];
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + rand(-0.3, 0.3);
        const s = rand(speed * 0.35, speed * 1.15);
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          life: rand(0.32, 0.65),
          maxLife: 0.65,
          size: rand(5, 14),
          color,
          glyph: Math.random() < 0.4 ? glyphs[i % glyphs.length] : null,
          rot: rand(-0.5, 0.5),
          vrot: rand(-4, 4),
        });
      }
    }

    ring(x, y, color, maxR = 110, duration = 0.4, lw = 5) {
      this.rings.push({ x, y, color, r: 16, maxR, life: duration, maxLife: duration, lw });
    }

    text(x, y, label, color = '#ffd166', size = 28) {
      this.texts.push({ x, y, vy: -70, label, color, size, life: 0.85, maxLife: 0.85 });
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.rot += p.vrot * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        const t = 1 - Math.max(0, r.life / r.maxLife);
        r.r = lerp(16, r.maxR, 1 - Math.pow(1 - t, 3));
        if (r.life <= 0) this.rings.splice(i, 1);
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.y += t.vy * dt;
        t.vy *= 0.94;
        t.life -= dt;
        if (t.life <= 0) this.texts.splice(i, 1);
      }
    }

    draw(ctx) {
      for (const r of this.rings) {
        const a = clamp(r.life / r.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = a * 0.88;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1.5, r.lw * a);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (const p of this.particles) {
        const a = clamp(p.life / p.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.glyph) {
          ctx.font = `700 ${Math.round(p.size * 1.4)}px Fredoka, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.glyph, 0, 0);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * a * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
