/* ASAS Pulse — animated gradient-wave background (rendered at reduced resolution, upscaled by CSS) */
(() => {
  'use strict';
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const THEMES = [
    { a: '#12c6d4', b: '#1170e0', c: '#5a2bc0', top: '#050a26', bot: '#0d0730' },  // start: cyan / blue
    { a: '#1a7af0', b: '#3b3ad6', c: '#8a2fc0', top: '#060826', bot: '#120632' },  // star 1: indigo
    { a: '#7a2ab8', b: '#c02a8a', c: '#2a52d8', top: '#0a0626', bot: '#1a0632' },  // star 2: violet
    { a: '#d0307a', b: '#7a2ab8', c: '#f0602a', top: '#0e0522', bot: '#200726' },  // star 3: magenta
    { a: '#12c6d4', b: '#c02a8a', c: '#f0602a', top: '#06091f', bot: '#1a0727' },  // crown 1
    { a: '#1170e0', b: '#f0602a', c: '#8a2fc0', top: '#060a22', bot: '#1c0a22' },  // crown 2
    { a: '#12c6d4', b: '#7a2ab8', c: '#f0602a', top: '#070a22', bot: '#180628' }   // crown 3
  ].map(t => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, hex(v)])));

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cv, cx, w = 0, h = 0, t = 0, pulse = 0, flash = 0;
  let cur = JSON.parse(JSON.stringify(THEMES[0])), target = THEMES[0];
  const dots = [];

  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  function resize() {
    const s = window.innerWidth > 900 ? 0.45 : 0.6;
    w = Math.max(160, Math.round(window.innerWidth * s));
    h = Math.max(160, Math.round(window.innerHeight * s));
    cv.width = w; cv.height = h;
  }

  function init(canvas) {
    cv = canvas; cx = cv.getContext('2d', { alpha: false });
    resize(); addEventListener('resize', resize);
    for (let i = 0; i < (reduce ? 20 : 60); i++) dots.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, p: Math.random() * 6.28 });
  }

  function ribbon(k, A, B, C) {
    const amp = h * (0.06 + 0.03 * k), cy = h * (0.25 + 0.17 * k), thick = h * (0.10 + 0.03 * (k % 2));
    const sp = reduce ? 0.15 : 0.45;
    const f1 = (1.6 + k * 0.5) / w, ph = k * 1.9;
    const steps = 64;
    cx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const x = -w * 0.3 + (w * 1.6) * i / steps;
      const y = cy + Math.sin(x * f1 * 6.28 + t * sp + ph) * amp + Math.sin(x * f1 * 2.5 + t * sp * 0.6) * amp * 0.5;
      i ? cx.lineTo(x, y) : cx.moveTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const x = -w * 0.3 + (w * 1.6) * i / steps;
      const base = cy + Math.sin(x * f1 * 6.28 + t * sp + ph) * amp + Math.sin(x * f1 * 2.5 + t * sp * 0.6) * amp * 0.5;
      const y = base + thick * (0.6 + 0.4 * Math.sin(x * f1 * 9 + t * sp * 1.3 + k));
      cx.lineTo(x, y);
    }
    cx.closePath();
    const g = cx.createLinearGradient(-w * 0.3, 0, w * 1.3, 0);
    const al = (0.26 + 0.05 * k) * (1 + pulse * 0.8);
    g.addColorStop(0, rgba(A, 0)); g.addColorStop(0.3, rgba(A, al)); g.addColorStop(0.6, rgba(B, al)); g.addColorStop(0.85, rgba(C, al * 0.8)); g.addColorStop(1, rgba(C, 0));
    cx.fillStyle = g; cx.fill();
  }

  function frame(dt) {
    if (!cx) return;
    t += dt;
    pulse *= Math.pow(0.02, dt); flash *= Math.pow(0.05, dt);
    const k = 1 - Math.pow(0.25, dt);
    for (const key of ['a', 'b', 'c', 'top', 'bot']) for (let i = 0; i < 3; i++) cur[key][i] += (target[key][i] - cur[key][i]) * k;

    // base gradient
    const bg = cx.createLinearGradient(0, 0, w * 0.3, h);
    bg.addColorStop(0, rgba(cur.top, 1)); bg.addColorStop(1, rgba(cur.bot, 1));
    cx.globalCompositeOperation = 'source-over'; cx.fillStyle = bg; cx.fillRect(0, 0, w, h);

    cx.globalCompositeOperation = 'lighter';
    // drifting light orbs (depth)
    const orbs = [[cur.a, 0.18, 0.22, 0.55], [cur.b, 0.82, 0.55, 0.6], [cur.c, 0.35, 0.92, 0.65]];
    orbs.forEach(([c, ox, oy, r], i) => {
      const x = (ox + Math.sin(t * 0.13 + i * 2) * 0.12) * w, y = (oy + Math.cos(t * 0.11 + i) * 0.08) * h;
      const R = r * Math.max(w, h);
      const g = cx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, rgba(c, 0.32 + pulse * 0.2)); g.addColorStop(1, rgba(c, 0));
      cx.fillStyle = g; cx.fillRect(0, 0, w, h);
    });

    // tilted ribbons (smooth color waves)
    cx.save(); cx.translate(w / 2, h / 2); cx.rotate(-0.42); cx.translate(-w / 2, -h / 2);
    ribbon(0, cur.a, cur.b, cur.c); ribbon(1, cur.b, cur.c, cur.a); ribbon(2, cur.c, cur.a, cur.b); ribbon(3, cur.a, cur.c, cur.b);
    cx.restore();

    // diagonal light streaks (echo of the logo art)
    cx.lineWidth = Math.max(1, w / 400);
    for (let i = 0; i < 6; i++) {
      const off = ((i * 0.23 + t * (reduce ? 0.004 : 0.018)) % 1.4) - 0.2;
      const x0 = off * w * 1.4 - h * 0.6;
      const g = cx.createLinearGradient(x0, h, x0 + h, 0);
      const c = i % 2 ? cur.c : cur.a;
      g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.5, rgba(c, 0.16)); g.addColorStop(1, rgba(c, 0));
      cx.strokeStyle = g; cx.beginPath(); cx.moveTo(x0, h); cx.lineTo(x0 + h, 0); cx.stroke();
    }

    // bokeh particles
    for (const d of dots) {
      d.y -= dt * 0.012 * d.z * (reduce ? 0.3 : 1); if (d.y < -0.05) { d.y = 1.05; d.x = Math.random(); }
      const tw = 0.5 + 0.5 * Math.sin(t * 1.7 + d.p);
      const r = (0.6 + d.z * 1.8) * (w / 500 + 0.5);
      cx.fillStyle = rgba([220, 225, 255], 0.12 + tw * 0.35 * d.z);
      cx.beginPath(); cx.arc(d.x * w, d.y * h, r, 0, 6.283); cx.fill();
    }

    if (flash > 0.01) { cx.fillStyle = rgba(cur.b, flash * 0.35); cx.fillRect(0, 0, w, h); }

    // vignette
    cx.globalCompositeOperation = 'source-over';
    const vg = cx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(2,3,12,0.6)');
    cx.fillStyle = vg; cx.fillRect(0, 0, w, h);
  }

  window.BG = {
    init, frame,
    setTheme(i) { target = THEMES[((i % THEMES.length) + THEMES.length) % THEMES.length]; flash = 1; },
    pulse(a = 0.5) { pulse = Math.min(1.2, pulse + a); },
    accent() { return cur; },
    rgba
  };
})();
