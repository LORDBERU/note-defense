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
      ctx.fillRect(0, STAGE_BOTTOM, W, 40);

      for (let i = 0; i < 11; i++) {
        const fx = 90 + i * 110;
        const glow = i % 2 === 0 ? '#ffd166' : '#4cc9f0';
        ctx.save();
        ctx.fillStyle = glow;
        ctx.shadowColor = glow;
        ctx.shadowBlur = 12;
        ctx.globalAlpha = 0.7 + beatPulse * 0.28;
        ctx.beginPath();
        ctx.ellipse(fx, STAGE_BOTTOM + 6, 12, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Layer 7: Bouncing Crowd Silhouettes
      for (const c of this.crowd) {
        const bounce = Math.abs(Math.sin(time * 4.1 + c.phase)) * (5 + beatPulse * 11);
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.ellipse(c.x, H + 8, c.r * 1.15, c.h * 0.72, 0, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(c.x, H - c.h - bounce + 26, c.r * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawSpeaker(ctx, x, y, w, h, beatPulse, accent) {
      ctx.save();
      ctx.fillStyle = '#151830';
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.fill();
      ctx.stroke();

      const cone = (cy, br) => {
        const r = br + beatPulse * 3.8;
        ctx.fillStyle = '#0c0f22';
        ctx.beginPath();
        ctx.arc(x + w / 2, cy, r + 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.55 + beatPulse * 0.4;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x + w / 2, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#252b4d';
        ctx.beginPath();
        ctx.arc(x + w / 2, cy, br * 0.4, 0, Math.PI * 2);
        ctx.fill();
      };
      cone(y + 48, 21);
      cone(y + 118, 27);
      ctx.restore();
    }

    drawCurtain(ctx, edgeX, dir) {
      ctx.save();
      const g = ctx.createLinearGradient(edgeX, 0, edgeX + dir * 92, 0);
      g.addColorStop(0, '#5a1632');
      g.addColorStop(0.55, '#8c2246');
      g.addColorStop(1, '#3b0f22');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(edgeX, 0);
      ctx.lineTo(edgeX + dir * 92, 0);
      ctx.quadraticCurveTo(edgeX + dir * 56, 220, edgeX + dir * 30, STAGE_TOP + 58);
      ctx.lineTo(edgeX, STAGE_TOP + 118);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(edgeX + dir * 70, 0);
      ctx.quadraticCurveTo(edgeX + dir * 48, 220, edgeX + dir * 24, STAGE_TOP + 72);
      ctx.stroke();
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------------
     4. DETAILED 2D MUSICIAN CHARACTER
     ------------------------------------------------------------------------ */
  class Musician {
    constructor() {
      this.x = W / 2;
      this.y = 408;
      this.radius = 34;
      this.shieldRadius = 86;
      this.shieldActive = false;
      this.shieldTimer = 0;
      this.shieldCooldown = 0;
      this.invuln = 0;
      this.animState = 'idle'; // idle | playing | block | hit | victory
      this.animTimer = 0;
    }

    reset(level) {
      this.x = level === 1 ? 300 : W / 2;
      this.y = 412;
      this.shieldActive = false;
      this.shieldTimer = 0;
      this.shieldCooldown = 0;
      this.invuln = 0;
      this.animState = 'playing';
      this.animTimer = 0;
    }

    activateShield() {
      if (this.shieldCooldown > 0) return false;
      this.shieldActive = true;
      this.shieldTimer = 0.34;
      this.shieldCooldown = 0.14;
      this.animState = 'block';
      this.animTimer = 0.34;
      return true;
    }

    triggerHit() {
      this.invuln = 1.1;
      this.animState = 'hit';
      this.animTimer = 0.45;
    }

    triggerVictory() {
      this.animState = 'victory';
      this.animTimer = 999;
    }

    update(dt) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
      if (this.shieldTimer <= 0) this.shieldActive = false;
      this.invuln = Math.max(0, this.invuln - dt);
      if (this.animTimer > 0 && this.animState !== 'victory') {
        this.animTimer -= dt;
        if (this.animTimer <= 0) this.animState = 'playing';
      }
    }

    draw(ctx, time, beatPulse) {
      const bob =
        this.animState === 'victory'
          ? Math.abs(Math.sin(time * 8)) * -18
          : this.animState === 'hit'
            ? Math.sin(time * 40) * 5
            : Math.sin(time * 5.8) * 3.5 - beatPulse * 4;
      const blink = this.invuln > 0 && Math.floor(time * 18) % 2 === 0;

      ctx.save();
      ctx.translate(this.x, this.y);

      // Timing Guide Ring (always visible so player learns when to block)
      ctx.save();
      ctx.strokeStyle = this.shieldActive ? '#4cc9f0' : 'rgba(255, 209, 102, 0.34)';
      ctx.lineWidth = this.shieldActive ? 4 : 2.5;
      ctx.setLineDash(this.shieldActive ? [] : [10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, this.shieldRadius + beatPulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Active Defensive Shield Dome
      if (this.shieldActive) {
        ctx.save();
        const sg = ctx.createRadialGradient(0, 0, 26, 0, 0, this.shieldRadius + 10);
        sg.addColorStop(0, 'rgba(76, 201, 240, 0.08)');
        sg.addColorStop(0.75, 'rgba(76, 201, 240, 0.28)');
        sg.addColorStop(1, 'rgba(46, 196, 182, 0.55)');
        ctx.fillStyle = sg;
        ctx.strokeStyle = '#6cf0ff';
        ctx.lineWidth = 4;
        ctx.shadowColor = '#4cc9f0';
        ctx.shadowBlur = 22;
        ctx.beginPath();
        ctx.arc(0, 0, this.shieldRadius + 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.beginPath();
      ctx.ellipse(0, 44, 34, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      if (blink) ctx.globalAlpha = 0.5;

      // Flowing stage scarf
      ctx.fillStyle = '#ff5c77';
      ctx.beginPath();
      ctx.moveTo(-12, 0 + bob);
      ctx.quadraticCurveTo(-36, 12 + Math.sin(time * 7) * 9, -52, 22 + Math.cos(time * 6) * 6);
      ctx.lineTo(-42, 34 + Math.cos(time * 6) * 5);
      ctx.quadraticCurveTo(-22, 22, -8, 12 + bob);
      ctx.closePath();
      ctx.fill();

      // Legs tapping on the beat
      ctx.fillStyle = '#1f2340';
      ctx.fillRect(-13, 24 + bob * 0.4, 9, 18);
      ctx.fillRect(4, 24 + (beatPulse * -4), 9, 18);

      // Jacket torso
      ctx.fillStyle = this.animState === 'hit' ? '#ff5c77' : '#2ec4b6';
      ctx.strokeStyle = '#0b0e1e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-20, -6 + bob, 40, 36, 12);
      ctx.fill();
      ctx.stroke();

      // Gold trim lapel
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-5, -4 + bob, 10, 26);

      // Head
      ctx.fillStyle = '#ffe0bd';
      ctx.beginPath();
      ctx.arc(0, -22 + bob, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Stylish hair
      ctx.fillStyle = '#241b3d';
      ctx.beginPath();
      ctx.arc(0, -26 + bob, 20, Math.PI * 0.96, Math.PI * 2.04);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-16, -30 + bob);
      ctx.quadraticCurveTo(2, -52 + bob, 20, -32 + bob);
      ctx.quadraticCurveTo(6, -34 + bob, -16, -30 + bob);
      ctx.fill();

      // Expressive eyes
      ctx.fillStyle = '#121530';
      if (this.animState === 'victory') {
        ctx.strokeStyle = '#121530';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-7, -21 + bob, 4, Math.PI, 0);
        ctx.moveTo(3, -21 + bob);
        ctx.arc(7, -21 + bob, 4, Math.PI, 0);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(-7, -21 + bob, 3, 0, Math.PI * 2);
        ctx.arc(7, -21 + bob, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Headphones
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.roundRect(-24, -29 + bob, 8, 16, 4);
      ctx.roundRect(16, -29 + bob, 8, 16, 4);
      ctx.fill();

      // Electric Guitar / Keytar
      ctx.save();
      const strumAngle = this.animState === 'block' ? -0.35 : this.animState === 'victory' ? -0.7 : 0.1 + Math.sin(time * 9) * 0.08;
      ctx.translate(4, 10 + bob);
      ctx.rotate(strumAngle);
      ctx.fillStyle = '#ffd166';
      ctx.strokeStyle = '#0b0e1e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(0, -5, 44, 10, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff5c77';
      ctx.beginPath();
      ctx.ellipse(2, 0, 15, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------------
     5. MAIN GAME ENGINE
     ------------------------------------------------------------------------ */
  class NoteDefenseGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.audio = new AudioManager();
      this.save = new SaveSystem();
      this.bg = new StageBackground();
      this.fx = new FXSystem();
      this.musician = new Musician();

      // Screens
      this.screens = {
        menu: document.getElementById('screen-menu'),
        levels: document.getElementById('screen-levels'),
        howto: document.getElementById('screen-howto'),
        sound: document.getElementById('screen-sound'),
        pause: document.getElementById('screen-pause'),
        victory: document.getElementById('screen-victory'),
        lose: document.getElementById('screen-lose'),
        exit: document.getElementById('screen-exit'),
      };

      // HUD
      this.hudEl = document.getElementById('hud');
      this.beatBarEl = document.getElementById('beat-bar');
      this.beatDots = Array.from(document.querySelectorAll('.beat-dot'));
      this.tutorialEl = document.getElementById('tutorial-banner');
      this.bossHudEl = document.getElementById('hud-boss-wrap');
      this.bossFillEl = document.getElementById('hud-boss-fill');
      this.hpFillEl = document.getElementById('hud-hp-fill');
      this.hpTextEl = document.getElementById('hud-hp-text');
      this.shieldTextEl = document.getElementById('hud-shield-text');
      this.scoreEl = document.getElementById('hud-score');
      this.scoreChipEl = document.getElementById('score-chip');
      this.comboEl = document.getElementById('hud-combo');
      this.comboChipEl = document.getElementById('combo-chip');
      this.accEl = document.getElementById('hud-acc');
      this.timerEl = document.getElementById('hud-timer');
      this.levelLabelEl = document.getElementById('hud-level-label');
      this.touchShieldBtn = document.getElementById('btn-touch-shield');

      // State
      this.mode = 'menu'; // menu | playing | paused | victory | lose
      this.returnFromSound = 'menu';
      this.level = 1;
      this.time = 0;
      this.elapsed = 0;
      this.beatPulse = 0;
      this.shake = 0;

      // Gameplay variables
      this.hp = 100;
      this.maxHp = 100;
      this.score = 0;
      this.combo = 1;
      this.maxCombo = 1;
      this.perfects = 0;
      this.goods = 0;
      this.misses = 0;
      this.beatCount = 0;
      this.attacks = [];
      this.staticObstacles = [];
      this.movingBarriers = [];
      this.rotators = [];
      this.dangerZones = [];
      this.boss = null;

      this.lastFrame = 0;
      this.initUI();
      this.resizeCanvas();
      this.refreshLevelCards();
      requestAnimationFrame((t) => this.loop(t));
    }

    resizeCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = W * dpr;
      this.canvas.height = H * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    showScreen(name) {
      Object.entries(this.screens).forEach(([k, el]) => {
        el.classList.toggle('hidden', k !== name);
      });
    }

    refreshLevelCards() {
      const l1 = this.save.data.levels[1];
      const l2 = this.save.data.levels[2];
      const unlocked2 = this.save.data.unlockedLevel >= 2;

      document.getElementById('lvl1-best').textContent = l1.bestScore.toLocaleString();
      document.getElementById('lvl1-acc').textContent = l1.completed ? `${l1.bestAcc}%` : '—';
      document.getElementById('lvl2-best').textContent = l2.bestScore.toLocaleString();
      document.getElementById('lvl2-acc').textContent = l2.completed ? `${l2.bestAcc}%` : '—';

      const card2 = document.getElementById('card-level-2');
      const btn2 = document.getElementById('btn-start-lvl2');
      const tag2 = document.getElementById('lvl2-tag');
      card2.classList.toggle('locked', !unlocked2);
      btn2.disabled = !unlocked2;
      btn2.textContent = unlocked2 ? 'PLAY STAGE 2' : '🔒 LOCKED';
      btn2.className = unlocked2 ? 'btn-glow btn-primary full' : 'btn-glow btn-secondary full';
      tag2.textContent = unlocked2 ? 'STAGE 02 · UNLOCKED' : 'STAGE 02 · LOCKED';
    }

    initUI() {
      window.addEventListener('resize', () => this.resizeCanvas());

      // Main Menu
      document.getElementById('btn-menu-play').addEventListener('click', () => {
        this.audio.playClick();
        this.startLevel(1);
      });
      document.getElementById('btn-menu-levels').addEventListener('click', () => {
        this.audio.playClick();
        this.refreshLevelCards();
        this.showScreen('levels');
      });
      document.getElementById('btn-menu-howto').addEventListener('click', () => {
        this.audio.playClick();
        this.showScreen('howto');
      });
      document.getElementById('btn-menu-sound').addEventListener('click', () => {
        this.audio.playClick();
        this.returnFromSound = 'menu';
        this.showScreen('sound');
      });
      document.getElementById('btn-menu-exit').addEventListener('click', () => {
        this.audio.playClick();
        this.showScreen('exit');
      });
      document.getElementById('btn-exit-return').addEventListener('click', () => {
        this.audio.playClick();
        this.showScreen('menu');
      });

      // Level Select
      document.getElementById('btn-start-lvl1').addEventListener('click', () => {
        this.audio.playClick();
        this.startLevel(1);
      });
      document.getElementById('btn-start-lvl2').addEventListener('click', () => {
        if (this.save.data.unlockedLevel >= 2) {
          this.audio.playClick();
          this.startLevel(2);
        }
      });
      document.getElementById('btn-levels-back').addEventListener('click', () => {
        this.audio.playClick();
        this.showScreen('menu');
      });

      // How to play
      document.getElementById('btn-howto-back').addEventListener('click', () => {
        this.audio.playClick();
        this.showScreen('menu');
      });

      // Sound settings
      const sMusic = document.getElementById('slider-music');
      const sSfx = document.getElementById('slider-sfx');
      const chkMute = document.getElementById('chk-mute');
      const vMusic = document.getElementById('val-music');
      const vSfx = document.getElementById('val-sfx');

      sMusic.value = Math.round(this.audio.musicVolume * 100);
      sSfx.value = Math.round(this.audio.sfxVolume * 100);
      chkMute.checked = this.audio.muted;
      vMusic.textContent = `${sMusic.value}%`;
      vSfx.textContent = `${sSfx.value}%`;

      sMusic.addEventListener('input', () => {
        this.audio.unlock();
        this.audio.setMusicVolume(Number(sMusic.value) / 100);
        vMusic.textContent = `${sMusic.value}%`;
      });
      sSfx.addEventListener('input', () => {
        this.audio.unlock();
        this.audio.setSfxVolume(Number(sSfx.value) / 100);
        vSfx.textContent = `${sSfx.value}%`;
      });
      chkMute.addEventListener('change', () => {
        this.audio.unlock();
        this.audio.setMuted(chkMute.checked);
      });
      document.getElementById('btn-sound-test').addEventListener('click', () => this.audio.playTestChime());
      document.getElementById('btn-sound-back').addEventListener('click', () => {
        this.audio.playClick();
        this.showScreen(this.returnFromSound);
      });

      // HUD & Pause buttons
      document.getElementById('btn-hud-pause').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-hud-restart').addEventListener('click', () => {
        this.audio.playClick();
        this.startLevel(this.level);
      });
      document.getElementById('btn-hud-menu').addEventListener('click', () => this.goToMenu());
      document.getElementById('btn-pause-resume').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-pause-restart').addEventListener('click', () => {
        this.audio.playClick();
        this.startLevel(this.level);
      });
      document.getElementById('btn-pause-sound').addEventListener('click', () => {
        this.audio.playClick();
        this.returnFromSound = 'pause';
        this.showScreen('sound');
      });
      document.getElementById('btn-pause-menu').addEventListener('click', () => this.goToMenu());

      // Victory & Lose buttons
      document.getElementById('btn-vic-next').addEventListener('click', () => {
        this.audio.playClick();
        this.startLevel(2);
      });
      document.getElementById('btn-vic-retry').addEventListener('click', () => {
        this.audio.playClick();
        this.startLevel(this.level);
      });
      document.getElementById('btn-vic-menu').addEventListener('click', () => this.goToMenu());
      document.getElementById('btn-lose-retry').addEventListener('click', () => {
        this.audio.playClick();
        this.startLevel(this.level);
      });
      document.getElementById('btn-lose-menu').addEventListener('click', () => this.goToMenu());

      // Shield inputs (Keyboard, Mouse, Touch)
      const triggerShield = (e) => {
        if (this.mode !== 'playing') return;
        if (e && e.cancelable) e.preventDefault();
        this.audio.unlock();
        this.performBlockAction();
      };

      this.canvas.addEventListener('pointerdown', triggerShield);
      this.touchShieldBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        triggerShield(e);
      });

      window.addEventListener('keydown', (e) => {
        if (this.mode === 'playing') {
          if (['Space', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
            e.preventDefault();
            if (!e.repeat) this.performBlockAction();
          } else if (e.code === 'KeyP' || e.code === 'Escape') {
            this.togglePause();
          }
        } else if (this.mode === 'paused' && (e.code === 'KeyP' || e.code === 'Escape')) {
          this.togglePause();
        }
      });
    }

    goToMenu() {
      this.audio.playClick();
      this.audio.stopMusic();
      this.mode = 'menu';
      this.hudEl.classList.add('hidden');
      this.beatBarEl.classList.add('hidden');
      this.tutorialEl.classList.add('hidden');
      this.bossHudEl.classList.add('hidden');
      this.refreshLevelCards();
      this.showScreen('menu');
    }

    togglePause() {
      if (this.mode === 'playing') {
        this.mode = 'paused';
        this.audio.isPlayingMusic = false;
        this.showScreen('pause');
      } else if (this.mode === 'paused') {
        this.mode = 'playing';
        this.audio.isPlayingMusic = true;
        this.showScreen(null);
      }
    }

    startLevel(levelNum) {
      this.audio.unlock();
      this.level = levelNum;
      this.mode = 'playing';
      this.elapsed = 0;
      this.hp = 100;
      this.score = 0;
      this.combo = 1;
      this.maxCombo = 1;
      this.perfects = 0;
      this.goods = 0;
      this.misses = 0;
      this.beatCount = 0;
      this.shake = 0;
      this.attacks.length = 0;
      this.staticObstacles.length = 0;
      this.movingBarriers.length = 0;
      this.rotators.length = 0;
      this.dangerZones.length = 0;
      this.boss = null;
      this.fx.reset();
      this.musician.reset(levelNum);

      // Setup level geometry
      if (levelNum === 1) {
        this.levelLabelEl.textContent = 'LVL 1';
        this.staticObstacles.push({ x: 760, y: 270, w: 30, h: 120, color: '#4cc9f0' });
        this.tutorialEl.textContent = 'Watch the incoming notes — press SPACE or Tap when they hit the gold ring!';
        this.tutorialEl.classList.remove('hidden');
        this.bossHudEl.classList.add('hidden');
        this.audio.startMusic(96, (idx) => this.onBeat(idx));
      } else {
        this.levelLabelEl.textContent = 'LVL 2';
        this.tutorialEl.textContent = 'Dual lanes & dynamic hazards! Survive until Maestro Dissonance arrives!';
        this.tutorialEl.classList.remove('hidden');
        this.movingBarriers.push({ x: 900, y: 260, w: 24, h: 110, baseY: 360, amp: 135, speed: 1.5, color: '#ffd166' });
        this.movingBarriers.push({ x: 350, y: 420, w: 24, h: 110, baseY: 360, amp: 135, speed: -1.5, color: '#ffd166' });
        this.rotators.push({ x: 840, y: 470, r: 58, angle: 0, speed: 1.7 });
        this.bossHudEl.classList.add('hidden');
        this.audio.startMusic(112, (idx) => this.onBeat(idx));
      }

      this.showScreen(null);
      this.hudEl.classList.remove('hidden');
      this.beatBarEl.classList.remove('hidden');
      this.updateHUD();
    }

    onBeat(idx) {
      this.beatPulse = 1;
      this.beatCount++;
      this.beatDots.forEach((d, i) => d.classList.toggle('active', i === idx % 4));

      if (this.mode !== 'playing') return;

      // Hide tutorial banner after 8 beats
      if (this.beatCount === 9) this.tutorialEl.classList.add('hidden');

      if (this.level === 1) {
        // Level 1: Introductory single-lane patterns, completes after 28 beats (~18s+ of clear notes)
        if (this.beatCount <= 28) {
          if (this.beatCount % 2 === 1 || this.beatCount > 16) {
            const types = this.beatCount < 10 ? ['heavy'] : this.beatCount < 18 ? ['heavy', 'fast'] : ['fast', 'zigzag', 'heavy'];
            const type = types[this.beatCount % types.length];
            this.spawnAttack(W + 30, this.beatCount % 4 === 0 ? 310 : 412, type);
          }
        } else if (this.attacks.length === 0) {
          this.handleVictory();
        }
      } else {
        // Level 2: Dual lanes + hazards -> Boss at beat 20
        if (!this.boss && this.beatCount === 18) {
          this.spawnBoss();
        }

        if (!this.boss) {
          if (this.beatCount % 2 === 1) {
            const fromRight = this.beatCount % 4 === 1;
            const types = ['fast', 'zigzag', 'bounce', 'wave', 'heavy'];
            const type = types[this.beatCount % types.length];
            this.spawnAttack(fromRight ? W + 30 : -30, fromRight ? rand(300, 480) : rand(300, 480), type);
          }
          if (this.beatCount % 6 === 0) {
            this.dangerZones.push({ x: rand(440, 840), y: rand(270, 500), r: 62, timer: 2.2, active: false });
          }
        } else if (this.boss.hp > 0) {
          // Boss rhythmic attack sequences with short recovery windows
          const phase = this.beatCount % 8;
          if (phase < 5) {
            const type = ['fast', 'zigzag', 'wave', 'heavy', 'bounce'][phase];
            this.spawnAttack(this.boss.x - 40, this.boss.y + rand(-60, 60), type, true);
            if (phase === 2) {
              this.spawnAttack(-30, rand(320, 470), 'fast');
            }
          }
        }
      }
    }

    spawnBoss() {
      this.audio.playBossWarn();
      this.boss = {
        x: W - 180,
        y: 390,
        r: 72,
        hp: 16,
        maxHp: 16,
        phase: 0,
        hitFlash: 0,
      };
      this.bossHudEl.classList.remove('hidden');
      this.bossFillEl.style.width = '100%';
      this.fx.text(W / 2, 230, 'WARNING: MAESTRO DISSONANCE!', '#ff5c77', 34);
    }

    spawnAttack(x, y, type = 'fast', fromBoss = false) {
      const cfg = {
        fast: { r: 18, speed: 340, color: '#ffd166', glyph: '♪', dmg: 12 },
        heavy: { r: 28, speed: 225, color: '#6c5ce7', glyph: '𝄢', dmg: 18 },
        zigzag: { r: 20, speed: 270, color: '#e056fd', glyph: '♫', dmg: 14 },
        bounce: { r: 21, speed: 285, color: '#2ec4b6', glyph: '♬', dmg: 14 },
        wave: { r: 24, speed: 250, color: '#4cc9f0', glyph: '◎', dmg: 16 },
      }[type];

      const angle = Math.atan2(this.musician.y - y, this.musician.x - x);
      this.attacks.push({
        type,
        x,
        y,
        vx: Math.cos(angle) * cfg.speed,
        vy: Math.sin(angle) * cfg.speed,
        r: cfg.r,
        speed: cfg.speed,
        color: cfg.color,
        glyph: cfg.glyph,
        dmg: cfg.dmg,
        phase: rand(0, Math.PI * 2),
        fromBoss,
        bounced: false,
      });
      this.audio.playAttackSpawn();
    }

    performBlockAction() {
      if (!this.musician.activateShield()) return;
      this.audio.playShield();
      this.fx.ring(this.musician.x, this.musician.y, '#4cc9f0', this.musician.shieldRadius + 16, 0.25, 4);

      let blockedAny = false;
      for (let i = this.attacks.length - 1; i >= 0; i--) {
        const a = this.attacks[i];
        const d = dist(a.x, a.y, this.musician.x, this.musician.y);
        // Forgiving timing windows for Easy feel
        if (d <= this.musician.shieldRadius + 68) {
          blockedAny = true;
          const isPerfect = Math.abs(d - this.musician.shieldRadius) <= 38;
          if (isPerfect) {
            this.perfects++;
            const pts = 150 * this.combo;
            this.score += pts;
            this.audio.playPerfect();
            this.fx.text(a.x, a.y - 26, `PERFECT! +${pts}`, '#ffd166', 26);
          } else {
            this.goods++;
            const pts = 90 * this.combo;
            this.score += pts;
            this.audio.playGood();
            this.fx.text(a.x, a.y - 22, `GOOD +${pts}`, '#4cc9f0', 22);
          }
          this.combo = Math.min(8, this.combo + 1);
          this.maxCombo = Math.max(this.maxCombo, this.combo);
          this.scoreChipEl.classList.add('pop');
          setTimeout(() => this.scoreChipEl.classList.remove('pop'), 140);

          this.fx.burst(a.x, a.y, a.color, isPerfect ? 18 : 11, 220);
          this.fx.ring(a.x, a.y, isPerfect ? '#ffd166' : '#4cc9f0', 76, 0.3, 4);

          if (this.boss && a.fromBoss) {
            this.boss.hp = Math.max(0, this.boss.hp - 1);
            this.boss.hitFlash = 1;
            this.bossFillEl.style.width = `${(this.boss.hp / this.boss.maxHp) * 100}%`;
            if (this.boss.hp <= 0) {
              this.fx.burst(this.boss.x, this.boss.y, '#ffd166', 40, 320);
              this.attacks.splice(i, 1);
              this.handleVictory();
              return;
            }
          }
          this.attacks.splice(i, 1);
        }
      }

      if (blockedAny) this.updateHUD();
    }

    damageMusician(amount, x, y) {
      if (this.musician.invuln > 0) return;
      this.hp = Math.max(0, this.hp - amount);
      this.misses++;
      this.combo = 1;
      this.musician.triggerHit();
      this.shake = 12;
      this.audio.playMiss();
      this.fx.text(x, y - 24, `MISS -${amount}`, '#ff5c77', 24);
      this.fx.burst(x, y, '#ff5c77', 12, 180);
      this.updateHUD();
      if (this.hp <= 0) {
        this.handleLose();
      }
    }

    getAccuracy() {
      const total = this.perfects + this.goods + this.misses;
      if (total === 0) return 100;
      return Math.round(((this.perfects + this.goods * 0.75) / total) * 100);
    }

    getGrade(acc) {
      if (acc >= 92) return { g: 'S', label: 'VIRTUOSO' };
      if (acc >= 80) return { g: 'A', label: 'HEADLINER' };
      if (acc >= 65) return { g: 'B', label: 'GROOVE' };
      return { g: 'C', label: 'ENCORE' };
    }

    handleVictory() {
      this.mode = 'victory';
      this.audio.stopMusic();
      this.audio.playVictory();
      this.musician.triggerVictory();
      const acc = this.getAccuracy();
      const grade = this.getGrade(acc);
      this.save.recordWin(this.level, this.score, acc, this.maxCombo);

      document.getElementById('vic-grade').textContent = grade.g;
      document.getElementById('vic-title').textContent = this.level === 1 ? 'STAGE 1 CLEAR!' : 'GRAND ENCORE VICTORY!';
      document.getElementById('vic-sub').textContent = this.level === 1 ? 'Level 2 is now unlocked!' : 'You defeated Maestro Dissonance!';
      document.getElementById('vic-score').textContent = this.score.toLocaleString();
      document.getElementById('vic-acc').textContent = `${acc}%`;
      document.getElementById('vic-combo').textContent = `x${this.maxCombo}`;
      document.getElementById('vic-rating').textContent = grade.label;
      document.getElementById('btn-vic-next').style.display = this.level === 1 ? 'inline-block' : 'none';

      this.hudEl.classList.add('hidden');
      this.beatBarEl.classList.add('hidden');
      this.tutorialEl.classList.add('hidden');
      this.showScreen('victory');
    }

    handleLose() {
      this.mode = 'lose';
      this.audio.stopMusic();
      this.audio.playLose();
      const acc = this.getAccuracy();
      const grade = this.getGrade(acc);

      document.getElementById('lose-score').textContent = this.score.toLocaleString();
      document.getElementById('lose-acc').textContent = `${acc}%`;
      document.getElementById('lose-combo').textContent = `x${this.maxCombo}`;
      document.getElementById('lose-rating').textContent = grade.label;

      this.hudEl.classList.add('hidden');
      this.beatBarEl.classList.add('hidden');
      this.tutorialEl.classList.add('hidden');
      this.showScreen('lose');
    }

    updateHUD() {
      const pct = (this.hp / this.maxHp) * 100;
      this.hpFillEl.style.width = `${pct}%`;
      this.hpFillEl.className = 'health-fill' + (pct <= 30 ? ' danger' : pct <= 60 ? ' warn' : '');
      this.hpTextEl.textContent = `${this.hp} / ${this.maxHp}`;
      this.shieldTextEl.textContent = this.musician.shieldActive ? 'ACTIVE' : 'READY';
      this.scoreEl.textContent = this.score.toLocaleString();
      this.comboEl.textContent = `x${this.combo}`;
      this.comboChipEl.classList.toggle('hot', this.combo >= 4);
      this.accEl.textContent = `${this.getAccuracy()}%`;
      const m = String(Math.floor(this.elapsed / 60)).padStart(2, '0');
      const s = String(Math.floor(this.elapsed % 60)).padStart(2, '0');
      this.timerEl.textContent = `${m}:${s}`;
    }

    update(dt) {
      this.time += dt;
      this.beatPulse = Math.max(0, this.beatPulse - dt * 3.6);
      this.shake = Math.max(0, this.shake - dt * 34);
      this.audio.update(dt);
      this.fx.update(dt);

      if (this.mode !== 'playing') return;

      this.elapsed += dt;
      this.musician.update(dt);

      // Update moving barriers & rotators
      for (const mb of this.movingBarriers) {
        mb.y = mb.baseY + Math.sin(this.time * mb.speed) * mb.amp - mb.h / 2;
      }
      for (const rot of this.rotators) {
        rot.angle += rot.speed * dt;
      }
      for (let i = this.dangerZones.length - 1; i >= 0; i--) {
        const dz = this.dangerZones[i];
        dz.timer -= dt;
        if (dz.timer <= 0.7) dz.active = true;
        if (dz.timer <= 0) this.dangerZones.splice(i, 1);
      }

      if (this.boss) {
        this.boss.y = 390 + Math.sin(this.time * 1.4) * 55;
        this.boss.hitFlash = Math.max(0, this.boss.hitFlash - dt * 5);
      }

      // Update incoming attacks
      for (let i = this.attacks.length - 1; i >= 0; i--) {
        const a = this.attacks[i];
        a.x += a.vx * dt;
        a.y += a.vy * dt;

        if (a.type === 'zigzag') {
          a.y += Math.sin(this.time * 10 + a.phase) * 110 * dt;
        }
        if (a.type === 'bounce' && !a.bounced && (a.y < STAGE_TOP + 34 || a.y > STAGE_BOTTOM - 34)) {
          a.vy *= -1;
          a.bounced = true;
        }

        // Static obstacle gentle deflection in Level 1
        for (const ob of this.staticObstacles) {
          if (a.x > ob.x && a.x < ob.x + ob.w && a.y > ob.y && a.y < ob.y + ob.h) {
            const targetAngle = Math.atan2(this.musician.y - a.y, this.musician.x - a.x);
            a.vx = Math.cos(targetAngle) * a.speed;
            a.vy = Math.sin(targetAngle) * a.speed;
            a.x = ob.x - a.r;
          }
        }

        // Check collision with musician
        if (dist(a.x, a.y, this.musician.x, this.musician.y) <= this.musician.radius + a.r - 4) {
          if (this.musician.shieldActive) {
            this.performBlockAction();
          } else {
            this.damageMusician(a.dmg, a.x, a.y);
            this.attacks.splice(i, 1);
          }
        } else if (a.x < -120 || a.x > W + 120 || a.y < -120 || a.y > H + 120) {
          this.attacks.splice(i, 1);
        }
      }

      this.updateHUD();
    }

    draw() {
      const ctx = this.ctx;
      ctx.save();
      if (this.shake > 0.2) {
        ctx.translate(rand(-this.shake, this.shake), rand(-this.shake, this.shake));
      }

      this.bg.draw(ctx, this.time, this.beatPulse, this.level, Boolean(this.boss));

      // Draw lane guide for Level 1 clarity
      if (this.mode === 'playing' && this.level === 1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.16)';
        ctx.lineWidth = 4;
        ctx.setLineDash([16, 14]);
        ctx.beginPath();
        ctx.moveTo(this.musician.x + 86, this.musician.y);
        ctx.lineTo(W, this.musician.y);
        ctx.stroke();
        ctx.restore();
      }

      // Danger zones (Level 2)
      for (const dz of this.dangerZones) {
        ctx.save();
        ctx.fillStyle = dz.active ? 'rgba(255, 92, 119, 0.28)' : 'rgba(255, 209, 102, 0.12)';
        ctx.strokeStyle = dz.active ? '#ff5c77' : '#ffd166';
        ctx.lineWidth = 3;
        ctx.setLineDash(dz.active ? [] : [8, 6]);
        ctx.beginPath();
        ctx.arc(dz.x, dz.y, dz.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Static obstacles (Level 1)
      for (const ob of this.staticObstacles) {
        ctx.save();
        ctx.fillStyle = 'rgba(76, 201, 240, 0.22)';
        ctx.strokeStyle = ob.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(ob.x, ob.y, ob.w, ob.h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Moving barriers (Level 2)
      for (const mb of this.movingBarriers) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 209, 102, 0.24)';
        ctx.strokeStyle = mb.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(mb.x, mb.y, mb.w, mb.h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Rotating sound-wave hazard (Level 2)
      for (const rot of this.rotators) {
        ctx.save();
        ctx.translate(rot.x, rot.y);
        ctx.rotate(rot.angle);
        ctx.strokeStyle = 'rgba(224, 86, 253, 0.65)';
        ctx.lineWidth = 5;
        for (let k = 0; k < 3; k++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.lineTo(rot.r, 0);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw Boss (Maestro Dissonance)
      if (this.boss) {
        ctx.save();
        ctx.translate(this.boss.x, this.boss.y);
        ctx.fillStyle = this.boss.hitFlash > 0 ? '#ffffff' : '#ff3b6b';
        ctx.strokeStyle = '#0b0e1e';
        ctx.lineWidth = 5;
        ctx.shadowColor = '#ff3b6b';
        ctx.shadowBlur = 26 + this.beatPulse * 14;
        ctx.beginPath();
        ctx.arc(0, 0, this.boss.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.stroke();
        // Crown
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(-36, -64);
        ctx.lineTo(-22, -98);
        ctx.lineTo(0, -76);
        ctx.lineTo(22, -98);
        ctx.lineTo(36, -64);
        ctx.closePath();
        ctx.fill();
        // Boss glyph
        ctx.fillStyle = '#fff8eb';
        ctx.font = '700 68px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('𝄞', 0, 4);
        ctx.restore();
      }

      // Draw Musician
      this.musician.draw(ctx, this.time, this.beatPulse);

      // Draw Attacks
      for (const a of this.attacks) {
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.fillStyle = a.color;
        ctx.strokeStyle = '#0b0e1e';
        ctx.lineWidth = 3;
        ctx.shadowColor = a.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(0, 0, a.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.stroke();
        ctx.fillStyle = '#0b0e1e';
        ctx.font = `800 ${Math.round(a.r * 1.15)}px Fredoka, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(a.glyph, 0, 1);
        ctx.restore();
      }

      this.fx.draw(ctx);
      ctx.restore();
    }

    loop(ts) {
      if (!this.lastFrame) this.lastFrame = ts;
      const dt = Math.min(0.05, (ts - this.lastFrame) / 1000);
      this.lastFrame = ts;
      this.update(dt);
      this.draw();
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new NoteDefenseGame();
  });
})();
