/* ASAS Pulse — endless procedural composer (original material, no samples).
   Pure logic, no audio: every tile asks for its note when it is created, so the chart and the score are one thing.
   Grid: one tile row = one eighth note. 8 rows = 1 bar, 4 bars = 1 phrase, 4 phrases = 1 section (form A B A' C).
   Melodies stay in the style's scale; strong beats land on chord tones; a new progression and form every section,
   and key changes only at phrase boundaries, so the music never loops or cuts. */
(() => {
  'use strict';
  const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10];
  // Arabic maqamat (semitones from tonic; .5 = quarter tone, played as real microtones)
  const BAYATI = [0, 1.5, 3, 5, 7, 8, 10], RAST = [0, 2, 3.5, 5, 7, 9, 10.5], HIJAZ = [0, 1, 4, 5, 7, 8, 10], NAHAWAND = [0, 2, 3, 5, 7, 8, 11], KURD = [0, 1, 3, 5, 7, 8, 10];

  // Progressions are chord roots as scale degrees (0 = I/i), one per bar.
  const STYLES = {
    piano: {
      tonic: 60, mel: [3, 15], keys: [0, 5, -2, 7, 2, -3], sections: [
        { scale: MAJOR, progs: [[0, 5, 3, 4], [0, 3, 4, 0], [5, 3, 0, 4], [0, 4, 5, 3], [3, 4, 2, 5], [0, 1, 4, 0], [0, 5, 1, 4]] },
        { scale: MINOR, progs: [[0, 3, 4, 0], [0, 5, 2, 6], [0, 3, 6, 2], [5, 3, 4, 0]] }
      ], seventh: false, stepBias: 0.72
    },
    edm: {
      tonic: 57, mel: [5, 16], keys: [0, 3, -2, 5, 2, -4], sections: [
        { scale: MINOR, progs: [[0, 5, 2, 6], [5, 6, 0, 0], [0, 6, 5, 6], [5, 2, 6, 0], [0, 3, 5, 6]] },
        { scale: MAJOR, progs: [[5, 3, 0, 4], [0, 4, 5, 3], [3, 0, 4, 5]] }
      ], seventh: false, stepBias: 0.6
    },
    cinematic: {
      tonic: 62, mel: [0, 12], keys: [0, -2, 3, -5, 1, 5], sections: [
        { scale: MINOR, progs: [[0, 5, 2, 6], [0, 3, 5, 4], [5, 6, 0, 0], [0, 6, 5, 6], [3, 5, 6, 0], [0, 2, 3, 4]] },
        { scale: MAJOR, progs: [[0, 4, 5, 3], [3, 0, 4, 4], [5, 3, 0, 4]] }
      ], seventh: false, stepBias: 0.78
    },
    oriental: {
      tonic: 62, mel: [0, 10], keys: [0, -2, 0, 3, -2, 5], sections: [
        { scale: BAYATI, name: 'bayati', progs: [[0, 0, 3, 0], [0, 2, 3, 0], [0, 3, 2, 0]] },
        { scale: HIJAZ, name: 'hijaz', progs: [[0, 0, 3, 0], [0, 6, 3, 0], [0, 3, 6, 0]] },
        { scale: RAST, name: 'rast', progs: [[0, 4, 3, 0], [0, 0, 4, 0], [0, 3, 4, 0]] },
        { scale: NAHAWAND, name: 'nahawand', progs: [[0, 3, 4, 0], [0, 5, 4, 0], [0, 3, 0, 4]] },
        { scale: KURD, name: 'kurd', progs: [[0, 6, 0, 0], [0, 3, 6, 0], [0, 6, 3, 0]] }
      ], seventh: false, stepBias: 0.86, octaveDouble: true
    },
    lofi: {
      tonic: 65, mel: [-1, 9], keys: [0, -2, 3, -4, 5, 1], sections: [
        { scale: MAJOR, progs: [[1, 4, 0, 5], [0, 5, 1, 4], [3, 2, 1, 4], [0, 3, 2, 5], [1, 4, 2, 5]] },
        { scale: DORIAN, progs: [[0, 3, 0, 3], [0, 6, 3, 4], [1, 4, 0, 0]] }
      ], seventh: true, stepBias: 0.66
    }
  };

  let rnd = Math.random;
  function seed(s) {                                  // mulberry32 (deterministic runs for tests)
    let a = s >>> 0;
    rnd = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const pick = arr => arr[(rnd() * arr.length) | 0];

  let S = STYLES.piano, styleId = 'piano';
  let bars = new Map(), barsMade = 0, section = null, phrase = null;
  let deg = 0, dir = 1, lastLeap = 0, transpose = 0, pendingTranspose = null, keyIdx = 0;
  let secCount = 0, phraseCount = 0, lastKey = null;

  function reset(id) {
    if (id && STYLES[id]) { styleId = id; S = STYLES[id]; }
    bars = new Map(); barsMade = 0; section = null; phrase = null;
    deg = S.mel[0] + 4; dir = 1; lastLeap = 0; transpose = 0; pendingTranspose = null; keyIdx = 0; secCount = 0; phraseCount = 0; lastKey = null;
  }

  function newSection() {
    const secDef = secCount === 0 ? S.sections[0] : pick(S.sections);
    const progs = secDef.progs.slice();
    for (let i = progs.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [progs[i], progs[j]] = [progs[j], progs[i]]; }
    const A = progs[0], B = progs[1 % progs.length], C = progs[2 % progs.length];
    section = { def: secDef, scale: secDef.scale, form: [['A', A], ['B', B], ['A', A], ['C', C]], memory: null };
    // gentle key travel every other section (pivot happens on a phrase boundary)
    if (secCount > 0 && secCount % 2 === 0) { keyIdx = (keyIdx + 1) % S.keys.length; }
    secCount++;
  }

  function makeBar() {
    const b = barsMade++;
    const pIdx = b % 4;
    if (pIdx === 0) {
      if (b % 16 === 0) newSection();
      if (pendingTranspose !== null) { transpose = pendingTranspose; pendingTranspose = null; }
      const [label, prog] = section.form[(b >> 2) % 4];
      phrase = { label, prog, rec: label === 'A' && !section.memory ? [] : null, replay: label === 'A' && section.memory ? section.memory : null, k: 0 };
      if (phrase.rec) section.memory = phrase.rec;
      phraseCount++;
    }
    const info = {
      b, pIdx, root: phrase.prog[pIdx], scale: section.scale, phrase,
      key: S.tonic + wrapKey(S.keys[keyIdx] + transpose), maqam: section.def.name || null,
      cadence: pIdx === 3, sectionStart: b % 16 === 0, phraseStart: pIdx === 0
    };
    if (lastKey !== null && info.key !== lastKey) deg -= Math.round((info.key - lastKey) * 7 / 12);   // modulate without a register jump
    lastKey = info.key;
    bars.set(b, info);
    if (bars.size > 48) bars.delete(b - 48);
    return info;
  }
  function wrapKey(o) { return (((o + 5) % 12) + 12) % 12 - 5; }   // keep every key within a comfortable register
  function bar(b) { while (barsMade <= b) makeBar(); return bars.get(b) || makeBar(); }

  // degree -> semitone offset from tonic (any integer degree, octave aware)
  function semis(scale, d) { const n = scale.length, o = Math.floor(d / n); return scale[((d % n) + n) % n] + 12 * o; }
  function chordDegs(root, seventh) { return seventh ? [root, root + 2, root + 4, root + 6] : [root, root + 2, root + 4]; }
  function isChordTone(d, root, seventh) { const n = 7; const r = ((d - root) % n + n) % n; return r === 0 || r === 2 || r === 4 || (seventh && r === 6); }
  function nearestChordTone(d, root, seventh, prefer) {
    for (let k = 0; k < 7; k++) {
      const a = d + k * prefer, b = d - k * prefer;
      if (isChordTone(a, root, seventh)) return a;
      if (isChordTone(b, root, seventh)) return b;
    }
    return d;
  }

  /** Compose the note for a tile at grid position pos (rows from the start tile), length len (rows). */
  function compose(pos, len, dbl, hold) {
    const b = Math.floor(pos / 8), info = bar(b), inBar = pos - b * 8;
    const strong = Math.abs(inBar - Math.round(inBar)) < 1e-6 && Math.round(inBar) % 2 === 0;
    const down = Math.abs(inBar) < 1e-6;
    const [lo, hi] = S.mel, root = info.root, ph = info.phrase;
    let d;
    const rel = ph.replay && ph.k < ph.replay.length ? ph.replay[ph.k] : null;
    if (rel !== null) d = root + rel;                                    // motif returns over the new harmony
    else {
      const r = rnd();
      if (lastLeap) { d = deg - Math.sign(lastLeap); lastLeap = 0; }    // fill the gap after a leap
      else if (r < S.stepBias) d = deg + dir;
      else if (r < S.stepBias + 0.12) d = deg + dir * (2 + (rnd() < 0.3 ? 1 : 0));
      else if (r < S.stepBias + 0.2) d = deg;
      else { dir = -dir; d = deg + dir; }
      if (rnd() < 0.14) dir = -dir;
    }
    if (strong || hold || dbl) d = nearestChordTone(d, root, S.seventh, dir);
    // phrase ends settle: last strong beat of the phrase lands on the chord root (or its third)
    if (info.cadence && inBar >= 6 && strong) d = nearestChordTone(d, root, false, -1);
    if (down && info.phraseStart && !rel && rnd() < 0.5) d = nearestChordTone(d, root, false, dir);
    // keep the line singable: no leap wider than a sixth, fold back inside the range instead of jumping an octave
    while (d - deg > 5 && d - 7 >= lo) d -= 7;
    while (deg - d > 5 && d + 7 <= hi) d += 7;
    if (d > hi) { d = hi - (d - hi); if (strong || hold || dbl) d = nearestChordTone(d, root, S.seventh, -1); }
    if (d < lo) { d = lo + (lo - d); if (strong || hold || dbl) d = nearestChordTone(d, root, S.seventh, 1); }
    while (d > hi + 2) d -= 7;
    while (d < lo - 2) d += 7;
    if (d >= hi - 1) dir = -1; else if (d <= lo + 1) dir = 1;
    const jump = d - deg;
    if (Math.abs(jump) >= 3) lastLeap = jump;
    deg = d;
    if (ph.rec) ph.rec.push(d - root);
    ph.k++;

    const key = info.key;
    const m = key + semis(info.scale, d);
    let m2 = 0;
    if (dbl) {
      if (S.octaveDouble) m2 = m - 12;
      else { let h = d - 2; while (!isChordTone(h, root, S.seventh)) h--; m2 = key + semis(info.scale, h); if (m - m2 < 3) m2 -= 12; }
    }
    return { pos, len, m, m2, bar: b, root, key, strong, down };
  }

  /** Harmony at any grid point (for accompaniment scheduling). */
  function harmonyAt(pos) {
    const b = Math.floor(pos / 8), info = bar(b);
    const sc = info.scale, r = info.root, key = info.key;
    const tones = chordDegs(r, S.seventh).map(dd => key + semis(sc, dd));
    return { bar: b, inBar: pos - b * 8, root: key + semis(sc, r), tones, scale: sc, key, pIdx: info.pIdx, cadence: info.cadence, phraseStart: info.phraseStart, sectionStart: info.sectionStart, maqam: info.maqam };
  }

  window.MUSIC = {
    styles: Object.keys(STYLES),
    get style() { return styleId; },
    reset, compose, harmonyAt, seed,
    /** Level-ups move the key; applied at the next phrase so nothing jumps mid-phrase. */
    setTranspose(semi) { pendingTranspose = semi; },
    get scaleOf() { return section ? section.scale : null; }
  };
})();
