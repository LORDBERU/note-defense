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
      for (const t of this.texts) {
        const a = clamp(t.life / t.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = `900 ${t.size}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(10, 12, 28, 0.85)';
        ctx.strokeText(t.label, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.label, t.x, t.y);
        ctx.restore();
      }
    }
  }

  /* ------------------------------------------------------------------------
     3. LAYERED PARALLAX 2D CONCERT STAGE
     ------------------------------------------------------------------------ */
  class StageBackground {
    constructor() {
      this.notes = Array.from({ length: 22 }, (_, i) => ({
        x: rand(60, W - 60),
        y: rand(40, STAGE_BOTTOM),
        speed: rand(12, 32),
        size: rand(16, 32),
        phase: rand(0, Math.PI * 2),
        glyph: ['♪', '♫', '♬', '𝄞'][i % 4],
        depth: rand(0.4, 1),
      }));

      this.crowd = Array.from({ length: 36 }, (_, i) => ({
        x: (W / 35) * i + rand(-8, 8),
        r: rand(18, 28),
        h: rand(36, 62),
        phase: rand(0, Math.PI * 2),
        color: i % 2 === 0 ? '#10132a' : '#161a38',
      }));

      this.lights = [
        { x: 200, color: '#ff5c77', phase: 0.0 },
        { x: 420, color: '#ffd166', phase: 1.4 },
        { x: 640, color: '#4cc9f0', phase: 2.8 },
        { x: 860, color: '#2ec4b6', phase: 4.1 },
        { x: 1080, color: '#ff9f1c', phase: 5.3 },
      ];
    }

    draw(ctx, time, beatPulse, level = 1, bossActive = false) {
      // Layer 1: Venue sky/wall gradient
      const wall = ctx.createLinearGradient(0, 0, 0, STAGE_TOP + 60);
      if (bossActive) {
        wall.addColorStop(0, '#1e0f24');
        wall.addColorStop(0.65, '#331433');
        wall.addColorStop(1, '#241538');
      } else if (level === 2) {
        wall.addColorStop(0, '#101836');
        wall.addColorStop(0.65, '#1d2754');
        wall.addColorStop(1, '#26214c');
      } else {
        wall.addColorStop(0, '#111530');
        wall.addColorStop(0.65, '#1b234d');
        wall.addColorStop(1, '#2b2248');
      }
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, W, H);

      // Layer 2: Distant stage arches / staff lines
      ctx.save();
      ctx.strokeStyle = bossActive ? 'rgba(255, 92, 119, 0.16)' : 'rgba(255, 209, 102, 0.13)';
      ctx.lineWidth = 2;
      for (let s = 0; s < 5; s++) {
        const yB = 96 + s * 12;
        ctx.beginPath();
        ctx.moveTo(60, yB);
        ctx.bezierCurveTo(360, yB - 28 + Math.sin(time) * 8, 920, yB + 28 - Math.sin(time) * 8, W - 60, yB);
        ctx.stroke();
      }
      ctx.restore();

      // Layer 3: Floating parallax musical notes
      for (const n of this.notes) {
        const ny = (((n.y - time * n.speed * n.depth) % (STAGE_BOTTOM + 40)) + (STAGE_BOTTOM + 40)) % (STAGE_BOTTOM + 40) - 20;
        const nx = n.x + Math.sin(time * 1.1 + n.phase) * 18 * n.depth;
        ctx.save();
        ctx.globalAlpha = 0.08 + 0.12 * n.depth + beatPulse * 0.05;
        ctx.fillStyle = bossActive ? '#ff5c77' : '#ffe8b6';
        ctx.font = `700 ${Math.round(n.size * n.depth)}px Fredoka, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(n.glyph, nx, ny);
        ctx.restore();
      }

      // Layer 4: Wooden Stage Floor
      const floor = ctx.createLinearGradient(0, STAGE_TOP, 0, STAGE_BOTTOM + 20);
      floor.addColorStop(0, '#3a2948');
      floor.addColorStop(0.28, '#2b2242');
      floor.addColorStop(0.75, '#1f203b');
      floor.addColorStop(1, '#151830');
      ctx.fillStyle = floor;
      ctx.fillRect(0, STAGE_TOP + 22, W, STAGE_BOTTOM - STAGE_TOP + 4);

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 214, 153, 0.08)';
      ctx.lineWidth = 1.5;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(W / 2 + i * 74, STAGE_TOP + 22);
        ctx.lineTo(W / 2 + i * 116, STAGE_BOTTOM + 26);
        ctx.stroke();
      }
      ctx.strokeStyle = bossActive ? 'rgba(255, 92, 119, 0.45)' : 'rgba(255, 209, 102, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, STAGE_TOP + 22);
      ctx.lineTo(W, STAGE_TOP + 22);
      ctx.stroke();
      ctx.restore();

      // Layer 5: Sweeping 2D Spotlight Cones
      for (const l of this.lights) {
        const sway = Math.sin(time * (bossActive ? 1.5 : 0.72) + l.phase) * 140;
        const tx = l.x + sway;
        const g = ctx.createLinearGradient(l.x, 38, tx, STAGE_BOTTOM - 20);
        g.addColorStop(0, l.color + '44');
        g.addColorStop(0.55, l.color + '16');
        g.addColorStop(1, l.color + '00');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(l.x - 14, 38);
        ctx.lineTo(l.x + 14, 38);
        ctx.lineTo(tx + 125, STAGE_BOTTOM - 20);
        ctx.lineTo(tx - 125, STAGE_BOTTOM - 20);
        ctx.closePath();
        ctx.fill();
      }

      // Layer 6: Beat-reactive Speaker Stacks
      this.drawSpeaker(ctx, 26, STAGE_TOP + 34, 84, 170, beatPulse, '#4cc9f0');
      this.drawSpeaker(ctx, W - 110, STAGE_TOP + 34, 84, 170, beatPulse, '#ff5c77');

      // Velvet Side Curtains
      this.drawCurtain(ctx, 0, 1);
      this.drawCurtain(ctx, W, -1);

      // Overhead Lighting Truss & Glowing Bulbs
      ctx.fillStyle = '#0c0f22';
      ctx.fillRect(0, 0, W, 24);
      ctx.fillStyle = '#252a4e';
      ctx.fillRect(0, 24, W, 9);
      for (const l of this.lights) {
        ctx.save();
        ctx.fillStyle = '#191d38';
        ctx.fillRect(l.x - 16, 20, 32, 16);
        ctx.shadowColor = l.color;
        ctx.shadowBlur = 18 + beatPulse * 10;
        ctx.fillStyle = l.color;
        ctx.beginPath();
        ctx.arc(l.x, 38, 8.5 + beatPulse * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Stage Apron & Footlights
      const apron = ctx.createLinearGradient(0, STAGE_BOTTOM, 0, STAGE_BOTTOM + 36);
      apron.addColorStop(0, '#5a3a30');
      apron.addColorStop(0.28, '#3b2429');
      apron.addColorStop(1, '#121024');
      ctx.fillStyle = apron;
