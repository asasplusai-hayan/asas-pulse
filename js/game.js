/* ASAS Pulse — core game (endless) */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const cvs = $('#game'), ctx = cvs.getContext('2d');
  const stageEl = $('#stage');
  const params = new URLSearchParams(location.search);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t_ = (k, v) => I18N.t(k, v);
  const FONT = '"Cairo", "Segoe UI", Tahoma, system-ui, sans-serif';
  let BOT = false;
  /*@dev*/ BOT = params.has('bot'); /*@enddev*/

  // ---------- Tuning ----------
  const LANES = 4, ROWS = 4;
  const MILESTONES = [
    { at: 40, kind: 'star', n: 1 }, { at: 95, kind: 'star', n: 2 }, { at: 160, kind: 'star', n: 3 },
    { at: 235, kind: 'crown', n: 1 }, { at: 320, kind: 'crown', n: 2 }, { at: 420, kind: 'crown', n: 3 }
  ];
  const LAST_AT = MILESTONES[MILESTONES.length - 1].at;
  const LEVEL_STEP = 100;                                     // tiles per level after the third crown, forever
  const SPEEDS = [2.3, 2.75, 3.15, 3.55, 3.95, 4.35, 4.75];   // rows per second per stage
  const VMAX = 7.0;                                           // speed approaches this asymptotically, never exceeds it
  const MAX_TAP_RATE = 9.5;                                   // fairness cap on required taps per second in bursts
  const PASS_GRACE = 0.22;
  const POINTS = { PERFECT: 3, GREAT: 2, GOOD: 1 };

  /** Hits needed to reach stage s+1. Stages 0..5 are stars/crowns, then levels every LEVEL_STEP tiles without end. */
  const thresholdFor = s => s < MILESTONES.length ? MILESTONES[s].at : LAST_AT + (s - MILESTONES.length + 1) * LEVEL_STEP;
  function speedFor(s, h) {
    if (s < MILESTONES.length) return SPEEDS[s];
    return VMAX - (VMAX - SPEEDS[SPEEDS.length - 1]) * Math.exp(-(h - LAST_AT) / 1400);
  }
  function knobs(L) {
    return {
      hold: L < 1 ? 0.05 : Math.min(0.16, 0.09 + 0.012 * L),
      dbl: L < 2 ? 0 : Math.min(0.15, 0.05 + 0.015 * (L - 2)),
      burst: L < 3 ? 0 : Math.min(0.12, 0.05 + 0.012 * (L - 3)),
      pattern: L < 1 ? 0 : Math.min(0.24, 0.08 + 0.02 * L)
    };
  }

  // ---------- State ----------
  let W = 0, H = 0, RH = 0, LW = 0, dpr = 1;
  let state = 'menu', prevState = null;
  let tiles = [], nextRow = 1, lastLane = -1, cam = 0, v = 0, vt = SPEEDS[0], queue = [], calm = 0;
  let score = 0, shownScore = 0, scoreBump = 0, hits = 0, stage = 0, combo = 0, maxCombo = 0, perfects = 0;
  let shield = 0, shieldPending = false, rowsSinceShield = 0, reviveUsed = false;
  let failT = 0, failInfo = null, camTarget = 0, shake = 0, failFlash = null;
  let cdT = 0, cdShown = 0, reviveT = 0, countdownNext = 'play';
  let judge = null, banner = null, sweep = -1, time = 0;
  const particles = [], rings = [], floaters = [];
  const holds = new Map();
  let best = 0;
  try { best = +localStorage.getItem('asasPulse.best') || 0; } catch (e) {}
  let rec = null; // tap recorder (tests)

  // ---------- Assets ----------
  const logo = new Image();
  logo.src = 'assets/asas-logo.png';
  let LOGO_AR = 290 / 990, tileSprite = null;
  logo.onload = () => { LOGO_AR = logo.naturalHeight / logo.naturalWidth; buildSprites(); };

  // ---------- Layout ----------
  function resize() {
    const r = stageEl.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    cvs.width = Math.max(1, Math.round(W * dpr)); cvs.height = Math.max(1, Math.round(H * dpr));
    LW = W / LANES; RH = H / ROWS;
    buildSprites();
  }

  function rr(c, x, y, w, h, r) {
    w = Math.max(0, w); h = Math.max(0, h);
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  /** Dark glass tile body that replaces the classic black square. */
  function drawBody(c, x, y, w, h) {
    const gap = 1.5, rad = Math.min(10, w * 0.09);
    x += gap; y += gap; w -= gap * 2; h -= gap * 2;
    if (w <= 0 || h <= 0) return;
    rr(c, x, y, w, h, rad);
    const g = c.createLinearGradient(x, y, x + w * 0.7, y + h);
    g.addColorStop(0, '#10255c'); g.addColorStop(0.42, '#090b26'); g.addColorStop(1, '#2a0f40');
    c.fillStyle = g; c.fill();
    c.save(); c.clip();
    const cx = x + w / 2, cy = y + h - Math.min(h, RH) / 2;
    const rg = c.createRadialGradient(cx, cy, 0, cx, cy, w * 0.85);
    rg.addColorStop(0, 'rgba(70,90,255,0.22)'); rg.addColorStop(1, 'rgba(70,90,255,0)');
    c.fillStyle = rg; c.fillRect(x, y, w, h);
    const sh = c.createLinearGradient(x, y, x + w * 0.5, y + h * 0.45);
    sh.addColorStop(0, 'rgba(255,255,255,0.10)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sh; c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(120,140,255,0.06)'; c.lineWidth = 1;
    for (let i = -h; i < w; i += 18) { c.beginPath(); c.moveTo(x + i, y + h); c.lineTo(x + i + h, y); c.stroke(); }
    c.restore();
    rr(c, x + 0.75, y + 0.75, w - 1.5, h - 1.5, rad);
    const bd = c.createLinearGradient(x, y, x + w, y + h);
    bd.addColorStop(0, 'rgba(18,198,212,0.85)'); bd.addColorStop(0.4, 'rgba(17,112,224,0.6)');
    bd.addColorStop(0.7, 'rgba(122,42,184,0.7)'); bd.addColorStop(1, 'rgba(240,96,42,0.8)');
    c.strokeStyle = bd; c.lineWidth = 1.5; c.stroke();
  }

  /** The original ASAS logo, centred, proportions preserved. */
  function drawLogo(c, cx, cy, w, glow = true, maxH = Infinity) {
    if (!logo.complete || !logo.naturalWidth) return;
    let lw = w * 0.8, lh = lw * LOGO_AR;
    if (lh > maxH) { lh = maxH; lw = lh / LOGO_AR; }
    if (glow) { c.save(); c.shadowColor = 'rgba(80,110,255,0.75)'; c.shadowBlur = 14; }
    c.drawImage(logo, cx - lw / 2, cy - lh / 2, lw, lh);
    if (glow) c.restore();
  }

  function buildSprites() {
    if (!LW || !RH) return;
    tileSprite = document.createElement('canvas');
    tileSprite.width = Math.ceil(LW * dpr); tileSprite.height = Math.ceil(RH * dpr);
    const c = tileSprite.getContext('2d');
    c.scale(dpr, dpr);
    drawBody(c, 0, 0, LW, RH);
    drawLogo(c, LW / 2, RH / 2, LW);
  }

  // ---------- Helpers ----------
  const yOf = p => H - (p - cam) * RH;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const rand = n => (Math.random() * n) | 0;

  function pickLane(exclude = -1) {
    let l = 0;
    for (let k = 0; k < 10; k++) {
      l = rand(LANES);
      if (l === exclude) continue;
      if (l === lastLane && Math.random() < 0.8) continue;
      break;
    }
    if (l === exclude) l = (exclude + 1 + rand(LANES - 1)) % LANES;
    lastLane = l;
    return l;
  }

  // ---------- Chart generator (patterns grow with the level) ----------
  function chooseSub() {
    for (const s of [0.5, 0.75]) if (vt / s <= MAX_TAP_RATE) return s;
    return 0;
  }
  function enqueue(L) {
    if (calm > 0) { calm--; queue.push({ lanes: [pickLane()], len: 1 }); return; }
    const k = knobs(L), r = Math.random();
    let acc = k.hold;
    if (r < acc && nextRow > 6) { queue.push({ lanes: [pickLane()], len: Math.random() < 0.6 ? 2 : 3, kind: 'hold' }); return; }
    acc += k.dbl;
    if (r < acc) { const a = pickLane(), b = pickLane(a); lastLane = Math.random() < 0.5 ? a : b; queue.push({ lanes: [a, b], len: 1 }); return; }
    acc += k.burst;
    if (r < acc) {
      const sub = chooseSub();
      if (sub) {                                  // quick run of shorter notes: rhythm complexity, never the same lane twice
        let n = 4 + rand(Math.min(5, L));
        n = sub === 0.5 ? n + (n & 1) : n < 6 ? 4 : 8;   // whole runs end on the eighth-note grid, so the bar never drifts
        let l = lastLane < 0 ? rand(LANES) : lastLane;
        for (let i = 0; i < n; i++) { l = (l + 1 + rand(LANES - 1)) % LANES; queue.push({ lanes: [l], len: sub }); }
        lastLane = l;
        queue.push({ lanes: [pickLane(l)], len: 1 });
        return;
      }
    }
    acc += k.pattern;
    if (r < acc) {
      const kind = rand(L >= 4 ? 3 : 2);
      const n = 4 + rand(Math.min(5, 1 + L));
      if (kind === 0) {                           // staircase
        let l = rand(LANES), d = Math.random() < 0.5 ? 1 : -1;
        for (let i = 0; i < n; i++) { queue.push({ lanes: [l], len: 1 }); if (l + d < 0 || l + d >= LANES) d = -d; l += d; }
        lastLane = l - d;
      } else if (kind === 1) {                    // split: alternate left and right halves
        let side = rand(2);
        for (let i = 0; i < n; i++) { const l = side * 2 + rand(2); queue.push({ lanes: [l], len: 1 }); lastLane = l; side ^= 1; }
      } else {                                    // trill between two lanes
        const a = rand(LANES); let b = (a + 1 + rand(LANES - 1)) % LANES;
        for (let i = 0; i < n; i++) queue.push({ lanes: [i % 2 ? b : a], len: 1 });
        lastLane = (n - 1) % 2 ? b : a;
      }
      return;
    }
    queue.push({ lanes: [pickLane()], len: 1 });
  }

  function genRow() {
    if (!queue.length) enqueue(stage);
    const spec = queue.shift();
    rowsSinceShield++;
    const ev = MUSIC.compose(nextRow - 1, spec.len, spec.lanes.length > 1, spec.kind === 'hold');   // this tile's own note
    if (spec.kind === 'hold') {
      tiles.push({ i: nextRow, len: spec.len, lane: spec.lanes[0], kind: 'hold', hit: false, ev });
    } else if (spec.lanes.length > 1) {
      const a = { i: nextRow, len: spec.len, lane: spec.lanes[0], kind: 'tap', hit: false, dbl: true, ev };
      const b = { i: nextRow, len: spec.len, lane: spec.lanes[1], kind: 'tap', hit: false, dbl: true, ev };
      a.mate = b; b.mate = a;
      tiles.push(a, b);
    } else {
      const tl = { i: nextRow, len: spec.len, lane: spec.lanes[0], kind: 'tap', hit: false, ev };
      if (spec.len === 1 && shieldPending && rowsSinceShield > 6) { tl.shield = true; shieldPending = false; rowsSinceShield = 0; }
      tiles.push(tl);
    }
    nextRow += spec.len;
  }
  function genUntil(p) { while (nextRow < p) genRow(); }

  // ---------- Run lifecycle ----------
  function newRun() {
    tiles = []; queue = []; calm = 6; nextRow = 1; lastLane = -1; cam = 0; v = 0; vt = SPEEDS[0];
    score = 0; shownScore = 0; hits = 0; stage = 0; combo = 0; maxCombo = 0; perfects = 0;
    shield = 0; shieldPending = true; rowsSinceShield = -18; reviveUsed = false;
    judge = null; banner = null; sweep = -1; failInfo = null; failFlash = null; shake = 0;
    particles.length = 0; rings.length = 0; floaters.length = 0;
    holds.forEach(t => SFX.holdStop(t.voice, false)); holds.clear();
    SFX.reset();
    MUSIC.reset(SFX.style); MUSIC.seed((Math.random() * 4294967296) >>> 0);
    const lane = 1 + rand(2);
    tiles.push({ i: 1, len: 1, lane, kind: 'start', hit: false, ev: MUSIC.compose(0, 1, false, false) });
    nextRow = 2; lastLane = lane;
    genUntil(ROWS + 4);
    BG.setTheme(0);
    updateShieldBadge();
    state = 'ready';
    show(null);
    $('#hud').hidden = false;
  }

  function startPlaying() { state = 'play'; v = SPEEDS[0] * 0.8; vt = SPEEDS[0]; }

  function transposeFor(s) { return s < 4 ? 0 : s < 6 ? 2 : s === 6 ? 5 : [5, 7, 3, 8, 5][(s - 7) % 5]; }

  function checkStage() {
    while (hits >= thresholdFor(stage)) {
      const m = MILESTONES[stage];
      stage++;
      BG.setTheme(stage); BG.pulse(1);
      banner = m ? { kind: m.kind, n: m.n, t: 0 } : { kind: 'level', n: stage + 1, t: 0 };
      sweep = 0;
      if (shield < 3) shieldPending = true;
      queue = []; calm = 4;                        // short breather while the new speed settles
      MUSIC.setTranspose(transposeFor(stage));   // key change lands on the next phrase; the level-up itself is silent
      burst(W / 2, H * 0.36, 46, true);
    }
    vt = speedFor(stage, hits);
  }

  // ---------- Input ----------
  const laneAt = x => clamp(Math.floor(x / LW), 0, LANES - 1);

  function press(lane, y, id) {
    SFX.init();
    if (state === 'ready') {
      const st = tiles.find(t => t.kind === 'start');
      if (st && lane === st.lane && (y === undefined || (y <= yOf(st.i) + RH * 0.6 && y >= yOf(st.i + 1) - RH * 0.6))) {
        startPlaying(); hitTile(st, id, y);
      }
      return;
    }
    if (state !== 'play') return;
    let bestT = null;
    for (const t of tiles) {
      if (t.hit || t.lane !== lane) continue;
      const yb = yOf(t.i), yt = yOf(t.i + t.len);
      if (yb < RH * 0.12 || yt > H) continue;
      const tolB = RH * Math.min(0.6, 0.6 * t.len + 0.15), tolT = RH * Math.min(0.4, 0.4 * t.len);
      if (y === undefined || (y <= yb + tolB && y >= yt - tolT)) {
        if (!bestT || t.i < bestT.i) bestT = t;
      }
    }
    if (bestT) return hitTile(bestT, id, y);
    if (y !== undefined && tiles.some(t => t.hit && t.lane === lane && y <= yOf(t.i) + RH * 0.35 && y >= yOf(t.i + t.len) - RH * 0.35)) return;
    if (y === undefined && tiles.some(t => t.hit && t.lane === lane && yOf(t.i) > H * 0.4 && yOf(t.i + t.len) < H)) return;
    miss({ lane, y: y === undefined ? H - RH * 0.6 : y }, 'wrong');
  }

  function release(id) {
    const t = holds.get(id);
    if (!t) return;
    holds.delete(id);
    if (t.holding) { t.holding = false; t.done = true; t.doneAt = time; SFX.holdStop(t.voice, false); }
  }

  function hitTile(t, id, y) {
    t.hit = true; t.hitAt = time;
    const cx = t.lane * LW + LW / 2;
    const yb = yOf(t.i);
    const py = y === undefined ? Math.min(yb - RH * 0.5 * Math.min(1, t.len), H - 30) : y;
    if (t.kind === 'start') {
      SFX.tile(t.ev, v, 0.6);
      burst(cx, yb - RH / 2, 22); rings.push({ x: cx, y: yb - RH / 2, t: 0 });
      BG.pulse(0.5);
      return;
    }
    if (rec) rec.push([time, t.i, vt]);
    const d = (yb - H * 0.86) / RH;
    const j = d > -0.8 ? 'PERFECT' : d > -1.55 ? 'GREAT' : 'GOOD';
    if (j === 'PERFECT') perfects++;
    hits++; combo++; maxCombo = Math.max(maxCombo, combo);
    addScore(POINTS[j]);
    setJudge(j);
    if (combo % 50 === 0) { addScore(10); floaters.push({ x: W / 2, y: H * 0.42, text: t_('combo', { n: combo }), t: 0, big: true }); }

    if (t.dbl && t.mate && t.mate.hit && t.mate.hitAt > time - 1) SFX.harmony(t.ev);
    else if (t.kind === 'hold') { t.voice = SFX.holdStart(t.ev, v, leadOf(t)); t.holding = true; t.holdPts = 0; holds.set(id, t); }
    else SFX.tile(t.ev, v, 0.5 + (j === 'PERFECT' ? 0.08 : 0), leadOf(t));

    if (t.shield) {
      shield = Math.min(3, shield + 1); updateShieldBadge();
      floaters.push({ x: cx, y: py - 30, text: t_('shieldPlus'), t: 0, color: '#7ff0ff' });
      burst(cx, py, 26, false, ['#7ff0ff', '#12c6d4', '#ffffff']);
    }
    burst(cx, clamp(py, RH * 0.3, H - 20), reduceMotion ? 8 : 16);
    rings.push({ x: cx, y: clamp(py, RH * 0.3, H - 20), t: 0 });
    BG.pulse(0.35);
    checkStage();
  }

  /** Seconds until tile t sits on the hit line (the PERFECT centre); the music engine uses it as its beat clock. */
  function leadOf(t) { return ((t.i - cam) - 0.14 * H / RH) / Math.max(0.5, v); }

  function addScore(n) { score += n; scoreBump = 1; }
  function setJudge(key) { judge = { key, t: 0, combo }; }

  function stopHolds() {
    holds.forEach(t => { if (t.holding) { t.holding = false; t.done = true; t.doneAt = time; SFX.holdStop(t.voice, false); } });
    holds.clear();
  }

  function miss(target, kind) {
    if (shield > 0) {
      shield--; updateShieldBadge();
      const x = target.lane * LW + LW / 2;
      const y = kind === 'pass' ? H - RH * 0.3 : target.y;
      if (kind === 'pass') { target.hit = true; target.saved = true; target.hitAt = time; }
      rings.push({ x, y, t: 0, shield: true });
      burst(x, y, 30, false, ['#7ff0ff', '#12c6d4', '#ffffff']);
      floaters.push({ x, y: y - 40, text: t_('saved'), t: 0, color: '#7ff0ff' });
      combo = 0;
      if (kind === 'wrong') failFlash = { lane: target.lane, y: target.y, t: 0 };
      return;
    }
    state = 'fail'; failT = 0;
    stopHolds();
    failInfo = kind === 'pass' ? { tile: target } : { lane: target.lane, y: target.y };
    camTarget = kind === 'pass' ? target.i - 0.4 : cam;
    shake = reduceMotion ? 0 : 1;
    SFX.miss();
    if (navigator.vibrate) try { navigator.vibrate(120); } catch (e) {}
  }

  function afterFail() {
    if (!reviveUsed && hits >= 10) {
      state = 'revive'; reviveT = 6;
      $('#reviveText').innerHTML = t_('reviveText', { n: score });
      show('#revive');
      $('#btnContinue').focus({ preventScroll: true });
    } else endRun();
  }

  function doRevive() {
    reviveUsed = true;
    if (failInfo && failInfo.tile) { failInfo.tile.hit = true; failInfo.tile.saved = true; failInfo.tile.hitAt = time; }
    for (const t of tiles) if (!t.hit && t.i < cam + 2.4) { t.hit = true; t.saved = true; t.hitAt = time; }
    failInfo = null;
    show(null);
    countdownThen('play');
    v = vt * 0.6;
  }

  function saveBest() {
    if (score > best) { best = score; try { localStorage.setItem('asasPulse.best', String(best)); } catch (e) {} return true; }
    return false;
  }

  function endRun() {
    state = 'results';
    const isBest = saveBest() && score > 0;
    renderResults(isBest);
    $('#hud').hidden = true;
    show('#results');
    $('#menuBest').textContent = best;
    $('#btnAgain').focus({ preventScroll: true });
  }
  let lastResultsBest = false;
  function renderResults(isBest = lastResultsBest) {
    lastResultsBest = isBest;
    $('#resScore').textContent = score;
    const rb = $('#resBest');
    rb.textContent = isBest ? t_('newBest') : t_('bestN', { n: best });
    rb.classList.toggle('new', isBest);
    $('#stTiles').textContent = hits;
    $('#stPerfect').textContent = hits ? Math.round(perfects / hits * 100) + '%' : '0%';
    $('#stCombo').textContent = maxCombo;
    $('#resTitle').textContent = t_(stage >= 6 ? 'legendary' : stage >= 3 ? 'brilliant' : stage >= 1 ? 'niceRun' : 'runComplete');
    $('#resLevel').textContent = t_('levelStyle', { a: t_('levelReached', { n: stage + 1 }), b: t_('st_' + SFX.style) });
    const aw = $('#awards'); aw.innerHTML = '';
    const r1 = document.createElement('div'); r1.className = 'award-row';
    const r2 = document.createElement('div'); r2.className = 'award-row';
    for (let i = 0; i < 3; i++) r1.appendChild(awardIcon('star', i < stage, i));
    for (let i = 0; i < 3; i++) r2.appendChild(awardIcon('crown', i + 3 < stage, i + 3));
    aw.append(r1, r2);
    aw.setAttribute('role', 'img');
    aw.setAttribute('aria-label', t_('awardsLabel', { s: Math.min(3, stage), c: clamp(stage - 3, 0, 3) }));
  }

  function awardIcon(kind, on, i) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 48 48'); s.setAttribute('class', 'award' + (on ? ' on' : ''));
    s.setAttribute('aria-hidden', 'true');
    s.style.animationDelay = (0.15 + i * 0.12) + 's';
    const id = 'ag' + i;
    s.innerHTML = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${kind === 'star' ? '#ffe08a' : '#7ff0ff'}"/><stop offset="1" stop-color="${kind === 'star' ? '#f0602a' : '#7a2ab8'}"/></linearGradient></defs>` +
      (kind === 'star'
        ? `<path fill="url(#${id})" d="M24 4l5.9 12.5 13.6 1.7-10 9.4 2.6 13.5L24 34.4 11.9 41.1l2.6-13.5-10-9.4 13.6-1.7z"/>`
        : `<path fill="url(#${id})" d="M6 16l9 8 9-14 9 14 9-8-4 22H10z"/><rect x="10" y="40" width="28" height="4" rx="2" fill="url(#${id})"/>`);
    return s;
  }

  function countdownThen(next) { state = 'countdown'; cdT = 3; cdShown = 0; countdownNext = next; }
  function showCd(n) {
    const el = $('#countdown');
    el.textContent = n; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    SFX.tick(false);
  }

  function pause() {
    if (state !== 'play' && state !== 'countdown' && state !== 'ready') return;
    prevState = state === 'countdown' ? 'play' : state;
    stopHolds();
    SFX.quiet();
    state = 'paused';
    show('#pause');
    $('#btnResume').focus({ preventScroll: true });
  }
  function resume() {
    if (state !== 'paused') return;
    show(null);
    if (prevState === 'ready') { state = 'ready'; return; }
    countdownThen('play');
  }

  // ---------- Screens ----------
  const screens = ['#menu', '#how', '#styles', '#pause', '#revive', '#results'];
  function show(sel) {
    screens.forEach(s => { const el = $(s); const on = s === sel; el.classList.toggle('active', on); el.setAttribute('aria-hidden', on ? 'false' : 'true'); el.inert = !on; });
  }
  function toMenu() {
    stopHolds();
    state = 'menu'; $('#hud').hidden = true; SFX.reset();
    tiles = []; failInfo = null; BG.setTheme(0);
    $('#menuBest').textContent = best;
    show('#menu');
    $('#btnPlay').focus({ preventScroll: true });
  }
  function updateShieldBadge() {
    $('#shieldBadge').hidden = shield <= 0;
    $('#shieldCount').textContent = shield;
  }

  // ---------- Effects ----------
  const PAL = ['#12c6d4', '#1170e0', '#7a2ab8', '#c02a8a', '#f0602a', '#ffffff'];
  function burst(x, y, n, big = false, pal = PAL) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (big ? 160 : 90) + Math.random() * (big ? 360 : 220);
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (big ? 60 : 40), life: 0, max: 0.45 + Math.random() * 0.45, c: pal[rand(pal.length)], s: 1.5 + Math.random() * (big ? 3.5 : 2.5), sq: Math.random() < 0.4 });
    }
    if (particles.length > 400) particles.splice(0, particles.length - 400);
  }

  // ---------- Update ----------
  function update(dt) {
    time += dt;
    if (state === 'play') {
      v += (vt - v) * Math.min(1, dt * 1.6);
      cam += v * dt;
      genUntil(cam + ROWS + 4);
      holds.forEach((t, id) => {
        if (!t.holding) return;
        const prog = clamp((cam + 0.75 - t.i) / t.len, 0, 1);
        t.prog = prog;
        const steps = Math.floor(prog * t.len * 2);
        while (t.holdPts < steps) {
          t.holdPts++; addScore(1);
          burst(t.lane * LW + LW / 2, yOf(t.i + prog * t.len), 5, false, ['#7ff0ff', '#ffffff', '#c58bff']);
        }
        if (prog >= 1) {
          t.holding = false; t.done = true; t.complete = true; t.doneAt = time; holds.delete(id);
          addScore(2); setJudge('PERFECT'); SFX.holdStop(t.voice, true);
          const fy = yOf(t.i + t.len);
          burst(t.lane * LW + LW / 2, fy + 10, 22); rings.push({ x: t.lane * LW + LW / 2, y: fy + 10, t: 0 });
          BG.pulse(0.5);
        }
      });
      for (const t of tiles) {
        if (!t.hit && t.i - cam < -PASS_GRACE) { miss(t, 'pass'); break; }
      }
      if (tiles.length > 48) tiles = tiles.filter(t => t.i + t.len > cam - 2 || t.holding);
      /*@dev*/ if (BOT && state === 'play') botPlay(); /*@enddev*/
    } else if (state === 'ready') {
      /*@dev*/ if (BOT && time > 0.6) { const st = tiles.find(t => t.kind === 'start'); if (st) press(st.lane, yOf(st.i) - RH / 2, 'bot'); } /*@enddev*/
    } else if (state === 'fail') {
      failT += dt;
      cam += (camTarget - cam) * Math.min(1, dt * 7);
      if (failT > 1.15) afterFail();
    } else if (state === 'revive') {
      reviveT -= dt;
      $('#reviveNum').textContent = Math.max(0, Math.ceil(reviveT));
      $('#reviveArc').style.strokeDashoffset = (326.7 * (1 - clamp(reviveT / 6, 0, 1))).toFixed(1);
      if (reviveT <= 0) endRun();
    } else if (state === 'countdown') {
      const before = Math.ceil(cdT);
      cdT -= dt;
      const now = Math.ceil(cdT);
      if (cdShown === 0 || now !== before) { if (now > 0) showCd(now); cdShown = 1; }
      if (cdT <= 0) { state = countdownNext; SFX.tick(true); }
    }

    shownScore += (score - shownScore) * Math.min(1, dt * 18);
    if (Math.abs(score - shownScore) < 0.5) shownScore = score;
    scoreBump = Math.max(0, scoreBump - dt * 5);
    shake = Math.max(0, shake - dt * 2.2);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt; if (p.life >= p.max) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; p.vx *= 0.985;
    }
    for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t > 0.5) rings.splice(i, 1); }
    for (let i = floaters.length - 1; i >= 0; i--) { floaters[i].t += dt; if (floaters[i].t > 1.1) floaters.splice(i, 1); }
    if (rings.length > 60) rings.splice(0, rings.length - 60);
    if (floaters.length > 20) floaters.splice(0, floaters.length - 20);
    if (judge) { judge.t += dt; if (judge.t > 0.9) judge = null; }
    if (banner) { banner.t += dt; if (banner.t > 1.8) banner = null; }
    if (sweep >= 0) { sweep += dt / 0.85; if (sweep > 1) sweep = -1; }
    if (failFlash) { failFlash.t += dt; if (failFlash.t > 0.6) failFlash = null; }
  }

  /*@dev*/
  // Skilled-player bot: taps each tile at a human-like moment (Gaussian timing error), holds long tiles to the end.
  let botJitter = 0.045;
  const gauss = () => { let u = 0, w = 0; while (!u) u = Math.random(); while (!w) w = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
  function botPlay() {
    for (const t of tiles) {
      if (t.hit) continue;
      if (t.bt === undefined) t.bt = clamp(0.55 + gauss() * botJitter * vt, -0.12, 2.2);
      if (t.i - cam <= t.bt) press(t.lane, yOf(t.i) - RH * 0.5 * Math.min(1, t.len), 'b' + t.i + '_' + t.lane);
    }
  }
  /*@enddev*/

  // ---------- Render ----------
  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (state === 'menu') return;
    ctx.direction = I18N.rtl ? 'rtl' : 'ltr';
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 14 * shake, (Math.random() - 0.5) * 14 * shake);
    drawField();
    drawTiles();
    drawFail();
    drawFx();
    drawSweep();
    ctx.restore();
    drawHUD();
    drawBanner();
  }

  function drawField() {
    const ac = BG.accent();
    ctx.fillStyle = 'rgba(6,8,28,0.30)'; ctx.fillRect(0, 0, W, H);
    for (let i = 1; i < LANES; i++) {
      const x = Math.round(i * LW) + 0.5;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.13)'); g.addColorStop(1, 'rgba(255,255,255,0.05)');
      ctx.strokeStyle = g; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    const z = ctx.createLinearGradient(0, H - RH * 1.3, 0, H);
    z.addColorStop(0, BG.rgba(ac.a, 0)); z.addColorStop(1, BG.rgba(ac.b, 0.16));
    ctx.fillStyle = z; ctx.fillRect(0, H - RH * 1.3, W, RH * 1.3);
  }

  function drawTiles() {
    for (const t of tiles) {
      const yb = yOf(t.i), yt = yOf(t.i + t.len);
      if (yt > H + 4 || yb < -4) continue;
      const x = t.lane * LW, h = yb - yt;
      if (t.kind === 'hold') { drawHold(t, x, yt, yb); continue; }
      if (!t.hit) {
        if (t.len === 1 && tileSprite) ctx.drawImage(tileSprite, x, yt, LW, RH);
        else { drawBody(ctx, x, yt, LW, h); drawLogo(ctx, x + LW / 2, yt + h / 2, LW, true, h * 0.5); }
        if (t.kind === 'start') drawStartLabel(x, yt);
        if (t.shield) drawShieldOrb(x + LW / 2, yt + RH * 0.24, Math.min(LW, RH) * 0.17);
        if (failInfo && failInfo.tile === t) drawMissGlow(x, yt, LW, h);
      } else drawGhost(t, x, yt, LW, h);
    }
  }

  function drawGhost(t, x, y, w, h) {
    const k = clamp((time - t.hitAt) / 0.32, 0, 1);
    if (k < 1 && !t.saved) {
      ctx.save();
      ctx.globalAlpha = (1 - k) * (1 - k);
      const s = 1 + k * 0.08;
      ctx.translate(x + w / 2, y + h / 2); ctx.scale(s, s);
      if (t.len === 1 && tileSprite) ctx.drawImage(tileSprite, -w / 2, -h / 2, w, h);
      else drawBody(ctx, -w / 2, -h / 2, w, h);
      ctx.restore();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      rr(ctx, x + 2, y + 2, w - 4, h - 4, 8);
      ctx.fillStyle = `rgba(150,170,255,${0.45 * (1 - k)})`; ctx.fill();
      ctx.restore();
    }
    rr(ctx, x + 2, y + 2, w - 4, h - 4, 8);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, `rgba(255,255,255,${0.04 + 0.05 * k})`); g.addColorStop(1, `rgba(170,190,255,${0.10 * k})`);
    ctx.fillStyle = t.saved ? 'rgba(127,240,255,0.08)' : g; ctx.fill();
  }

  function drawHold(t, x, yt, yb) {
    const h = yb - yt;
    const fade = t.done ? clamp(1 - (time - t.doneAt) / 0.5, 0.25, 1) : 1;
    ctx.save();
    ctx.globalAlpha = t.hit && t.saved ? 0.25 : fade;
    drawBody(ctx, x, yt, LW, h);
    const cx = x + LW / 2;
    const tr = ctx.createLinearGradient(0, yt, 0, yb);
    tr.addColorStop(0, 'rgba(240,96,42,0.0)'); tr.addColorStop(0.3, 'rgba(192,42,138,0.6)'); tr.addColorStop(1, 'rgba(18,198,212,0.8)');
    ctx.strokeStyle = tr; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, yt + 14); ctx.lineTo(cx, yb - RH * 0.72); ctx.stroke();
    for (let k = 1; k < t.len * 2; k++) {
      const by = yb - k * RH / 2;
      if (by < yt + 10 || by > yb - RH * 0.7) continue;
      ctx.fillStyle = 'rgba(200,210,255,0.7)'; ctx.beginPath(); ctx.arc(cx, by, 3, 0, 6.283); ctx.fill();
    }
    drawLogo(ctx, cx, yb - RH / 2, LW);
    if (t.hit && !t.saved) {
      const prog = t.prog || 0;
      const fy = yb - prog * h;
      if (yb - fy > 4) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        rr(ctx, x + 2, fy, LW - 4, yb - fy - 2, 8);
        const fg = ctx.createLinearGradient(0, yb, 0, fy);
        fg.addColorStop(0, 'rgba(18,198,212,0.55)'); fg.addColorStop(1, 'rgba(122,42,184,0.55)');
        ctx.fillStyle = fg; ctx.fill();
        if (t.holding) {
          const cap = ctx.createRadialGradient(cx, fy, 0, cx, fy, LW * 0.6);
          cap.addColorStop(0, 'rgba(255,255,255,0.9)'); cap.addColorStop(0.3, 'rgba(127,240,255,0.5)'); cap.addColorStop(1, 'rgba(127,240,255,0)');
          ctx.fillStyle = cap; ctx.fillRect(x, fy - LW * 0.6, LW, LW * 1.2);
        }
        ctx.restore();
      }
    }
    ctx.restore();
    if (failInfo && failInfo.tile === t) drawMissGlow(x, yt, LW, h);
  }

  function drawStartLabel(x, yt) {
    const p = 0.5 + 0.5 * Math.sin(time * 5);
    ctx.save();
    rr(ctx, x + 3, yt + 3, LW - 6, RH - 6, 9);
    ctx.strokeStyle = `rgba(127,240,255,${0.5 + p * 0.5})`; ctx.lineWidth = 2 + p * 2;
    ctx.shadowColor = 'rgba(18,198,212,0.9)'; ctx.shadowBlur = 16 + p * 12; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${Math.max(13, Math.round(LW * (I18N.rtl ? 0.19 : 0.16)))}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t_('start'), x + LW / 2, yt + RH * 0.78);
  }

  function drawShieldOrb(cx, cy, r) {
    const p = 0.5 + 0.5 * Math.sin(time * 6);
    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.2);
    g.addColorStop(0, `rgba(127,240,255,${0.45 + p * 0.25})`); g.addColorStop(1, 'rgba(127,240,255,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4);
    ctx.translate(cx, cy); ctx.scale(r / 10, r / 10);
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(-8, -7); ctx.lineTo(-8, -1); ctx.bezierCurveTo(-8, 5, -4.6, 9.4, 0, 11); ctx.bezierCurveTo(4.6, 9.4, 8, 5, 8, -1); ctx.lineTo(8, -7); ctx.closePath();
    const sg = ctx.createLinearGradient(0, -10, 0, 11); sg.addColorStop(0, '#9ff6ff'); sg.addColorStop(1, '#1170e0');
    ctx.fillStyle = sg; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.restore();
  }

  function drawMissGlow(x, y, w, h) {
    const on = Math.floor(failT * 8) % 2 === 0;
    rr(ctx, x + 2, y + 2, w - 4, h - 4, 8);
    ctx.fillStyle = on ? 'rgba(255,60,90,0.65)' : 'rgba(255,60,90,0.25)';
    ctx.fill();
    ctx.strokeStyle = '#ff8b9b'; ctx.lineWidth = 2; ctx.stroke();
  }

  function drawFail() {
    if (state === 'fail' && failInfo && !failInfo.tile) {
      const x = failInfo.lane * LW;
      drawMissGlow(x, failInfo.y - RH / 2, LW, RH);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      const cx = x + LW / 2, cy = failInfo.y, s = Math.min(LW, RH) * 0.14;
      ctx.beginPath(); ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy + s); ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s); ctx.stroke();
    }
    if (failFlash) {
      const a = 1 - failFlash.t / 0.6;
      rr(ctx, failFlash.lane * LW + 2, failFlash.y - RH / 2, LW - 4, RH, 8);
      ctx.fillStyle = `rgba(127,240,255,${0.3 * a})`; ctx.fill();
    }
  }

  function drawFx() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of rings) {
      const k = r.t / 0.5;
      ctx.strokeStyle = r.shield ? `rgba(127,240,255,${1 - k})` : `rgba(170,150,255,${0.8 * (1 - k)})`;
      ctx.lineWidth = 3 * (1 - k) + 0.5;
      ctx.beginPath(); ctx.arc(r.x, r.y, 10 + k * LW * 0.75, 0, 6.283); ctx.stroke();
    }
    for (const p of particles) {
      ctx.globalAlpha = 1 - p.life / p.max; ctx.fillStyle = p.c;
      if (p.sq) ctx.fillRect(p.x - p.s, p.y - p.s, p.s * 2, p.s * 2);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.283); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    for (const f of floaters) {
      const k = f.t / 1.1;
      ctx.save();
      ctx.globalAlpha = 1 - k * k;
      ctx.font = `800 ${f.big ? 22 : 15}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 6;
      ctx.fillStyle = f.color || '#fff';
      ctx.fillText(f.text, f.x, f.y - k * 40);
      ctx.restore();
    }
  }

  function drawSweep() {
    if (sweep < 0 || reduceMotion) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const off = -H + sweep * (W + 2 * H);
    const g = ctx.createLinearGradient(off, H, off + H * 0.5, H * 0.5);
    g.addColorStop(0, 'rgba(192,42,138,0)'); g.addColorStop(0.45, 'rgba(192,42,138,0.35)'); g.addColorStop(0.55, 'rgba(18,198,212,0.35)'); g.addColorStop(1, 'rgba(18,198,212,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(off, H); ctx.lineTo(off + H, 0); ctx.lineTo(off + H + 90, 0); ctx.lineTo(off + 90, H); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function starPath(c, x, y, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r;
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.closePath();
  }
  function crownPath(c, x, y, r) {
    c.beginPath();
    c.moveTo(x - r, y + r * 0.6); c.lineTo(x - r, y - r * 0.5); c.lineTo(x - r * 0.45, y); c.lineTo(x, y - r * 0.85);
    c.lineTo(x + r * 0.45, y); c.lineTo(x + r, y - r * 0.5); c.lineTo(x + r, y + r * 0.6); c.closePath();
  }

  function drawHUD() {
    if (state === 'menu' || state === 'results') return;
    const rtl = I18N.rtl;
    const top = 14;
    // the pause button sits at the inline end, so the bar leaves room on that side
    const a = rtl ? W - 18 : 18, b = rtl ? 66 : W - 66, y = top + 14;
    const px = f => a + (b - a) * f;
    const prev = stage === 0 ? 0 : thresholdFor(stage - 1);
    const endless = stage >= MILESTONES.length;
    const f = endless ? clamp((hits - prev) / (thresholdFor(stage) - prev), 0, 1)
      : (stage + clamp((hits - prev) / (thresholdFor(stage) - prev), 0, 1)) / MILESTONES.length;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.stroke();
    const gl = ctx.createLinearGradient(a, 0, b, 0);
    gl.addColorStop(0, '#12c6d4'); gl.addColorStop(0.35, '#1170e0'); gl.addColorStop(0.65, '#7a2ab8'); gl.addColorStop(0.85, '#c02a8a'); gl.addColorStop(1, '#f0602a');
    ctx.save(); ctx.shadowColor = 'rgba(122,42,184,0.9)'; ctx.shadowBlur = 8;
    ctx.strokeStyle = gl; ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(px(f), y); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px(f), y, 3.5, 0, 6.283); ctx.fill();
    if (!endless) {
      for (let i = 0; i < MILESTONES.length; i++) {
        const mx = px((i + 1) / MILESTONES.length);
        const pop = banner && stage === i + 1 ? 1 + 0.6 * Math.max(0, 1 - banner.t * 2) : 1;
        const r = 7.5 * pop, isStar = MILESTONES[i].kind === 'star';
        if (isStar) starPath(ctx, mx, y, r); else crownPath(ctx, mx, y, r * 0.95);
        if (stage > i) {
          ctx.save(); ctx.shadowColor = isStar ? 'rgba(255,210,122,0.95)' : 'rgba(127,240,255,0.95)'; ctx.shadowBlur = 10;
          ctx.fillStyle = isStar ? '#ffd27a' : '#9ff6ff'; ctx.fill(); ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(10,12,40,0.85)'; ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();
        }
      }
    } else {
      crownPath(ctx, px(1), y, 8); ctx.fillStyle = '#9ff6ff'; ctx.fill();
    }
    // level chip under the bar, inline end
    ctx.save();
    ctx.font = `800 13px ${FONT}`; ctx.textBaseline = 'middle';
    ctx.textAlign = rtl ? 'left' : 'right';
    ctx.fillStyle = 'rgba(220,230,255,0.85)';
    ctx.fillText(t_('lv', { n: stage + 1 }), rtl ? 18 : W - 18, top + 54);
    ctx.restore();
    // score
    const s = 1 + scoreBump * 0.12;
    ctx.save();
    ctx.translate(W / 2, y + 44); ctx.scale(s, s);
    ctx.font = `900 ${Math.round(Math.min(48, W * 0.11))}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(80,60,220,0.9)'; ctx.shadowBlur = 18;
    ctx.fillStyle = '#fff';
    ctx.direction = 'ltr';
    ctx.fillText(String(Math.round(shownScore)), 0, 0);
    ctx.restore();
    if (judge) {
      const k = judge.t;
      const sc = 1 + 0.45 * Math.max(0, 1 - k * 7);
      ctx.save();
      ctx.globalAlpha = clamp(k < 0.55 ? 1 : 1 - (k - 0.55) / 0.35, 0, 1);
      ctx.translate(W / 2, y + 86); ctx.scale(sc, sc);
      ctx.font = `900 ${Math.round(Math.min(rtl ? 28 : 26, W * (rtl ? 0.068 : 0.062)))}px ${FONT}`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = rtl ? '0px' : '3px';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const text = t_(judge.key);
      const tw = ctx.measureText(text).width;
      const g = ctx.createLinearGradient(-tw / 2, 0, tw / 2, 0);
      if (judge.key === 'PERFECT') { g.addColorStop(0, '#7ff0ff'); g.addColorStop(0.5, '#c58bff'); g.addColorStop(1, '#ff8ccf'); }
      else if (judge.key === 'GREAT') { g.addColorStop(0, '#7fb6ff'); g.addColorStop(1, '#b28bff'); }
      else { g.addColorStop(0, '#c9c4e8'); g.addColorStop(1, '#9e98c8'); }
      ctx.shadowColor = 'rgba(122,42,184,0.9)'; ctx.shadowBlur = 14;
      ctx.fillStyle = g; ctx.fillText(text, 0, 0);
      if (judge.combo > 1) {
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        ctx.direction = 'ltr';
        ctx.font = `800 ${Math.round(Math.min(15, W * 0.036))}px ${FONT}`;
        ctx.shadowBlur = 6; ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(`x${judge.combo}`, 0, 24);
      }
      ctx.restore();
    }
  }

  function drawBanner() {
    if (!banner) return;
    const k = banner.t;
    const inK = Math.min(1, k / 0.25), outA = k > 1.3 ? 1 - (k - 1.3) / 0.5 : 1;
    const sc = 0.6 + 0.4 * (1 - Math.pow(1 - inK, 3)) + (k < 0.25 ? 0 : 0.03 * Math.sin(k * 10));
    ctx.save();
    ctx.globalAlpha = clamp(outA, 0, 1);
    ctx.translate(W / 2, H * 0.38); ctx.scale(sc, sc);
    const r = Math.min(46, W * 0.11);
    const isStar = banner.kind === 'star';
    const hg = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 3);
    hg.addColorStop(0, isStar ? 'rgba(255,210,122,0.45)' : 'rgba(127,240,255,0.45)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg; ctx.fillRect(-r * 3, -r * 3, r * 6, r * 6);
    if (isStar) starPath(ctx, 0, -r * 0.3, r); else crownPath(ctx, 0, -r * 0.3, r);
    const ig = ctx.createLinearGradient(-r, -r, r, r);
    if (isStar) { ig.addColorStop(0, '#fff1c2'); ig.addColorStop(1, '#f0902a'); }
    else if (banner.kind === 'crown') { ig.addColorStop(0, '#c8fbff'); ig.addColorStop(1, '#7a2ab8'); }
    else { ig.addColorStop(0, '#ffd0f0'); ig.addColorStop(0.5, '#c58bff'); ig.addColorStop(1, '#12c6d4'); }
    ctx.shadowColor = isStar ? 'rgba(255,190,90,1)' : 'rgba(127,240,255,1)'; ctx.shadowBlur = 24;
    ctx.fillStyle = ig; ctx.fill();
    ctx.shadowBlur = 12; ctx.shadowColor = 'rgba(60,20,140,0.9)';
    ctx.font = `900 ${Math.round(r * 0.62)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    ctx.fillText(t_(banner.kind === 'level' ? 'levelN' : banner.kind, { n: banner.n }), 0, r * 1.2);
    ctx.font = `800 ${Math.round(r * 0.34)}px ${FONT}`;
    ctx.fillStyle = 'rgba(220,230,255,0.9)';
    ctx.fillText(t_('speedUp'), 0, r * 1.85);
    ctx.restore();
  }

  // ---------- Loop ----------
  let last = performance.now();
  const frameWork = new Float32Array(240); let fwi = 0;
  function loop(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;
    requestAnimationFrame(loop);
    const w0 = performance.now();
    try { update(dt); BG.frame(dt); render(); }
    catch (err) { console.error(err); if (ctx.reset) ctx.reset(); }
    frameWork[fwi++ % frameWork.length] = performance.now() - w0;
  }

  // ---------- Wiring ----------
  function localPoint(e) {
    const r = cvs.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width || 1), y: (e.clientY - r.top) * (H / r.height || 1) };
  }
  cvs.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (state !== 'play' && state !== 'ready') return;
    const p = localPoint(e);
    try { cvs.setPointerCapture(e.pointerId); } catch (_) {}
    press(laneAt(p.x), p.y, e.pointerId);
  }, { passive: false });
  const up = e => release(e.pointerId);
  cvs.addEventListener('pointerup', up);
  cvs.addEventListener('pointercancel', up);
  cvs.addEventListener('lostpointercapture', up);
  cvs.addEventListener('contextmenu', e => e.preventDefault());
  cvs.addEventListener('touchstart', e => e.preventDefault(), { passive: false });

  const KEYS = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };
  addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'paused') resume(); else pause();
      return;
    }
    if (e.repeat) return;
    if (e.code in KEYS && (state === 'play' || state === 'ready')) {
      e.preventDefault();
      press(KEYS[e.code], undefined, 'k' + e.code);
    }
  });
  addEventListener('keyup', e => { if (e.code in KEYS) release('k' + e.code); });

  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('pagehide', () => { if (state === 'play') pause(); });
  addEventListener('blur', () => { if (state === 'play') pause(); });
  addEventListener('resize', resize);
  if (window.visualViewport) visualViewport.addEventListener('resize', resize);

  const click = fn => () => { SFX.init(); SFX.click(); fn(); };
  function openStyles() {
    show('#styles');
    document.querySelectorAll('.style-card').forEach(b => { const on = b.dataset.style === SFX.style; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const cur = document.querySelector('.style-card.on') || document.querySelector('.style-card');
    cur.focus({ preventScroll: true });
  }
  document.querySelectorAll('.style-card').forEach(b => b.addEventListener('click', click(() => { SFX.setStyle(b.dataset.style); newRun(); })));
  $('#btnStylesBack').addEventListener('click', click(() => { if (state === 'results') { show('#results'); $('#btnAgain').focus({ preventScroll: true }); } else toMenu(); }));
  $('#btnResMusic').addEventListener('click', click(openStyles));
  $('#btnPlay').addEventListener('click', click(openStyles));
  $('#btnHow').addEventListener('click', click(() => { show('#how'); $('#btnHowBack').focus({ preventScroll: true }); }));
  $('#btnHowBack').addEventListener('click', click(() => { show('#menu'); $('#btnPlay').focus({ preventScroll: true }); }));
  $('#btnPause').addEventListener('click', click(pause));
  $('#btnResume').addEventListener('click', click(resume));
  $('#btnRestart').addEventListener('click', click(newRun));
  $('#btnPauseMenu').addEventListener('click', click(toMenu));
  $('#btnContinue').addEventListener('click', click(doRevive));
  $('#btnGiveUp').addEventListener('click', click(endRun));
  $('#btnAgain').addEventListener('click', click(newRun));
  $('#btnResMenu').addEventListener('click', click(toMenu));
  const sb = $('#btnSound');
  const syncSound = () => { sb.textContent = t_(SFX.enabled ? 'soundOn' : 'soundOff'); sb.setAttribute('aria-pressed', String(SFX.enabled)); };
  sb.addEventListener('click', () => { SFX.init(); SFX.setEnabled(!SFX.enabled); syncSound(); SFX.click(); });
  $('#btnLang').addEventListener('click', () => { SFX.init(); SFX.click(); I18N.toggle(); });
  document.addEventListener('langchange', () => {
    syncSound();
    if (state === 'results') renderResults();
    if (state === 'revive') $('#reviveText').innerHTML = t_('reviveText', { n: score });
  });

  /*@dev*/
  // ---------- Test surface (development build only) ----------
  const SFX_STUB = new Proxy({}, { get: (_, k) => k === 'enabled' ? false : k === 'tap' || k === 'holdStart' ? () => 0 : () => {} });
  async function simulate(opts = {}) {
    const { seconds = 1800, dt = 1 / 120, jitter = 0.045, maxHits = Infinity } = opts;
    const realSFX = window.SFX; window.SFX = SFX_STUB;
    const oldJ = botJitter; botJitter = jitter;
    const out = { errors: [] };
    const bestBefore = best;
    rec = [];
    let simT = 0, maxTiles = 0, maxParticles = 0, maxHolds = 0, maxQueue = 0;
    const speedAt = [];
    try {
      newRun();
      const st = tiles.find(t => t.kind === 'start');
      press(st.lane, yOf(st.i) - RH / 2, 'sim');
      let nextMark = 60;
      while (simT < seconds && state === 'play' && hits < maxHits) {
        for (let k = 0; k < 2400 && state === 'play'; k++) {
          botPlay(); update(dt); simT += dt;
          if (tiles.length > maxTiles) maxTiles = tiles.length;
          if (particles.length > maxParticles) maxParticles = particles.length;
          if (holds.size > maxHolds) maxHolds = holds.size;
          if (queue.length > maxQueue) maxQueue = queue.length;
          if (simT >= nextMark) { speedAt.push([Math.round(simT), hits, stage + 1, +v.toFixed(2)]); nextMark += 60; }
        }
        await new Promise(r => setTimeout(r, 0));
      }
    } catch (e) { out.errors.push(String(e && e.stack || e)); }
    // densest second of required taps
    // densest second of the chart itself: distinct note rows per second of game time (a two-tile chord is one event)
    const rowV = new Map(); for (const [, row, sp] of rec) if (!rowV.has(row)) rowV.set(row, sp);
    const rows = [...rowV.keys()].sort((a, b) => a - b);
    const times = [0]; for (let i = 1; i < rows.length; i++) times.push(times[i - 1] + (rows[i] - rows[i - 1]) / rowV.get(rows[i]));
    let maxRate = 0, maxTaps = 0, j = 0;
    for (let i = 0; i < times.length; i++) { while (times[i] - times[j] > 1) j++; maxRate = Math.max(maxRate, i - j + 1); }
    const tapT = rec.map(r => r[0]); j = 0;
    for (let i = 0; i < tapT.length; i++) { while (tapT[i] - tapT[j] > 1) j++; maxTaps = Math.max(maxTaps, i - j + 1); }
    out.maxFingerTapsPerSecond = maxTaps;
    Object.assign(out, {
      simSeconds: Math.round(simT), endState: state, failInfo: failInfo ? (failInfo.tile ? { kind: 'pass', len: failInfo.tile.len, dbl: !!failInfo.tile.dbl, bt: failInfo.tile.bt } : { kind: 'wrong' }) : null,
      score, hits, level: stage + 1, speed: +v.toFixed(3), maxTapsPerSecond: maxRate,
      maxTiles, maxParticles, maxHolds, maxQueue, perfectPct: Math.round(perfects / Math.max(1, hits) * 100), maxCombo, speedAt
    });
    rec = null; botJitter = oldJ; window.SFX = realSFX;
    // leave no trace: back to the menu, best score untouched
    toMenu(); best = bestBefore;
    try { if (bestBefore > 0) localStorage.setItem('asasPulse.best', String(bestBefore)); else localStorage.removeItem('asasPulse.best'); } catch (e) {}
    $('#menuBest').textContent = best;
    return out;
  }
  window.__pulse = {
    get state() { return state; }, get score() { return score; }, get hits() { return hits; }, get stage() { return stage; },
    get level() { return stage + 1; }, get speed() { return v; }, get shield() { return shield; }, get tiles() { return tiles.length; },
    get best() { return best; }, get bot() { return BOT; }, set bot(b) { BOT = !!b; }, set jitter(j) { botJitter = j; },
    start: newRun, pause, resume, setHits(n) { hits = n; checkStage(); }, simulate, thresholdFor, speedFor,
    giveShield(n) { shield = n; updateShieldBadge(); },
    layout() { return { W, H, RH, LW, cam, rect: cvs.getBoundingClientRect().toJSON() }; },
    tileList() { return tiles.filter(t => !t.hit).map(t => ({ lane: t.lane, i: t.i, len: t.len, kind: t.kind, dbl: !!t.dbl, yb: yOf(t.i), yt: yOf(t.i + t.len) })); },
    freeze(b) { frozen = !!b; },
    frameStats() { const a = Array.from(frameWork).filter(x => x > 0).sort((x, y) => x - y); return { n: a.length, median: a[a.length >> 1], p95: a[Math.floor(a.length * 0.95)], max: a[a.length - 1] }; }
  };
  let frozen = false;
  const _update = update;
  update = function (dt) { _update(frozen && state === 'play' ? 0 : dt); };
  /*@enddev*/

  I18N.apply();
  syncSound();
  $('#menuBest').textContent = best;
  BG.init($('#bg'));
  resize();
  show('#menu');
  requestAnimationFrame(loop);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => buildSprites());
  /*@dev*/ if (BOT && params.has('autostart')) newRun(); /*@enddev*/
})();
