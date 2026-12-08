/* ASAS Pulse — procedural instruments and per-style arrangement (WebAudio, original, no samples).
   Each tile carries one composed note (see music.js). Tapping it plays that note and schedules the
   accompaniment for every eighth-note grid point the tile spans, at the scroll speed the player sees,
   so bass, chords and pads stay locked to the tiles. Rewards make no sound at all: visuals only. */
(() => {
  'use strict';
  const midi = m => 440 * Math.pow(2, (m - 69) / 12);
  const STYLE_IDS = ['piano', 'edm', 'cinematic', 'oriental', 'lofi'];
  const MIX = {                // master trim and reverb send per style
    piano: { vol: 0.9, verb: 0.34 }, edm: { vol: 0.72, verb: 0.22 }, cinematic: { vol: 0.8, verb: 0.5 },
    oriental: { vol: 0.85, verb: 0.3 }, lofi: { vol: 0.9, verb: 0.2 }
  };

  let ctx = null, master, dry, verbIn, comp, analyser, enabled = true;
  let padBus, echoIn, echo, echoFb, pianoWave = null, rhodesWave = null;
  let style = 'piano';
  try {
    enabled = localStorage.getItem('asasPulse.sound') !== 'off';
    const s = localStorage.getItem('asasPulse.style'); if (STYLE_IDS.includes(s)) style = s;
  } catch (e) {}

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC({ latencyHint: 'interactive' });
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3.5; comp.attack.value = 0.002; comp.release.value = 0.22;
    master = ctx.createGain(); master.gain.value = enabled ? MIX[style].vol : 0;
    comp.connect(master); master.connect(ctx.destination);
    analyser = ctx.createAnalyser(); analyser.fftSize = 1024; comp.connect(analyser);
    dry = ctx.createGain(); dry.gain.value = 0.8; dry.connect(comp);
    const conv = ctx.createConvolver();
    const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    conv.buffer = ir;
    verbIn = ctx.createGain(); verbIn.gain.value = MIX[style].verb;
    const verbOut = ctx.createGain(); verbOut.gain.value = 0.75;
    verbIn.connect(conv); conv.connect(verbOut); verbOut.connect(comp);
    padBus = ctx.createGain(); padBus.connect(dry);
    const pv = ctx.createGain(); pv.gain.value = 0.9; padBus.connect(pv); pv.connect(verbIn);
    // tempo-synced echo (EDM lead)
    echoIn = ctx.createGain(); echo = ctx.createDelay(2); echo.delayTime.value = 0.3; echoFb = ctx.createGain(); echoFb.gain.value = 0.32;
    const echoLp = ctx.createBiquadFilter(); echoLp.type = 'lowpass'; echoLp.frequency.value = 3200;
    const echoOut = ctx.createGain(); echoOut.gain.value = 0.35;
    echoIn.connect(echo); echo.connect(echoLp); echoLp.connect(echoFb); echoFb.connect(echo); echoLp.connect(echoOut); echoOut.connect(dry);
    const pr = new Float32Array([0, 1, 0.52, 0.3, 0.2, 0.11, 0.07, 0.045, 0.03, 0.02]);
    pianoWave = ctx.createPeriodicWave(pr, new Float32Array(pr.length));
    const rr = new Float32Array([0, 1, 0.18, 0.05, 0.02]);
    rhodesWave = ctx.createPeriodicWave(rr, new Float32Array(rr.length));
  }

  // ---------- scheduling bookkeeping (lets pause cancel notes that have not sounded yet) ----------
  let live = [];
  function track(src, t0) { live.push({ src, t0 }); if (live.length > 400) prune(); }
  function prune() { const now = ctx.currentTime; live = live.filter(x => x.t0 > now - 4); }
  function cancelFuture() {
    if (!ctx) return;
    const now = ctx.currentTime;
    live.forEach(x => { if (x.t0 > now + 0.005) { try { x.src.stop(); } catch (e) {} } });
    live = [];
  }
  function osc(type, f, t0, t1, wave) {
    const o = ctx.createOscillator();
    if (wave) o.setPeriodicWave(wave); else o.type = type;
    o.frequency.value = f; o.start(t0); o.stop(t1); track(o, t0); return o;
  }
  function env(t, peak, a, decayTo, d1, end) {
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    if (d1) g.gain.exponentialRampToValueAtTime(Math.max(peak * decayTo, 0.0001), t + a + d1);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    return g;
  }
  let bus = null;   // when set, a melody voice's dry and reverb paths go through its own gain (voice cap)
  function out(node, wet = 0) {
    node.connect(bus ? bus.dry : dry);
    if (wet) { const g = ctx.createGain(); g.gain.value = wet; node.connect(g); g.connect(bus ? bus.wet : verbIn); }
  }
  function lp(f, q = 0.5) { const x = ctx.createBiquadFilter(); x.type = 'lowpass'; x.frequency.value = f; x.Q.value = q; return x; }

  // ---------- instruments ----------
  function piano(m, t, vel, dur) {
    const f = midi(m); dur = dur || Math.max(0.9, 2.6 - (m - 60) * 0.045);
    const g = env(t, vel, 0.004, 0.32, 0.28, t + dur);
    const fl = lp(Math.min(11000, f * 9), 0.4);
    fl.frequency.setValueAtTime(Math.min(11000, f * 9), t); fl.frequency.exponentialRampToValueAtTime(Math.min(6000, f * 2.6), t + dur * 0.6);
    const a = osc(null, f, t, t + dur + 0.05, pianoWave), b = osc(null, f, t, t + dur + 0.05, pianoWave);
    a.detune.value = -3; b.detune.value = 3;
    const bg = ctx.createGain(); bg.gain.value = 0.5;
    a.connect(fl); b.connect(bg); bg.connect(fl); fl.connect(g); out(g, 1);
    return g;
  }
  function pluck(m, t, vel) {              // EDM: detuned saw pluck into the tempo echo
    const f = midi(m), end = t + 0.42;
    const g = env(t, vel, 0.003, 0.25, 0.12, end);
    const fl = lp(3800, 0.9); fl.frequency.setValueAtTime(3800, t); fl.frequency.exponentialRampToValueAtTime(650, t + 0.22);
    [-11, 11].forEach(dt => { const o = osc('sawtooth', f, t, end + 0.02); o.detune.value = dt; o.connect(fl); });
    const s = osc('triangle', f / 2, t, end + 0.02); const sg = ctx.createGain(); sg.gain.value = 0.3; s.connect(sg); sg.connect(fl);   // smooth sub, no square-wave edges
    fl.connect(g); out(g, 0.5); g.connect(echoIn);
    return g;
  }
  function lead(m, t, vel, dur) {          // cinematic: bowed strings + celesta shimmer
    const f = midi(m); dur = dur || 0.7;
    const g = env(t, vel, 0.018, 0.55, 0.2, t + dur);
    const fl = lp(2600, 0.7);
    [-7, 0, 7].forEach(dt => { const o = osc('sawtooth', f, t, t + dur + 0.05); o.detune.value = dt; o.connect(fl); });
    fl.connect(g); out(g, 1);
    const c = env(t, vel * 0.35, 0.002, 0.2, 0.12, t + 0.6); osc('sine', f * 2, t, t + 0.65).connect(c); out(c, 1);
    return g;
  }
  const ksCache = new Map();
  function ksBuffer(N) {                    // Karplus–Strong plucked string, cached per period
    if (ksCache.has(N)) return ksCache.get(N);
    const sr = ctx.sampleRate, len = Math.floor(sr * 1.4), buf = ctx.createBuffer(1, len, sr), y = buf.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < N; i++) { const r = Math.random() * 2 - 1; prev = prev * 0.7 + r * 0.3; y[i] = prev; }
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < N; i++) y[i] = 0.5 * (y[i] + y[i - 1]);   // soft finger pluck, no pick click
    const damp = 0.4985;
    for (let i = N; i < len; i++) y[i] = damp * (y[i - N] + y[i - N - 1 < 0 ? 0 : i - N - 1]);
    let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(y[i]));
    if (pk > 0) for (let i = 0; i < len; i++) y[i] /= pk;
    ksCache.set(N, buf); return buf;
  }
  function oud(m, t, vel, dur = 1.3) {
    const f = midi(m), sr = ctx.sampleRate, N = Math.max(8, Math.round(sr / f));
    const s = ctx.createBufferSource(); s.buffer = ksBuffer(N);
    s.playbackRate.setValueAtTime(f / (sr / (N + 0.5)) * 1.012, t);           // tiny scoop into the pitch
    s.playbackRate.exponentialRampToValueAtTime(f / (sr / (N + 0.5)), t + 0.05);
    const g = env(t, vel, 0.005, 0.6, 0.15, t + dur);
    const fl = lp(Math.min(4200, f * 8), 0.7);
    s.connect(fl); fl.connect(g); out(g, 0.8);
    s.start(t); s.stop(t + dur + 0.05); track(s, t);
    return g;
  }
  function rhodes(m, t, vel, dur = 1.6) {
    const f = midi(m);
    const g = env(t, vel, 0.006, 0.45, 0.35, t + dur);
    const fl = lp(3200, 0.4);
    osc(null, f, t, t + dur + 0.05, rhodesWave).connect(fl);
    const tine = env(t, vel * 0.22, 0.002, 0.1, 0.18, t + 0.5); osc('sine', f * 7.02, t, t + 0.55).connect(tine); tine.connect(fl);
    const trem = ctx.createGain(); trem.gain.value = 1;
    const lfo = osc('sine', 4.6, t, t + dur + 0.05), lg = ctx.createGain(); lg.gain.value = 0.18; lfo.connect(lg); lg.connect(trem.gain);
    fl.connect(trem); trem.connect(g); out(g, 0.7);
    return g;
  }
  function sustain(kind, m, t, vel) {      // hold notes: returns a voice the game can release
    const f = midi(m), oscs = [], g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    const vib = ctx.createOscillator(); vib.frequency.value = kind === 'ney' ? 5.2 : 5.6;
    const vg = ctx.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * (kind === 'ney' ? 0.007 : 0.004), t + 0.35);
    vib.connect(vg); vib.start(t); oscs.push(vib);
    const add = (type, mul, amp, det = 0, wave) => {
      const o = ctx.createOscillator(); if (wave) o.setPeriodicWave(wave); else o.type = type;
      o.frequency.value = f * mul; o.detune.value = det; vg.connect(o.frequency);
      const a = ctx.createGain(); a.gain.value = amp; o.connect(a); a.connect(fl); o.start(t); oscs.push(o);
    };
    let fl;
    if (kind === 'piano') {
      fl = lp(Math.min(9000, f * 7)); fl.frequency.setValueAtTime(Math.min(9000, f * 7), t); fl.frequency.exponentialRampToValueAtTime(Math.min(5000, f * 2.4), t + 1.5);
      add(null, 1, 1, -3, pianoWave); add(null, 1, 0.5, 3, pianoWave);
      vg.gain.cancelScheduledValues(t); vg.gain.value = 0;
      g.gain.exponentialRampToValueAtTime(vel, t + 0.004); g.gain.exponentialRampToValueAtTime(vel * 0.5, t + 0.4); g.gain.exponentialRampToValueAtTime(vel * 0.22, t + 3);
    } else if (kind === 'supersaw') {
      fl = lp(3800, 1.2);
      [-18, -7, 0, 7, 18].forEach(d => add('sawtooth', 1, 0.22, d)); add('square', 0.5, 0.18);
      g.gain.exponentialRampToValueAtTime(vel, t + 0.01); g.gain.exponentialRampToValueAtTime(vel * 0.7, t + 0.3);
    } else if (kind === 'strings') {
      fl = lp(2200, 0.6);
      [-9, 0, 9].forEach(d => add('sawtooth', 1, 0.3, d)); add('sawtooth', 0.5, 0.15);
      g.gain.exponentialRampToValueAtTime(vel, t + 0.08);
    } else if (kind === 'ney') {
      fl = lp(2400, 0.5);
      add('sine', 1, 0.8); add('triangle', 2, 0.12); add('sine', 3, 0.05);
      g.gain.exponentialRampToValueAtTime(vel, t + 0.06);
    } else {                                 // rhodes
      fl = lp(3000, 0.4);
      add(null, 1, 1, 0, rhodesWave);
      vg.gain.cancelScheduledValues(t); vg.gain.value = 0;
      g.gain.exponentialRampToValueAtTime(vel, t + 0.006); g.gain.exponentialRampToValueAtTime(vel * 0.45, t + 0.5); g.gain.exponentialRampToValueAtTime(vel * 0.2, t + 3);
    }
    fl.connect(g); out(g, 1);
    return { g, oscs };
  }

  // (no percussion: every sound in gameplay is a pitched, in-key note)
  function bassNote(m, t, vel, dur, kind) {
    const f = midi(m), g = env(t, vel, kind === 'upright' ? 0.008 : 0.005, 0.55, 0.08, t + dur);
    const fl = lp(kind === 'saw' ? 900 : 650, kind === 'saw' ? 1.5 : 0.6);
    osc(kind === 'saw' ? 'sawtooth' : 'triangle', f, t, t + dur + 0.02).connect(fl);
    const s = osc('sine', f, t, t + dur + 0.02); const sg = ctx.createGain(); sg.gain.value = 0.9; s.connect(sg); sg.connect(fl);
    fl.connect(g); out(g, 0);
  }

  // ---------- sustained beds ----------
  let pads = [], padKey = '';
  function padTo(notes, t, kind) {
    const key = kind + notes.join(',');
    if (key === padKey) return;
    padKey = key;
    fadePads(t, kind === 'strings' ? 1.4 : 0.9);
    const lvl = kind === 'drone' ? 0.03 : kind === 'strings' ? 0.04 : kind === 'saw' ? 0.028 : 0.022;
    notes.forEach(m => [-7, 7].forEach(det => {
      const o = ctx.createOscillator(); o.type = kind === 'drone' ? 'triangle' : 'sawtooth'; o.frequency.value = midi(m); o.detune.value = det;
      const f = lp(kind === 'saw' ? 1800 : kind === 'drone' ? 900 : 1300, 0.5);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(lvl, t + (kind === 'strings' ? 0.9 : 0.35));
      o.connect(f); f.connect(g); g.connect(padBus); o.start(t);
      pads.push({ o, g });
    }));
  }
  function fadePads(t, rel = 0.6) {
    pads.forEach(v => { try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0.0001, t, rel / 4); v.o.stop(t + rel + 0.2); } catch (e) {} });
    pads = [];
  }

  // ---------- arrangement: what the band plays on each eighth-note grid point ----------
  function accompany(g, t, d) {
    const h = MUSIC.harmonyAt(g), ib = h.inBar, root = h.root, tones = h.tones;
    if (style === 'piano') {
      const low = tones.map(x => x - 12);
      const alb = [low[0], low[2], low[1], low[2]][ib % 4];
      piano(alb, t, 0.11, Math.min(1.4, d * 3));
      if (ib === 0) piano(root - 24, t, 0.2, 2.4);
      if (ib === 0 && h.phraseStart) padKey = '';
    } else if (style === 'edm') {
      if (ib === 0) padTo(tones.map(x => x), t, 'saw');
      if (ib % 2 === 1) bassNote(root - 24, t, 0.32, d * 0.9, 'saw');
    } else if (style === 'cinematic') {
      if (ib === 0) { padTo(tones.map(x => x - 12), t, 'strings'); bassNote(root - 24, t, 0.3, d * 7, 'tri'); }
      lead(ib % 2 ? root - 12 : root - 24, t, 0.06, d * 0.8);                 // low string ostinato
    } else if (style === 'oriental') {
      if (ib === 0) padTo([h.key - 12, h.key - 5], t, 'drone');
      if (ib === 0) oud(root - 12, t, 0.22, 1.2);
      if (ib === 3) oud(tones[2] - 12, t, 0.14, 0.9);
      if (ib === 4) oud(root - 12, t, 0.16, 1.0);
    } else {                                            // lofi
      const sw = ib % 2 ? d * 0.16 : 0;                 // swung offbeats
      if (ib === 0 || ib === 3) tones.slice(1).concat(tones[0] + 12).forEach(n => rhodes(n - 12, t + sw, 0.06, d * 3));
      if (ib === 0) bassNote(root - 24, t, 0.36, d * 1.8, 'upright');
      if (ib === 3) bassNote(tones[2] - 24, t + sw, 0.26, d * 0.9, 'upright');
      if (ib === 4) bassNote(root - 12, t, 0.28, d * 1.4, 'upright');
      if (ib === 6) bassNote(tones[2] - 24, t, 0.24, d * 1.4, 'upright');   // chord fifth, never a chromatic passing tone
    }
  }
  /* The band runs on the scroll clock, one row ahead of the player.
     lead = seconds from now until this tile reaches the hit line (negative when tapped late).
     Each tap schedules every eighth-note grid point up to one row past the tapped tile, at the exact
     moment the scroll brings it to the hit line, so bass, chords and pads never wobble with finger timing.
     If the next tile is missed the run stops and quiet() cancels whatever has not sounded yet. */
  let schedThrough = null;
  function schedule(ev, speed, lead = 0) {
    const now = ctx.currentTime, sp = Math.max(0.5, speed || 2.3), d = 1 / sp;
    const base = now + Math.max(-0.4, Math.min(0.4, lead || 0));
    if (style === 'edm') echo.delayTime.setTargetAtTime(Math.min(1.9, d * 3), now, 0.05);
    let g = Math.ceil(ev.pos - 1e-6);
    if (schedThrough !== null && schedThrough >= g - 2) g = Math.max(g, schedThrough + 1);
    const last = Math.ceil(ev.pos + ev.len + 1 - 1e-6) - 1;
    for (; g <= last; g++) {
      const t = Math.max(now, base + (g - ev.pos) * d);
      accompany(g, t, d);
      /*@dev*/ if (window.__beatLog) window.__beatLog.push([g, t, ev.pos, now]); /*@enddev*/
      schedThrough = g;
    }
  }
  /* At top speed many notes overlap; keep the newest few and let older ones fade out smoothly
     (a 40 ms fade, never a hard cut) so the mix stays clean and nothing pops. */
  const MAX_VOICES = 8;
  let voices = [];
  function melody(m, t, vel) {
    const vg = ctx.createGain(); vg.connect(dry);
    const wg = ctx.createGain(); wg.connect(verbIn);
    vg.gain.setValueAtTime(1, t); wg.gain.setValueAtTime(1, t);
    bus = { dry: vg, wet: wg };
    let g;
    try {
      g = style === 'piano' ? piano(m, t, vel) : style === 'edm' ? pluck(m, t, vel * 0.8)
        : style === 'cinematic' ? lead(m, t, vel * 0.7, 0.9) : style === 'oriental' ? oud(m, t, vel * 1.1) : rhodes(m, t, vel * 0.9);
    } finally { bus = null; }
    voices.push({ vg, wg, t });
    voices = voices.filter(v => v.t > t - 3);
    while (voices.length > MAX_VOICES) { const v = voices.shift(); v.vg.gain.setTargetAtTime(0, t, 0.012); v.wg.gain.setTargetAtTime(0, t, 0.05); }
    return g;
  }
  const HOLD_KIND = { piano: 'piano', edm: 'supersaw', cinematic: 'strings', oriental: 'ney', lofi: 'rhodes' };

  const API = {
    styles: STYLE_IDS,
    get style() { return style; },
    setStyle(id) {
      if (!STYLE_IDS.includes(id)) return;
      style = id; try { localStorage.setItem('asasPulse.style', id); } catch (e) {}
      if (ctx) { master.gain.setTargetAtTime(enabled ? MIX[style].vol : 0, ctx.currentTime, 0.05); verbIn.gain.setTargetAtTime(MIX[style].verb, ctx.currentTime, 0.05); }
    },
    get enabled() { return enabled; },
    init,
    setEnabled(on) {
      enabled = on; try { localStorage.setItem('asasPulse.sound', on ? 'on' : 'off'); } catch (e) {}
      if (master) master.gain.setTargetAtTime(on ? MIX[style].vol : 0, ctx.currentTime, 0.05);
    },
    /** New run: silence everything still ringing from the last one. */
    reset() { API.quiet(); },
    /** Pause / menus / failure: stop beds and anything scheduled but not yet sounding. */
    quiet() { schedThrough = null; if (!ctx) return; cancelFuture(); fadePads(ctx.currentTime, 0.5); padKey = ''; },
    get state() { return ctx ? ctx.state : 'none'; },
    level() {
      if (!analyser) return 0;
      const d = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(d);
      let s = 0; for (const v of d) s += v * v; return Math.sqrt(s / d.length);
    },
    /** Tap on a tile: its own note now, the band for the grid points it covers. */
    tile(ev, speed, vel = 0.55, lead = 0) {
      if (!ctx || !enabled || !ev) return;
      if (ctx.state !== 'running') ctx.resume();
      melody(ev.m, ctx.currentTime, vel);
      schedule(ev, speed, lead);
    },
    /** Second tile of a chord: the harmony note only. */
    harmony(ev, vel = 0.4) { if (ctx && enabled && ev && ev.m2) melody(ev.m2, ctx.currentTime, vel); },
    holdStart(ev, speed, lead = 0) {
      if (!ctx || !enabled || !ev) return null;
      const v = sustain(HOLD_KIND[style], ev.m, ctx.currentTime, style === 'edm' ? 0.22 : 0.32);
      schedule(ev, speed, lead);
      return v;
    },
    holdStop(v, complete) {
      if (!v || !ctx) return;
      const t = ctx.currentTime, rel = complete ? 0.5 : 0.18;
      v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(Math.max(v.g.gain.value, 0.0001), t);
      v.g.gain.exponentialRampToValueAtTime(0.0001, t + rel);
      v.oscs.forEach(o => { try { o.stop(t + rel + 0.05); } catch (e) {} });
    },
    miss() {
      if (!ctx || !enabled) return;
      API.quiet();
      const t = ctx.currentTime;
      [110, 116.5, 164].forEach(fr => {
        const o = osc('sawtooth', fr, t, t + 0.85); o.frequency.setValueAtTime(fr, t); o.frequency.exponentialRampToValueAtTime(fr * 0.5, t + 0.7);
        const f = lp(2400); f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(200, t + 0.7);
        const g = env(t, 0.14, 0.003, 0, 0, t + 0.8); o.connect(f); f.connect(g); out(g, 0.6);
      });
    },
    /*@dev*/ __wave() { if (!analyser) return null; const d = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(d); return d; }, /*@enddev*/
    click() { if (ctx && enabled) { const t = ctx.currentTime, g = env(t, 0.08, 0.002, 0, 0, t + 0.08); osc('sine', 1320, t, t + 0.1).connect(g); out(g, 0); } },
    tick() {}                                                   // countdown is visual only
  };
  window.SFX = API;
})();
