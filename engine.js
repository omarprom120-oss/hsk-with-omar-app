(function(){
// tone2.js — F0 + contour, ported from the validated numpy reference (py/f0.py).
// Normalized autocorrelation per 40 ms frame, candidate peaks, global Viterbi over
// candidates with an octave-jump penalty, then voiced-span trim + median smoothing.

function readWav(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let p = 12, fmt = null, data = null;
  while (p + 8 <= dv.byteLength) {
    const id = String.fromCharCode(dv.getUint8(p), dv.getUint8(p + 1), dv.getUint8(p + 2), dv.getUint8(p + 3));
    const size = dv.getUint32(p + 4, true);
    if (id === 'fmt ') {
      fmt = {
        channels: dv.getUint16(p + 10, true),
        rate: dv.getUint32(p + 12, true),
        bits: dv.getUint16(p + 22, true),
      };
    } else if (id === 'data') {
      data = new Uint8Array(buf.buffer, buf.byteOffset + p + 8, size);
    }
    p += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('bad wav');
  const n = data.byteLength / (fmt.bits / 8) / fmt.channels;
  const out = new Float32Array(n);
  const dv2 = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const off = (i * fmt.channels + c) * (fmt.bits / 8);
      v += fmt.bits === 16 ? dv2.getInt16(off, true) / 32768 : dv2.getUint8(off) / 128 - 1;
    }
    out[i] = v / fmt.channels;
  }
  return { pcm: out, rate: fmt.rate };
}

function resample(pcm, from, to) {
  if (from === to) return pcm;
  const n = Math.round(pcm.length * to / from);
  const out = new Float32Array(n);
  const step = from / to;
  for (let i = 0; i < n; i++) {
    const x = i * step;
    const i0 = Math.floor(x);
    const i1 = Math.min(pcm.length - 1, i0 + 1);
    const t = x - i0;
    out[i] = pcm[i0] * (1 - t) + pcm[i1] * t;
  }
  return out;
}

// autocorrelation of a windowed frame at lags [lagmin, lagmax], normalized by overlap
function frameCands(w, sr, lagmin, lagmax) {
  const n = w.length;
  let e = 0;
  for (let i = 0; i < n; i++) e += w[i] * w[i];
  const rms = Math.sqrt(e / n);
  if (rms < 0.008) return { rms, cands: [] };
  const r = new Float64Array(lagmax + 2);
  for (let lag = lagmin; lag <= lagmax && lag < n - 2; lag++) {
    let num = 0, d1 = 0, d2 = 0;
    for (let i = 0; i < n - lag; i++) {
      const a = w[i], b = w[i + lag];
      num += a * b; d1 += a * a; d2 += b * b;
    }
    r[lag] = num / (Math.sqrt(d1 * d2) || 1e-12);
  }
  const cands = [];
  for (let lag = lagmin + 1; lag < Math.min(lagmax, n - 2); lag++) {
    if (r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1] && r[lag] > 0.30) cands.push({ lag, r: r[lag] });
  }
  if (!cands.length) {
    let bi = lagmin, bv = -1;
    for (let lag = lagmin; lag <= Math.min(lagmax, n - 3); lag++) if (r[lag] > bv) { bv = r[lag]; bi = lag; }
    if (bv > 0.25) cands.push({ lag: bi, r: bv });
  }
  return { rms, cands };
}

function f0Track(pcm, sr, opts) {
  opts = opts || {};
  const fmin = opts.fmin || 65, fmax = opts.fmax || 460;
  const F = Math.round(0.04 * sr), H = Math.round(0.01 * sr);
  const lagmin = Math.floor(sr / fmax), lagmax = Math.ceil(sr / fmin);
  const frames = [];
  for (let s = 0; s + F <= pcm.length; s += H) {
    let m = 0;
    for (let i = 0; i < F; i++) m += pcm[s + i];
    m /= F;
    const w = new Float64Array(F);
    for (let i = 0; i < F; i++) {
      const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (F - 1));
      w[i] = (pcm[s + i] - m) * h;
    }
    const { rms, cands } = frameCands(w, sr, lagmin, Math.min(lagmax, F - 2));
    frames.push({ t: s / sr, rms, cands });
  }
  // Viterbi over candidate lags
  const states = frames.map(f => (f.cands.length ? f.cands : [{ lag: 0, r: 0 }]));
  const cost = [], back = [];
  for (let i = 0; i < states.length; i++) {
    const row = new Float64Array(states[i].length).fill(Infinity);
    const bk = new Int32Array(states[i].length).fill(-1);
    for (let j = 0; j < states[i].length; j++) {
      const emit = -2.2 * states[i][j].r;
      if (i === 0) { row[j] = emit; continue; }
      const prev = states[i - 1];
      for (let k = 0; k < prev.length; k++) {
        if (!isFinite(cost[i - 1][k])) continue;
        const a = states[i][j].lag, b = prev[k].lag;
        const tr = (a && b) ? Math.abs(12 * Math.log2(a / b)) / 6 : 0;
        const v = cost[i - 1][k] + tr + emit;
        if (v < row[j]) { row[j] = v; bk[j] = k; }
      }
    }
    cost.push(row); back.push(bk);
  }
  let j = 0, best = Infinity;
  for (let k = 0; k < cost[cost.length - 1].length; k++) if (cost[cost.length - 1][k] < best) { best = cost[cost.length - 1][k]; j = k; }
  const lags = new Array(states.length).fill(0);
  for (let i = states.length - 1; i >= 0; i--) {
    lags[i] = states[i][j].lag;
    j = back[i][j];
    if (j < 0) j = 0;
  }
  const hz = lags.map(l => (l ? sr / l : 0));
  return { times: frames.map(f => f.t), hz, rms: frames.map(f => f.rms) };
}

function median(a) {
  const b = a.slice().sort((x, y) => x - y);
  const m = b.length >> 1;
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
}

function contour(pcm, rate, points = 12, opts) {
  opts = opts || {};
  const p16 = resample(pcm, rate, 16000);
  const { hz } = f0Track(p16, 16000, opts);
  const voiced = hz.map(v => v > 0);
  const first = voiced.indexOf(true);
  if (first < 0) return null;
  let last = voiced.length - 1;
  while (last > 0 && !voiced[last]) last--;
  if (last - first < 8) return null;
  const span = hz.slice(first, last + 1);
  const med = median(span.filter(v => v > 0));
  if (!(med > 0)) return null;
  const semi = span.map(v => (v > 0 ? 12 * Math.log2(v / med) : NaN));
  for (let i = 0; i < semi.length; i++) if (!isNaN(semi[i]) && Math.abs(semi[i]) > 6) semi[i] = NaN;
  // interpolate gaps
  for (let i = 0; i < semi.length; i++) {
    if (!isNaN(semi[i])) continue;
    let a = i - 1, b = i + 1;
    while (a >= 0 && isNaN(semi[a])) a--;
    while (b < semi.length && isNaN(semi[b])) b++;
    if (a < 0 && b >= semi.length) return null;
    if (a < 0) semi[i] = semi[b];
    else if (b >= semi.length) semi[i] = semi[a];
    else { const t = (i - a) / (b - a); semi[i] = semi[a] * (1 - t) + semi[b] * t; }
  }
  const t0 = opts.trim == null ? 0.20 : opts.trim;
  const t1 = opts.trimEnd == null ? 0.12 : opts.trimEnd;
  const a0 = Math.floor(semi.length * t0), a1 = Math.ceil(semi.length * (1 - t1));
  let core = semi.slice(a0, Math.max(a0 + 6, a1));
  const k = Math.max(1, Math.floor(core.length / 18));
  const sm = core.map((v, i) => median(core.slice(Math.max(0, i - k), Math.min(core.length, i + k + 1))));
  const out = [];
  for (let j = 0; j < points; j++) {
    const s0 = Math.floor(j * sm.length / points);
    const s1 = Math.max(s0 + 1, Math.floor((j + 1) * sm.length / points));
    let acc = 0;
    for (let i = s0; i < s1; i++) acc += sm[i];
    out.push(acc / (s1 - s0));
  }
  return { shape: out, dur: (last - first) * 0.01 + 0.04, refHz: med, frames: sm.length, semi: sm };
}


// compare.js — compare a learner's pitch curve to the model's curve for the same syllable.
// Both curves arrive as 12 points in semitones (zero-meaned before comparison).
// The judgement is a comparison to the model, not a verdict on which tone was said.

function zm(a) {
  const m = a.reduce((x, y) => x + y, 0) / a.length;
  return a.map(v => v - m);
}

function corr(a, b) {
  const ma = a.reduce((x, y) => x + y, 0) / a.length;
  const mb = b.reduce((x, y) => x + y, 0) / b.length;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return num / (Math.sqrt(da * db) || 1e-9);
}

function rms(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s / a.length);
}

// Resample a curve to n points by linear interpolation.
function resampleCurve(a, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * (a.length - 1);
    const i0 = Math.floor(x), i1 = Math.min(a.length - 1, i0 + 1);
    const t = x - i0;
    out.push(a[i0] * (1 - t) + a[i1] * t);
  }
  return out;
}

function thirds(diff) {
  const n = diff.length;
  const seg = (a, b) => diff.slice(a, b).reduce((x, y) => x + y, 0) / (b - a);
  return {
    start: seg(0, Math.round(n / 3)),
    mid: seg(Math.round(n / 3), Math.round(2 * n / 3)),
    end: seg(Math.round(2 * n / 3), n),
  };
}

// verdict: 'good' | 'close' | 'off' | 'unclear'
function compare(userShape, refShape, opts) {
  opts = opts || {};
  const u = zm(resampleCurve(userShape, 12));
  const r = zm(resampleCurve(refShape, 12));
  const c = corr(u, r);
  const d = rms(u, r);
  const diff = u.map((v, i) => v - r[i]);
  const t = thirds(diff);
  // spread of the user's own curve: a flat attempt at a moving model reads as 'off'
  const spreadU = Math.sqrt(u.reduce((s, v) => s + v * v, 0) / u.length);
  const spreadR = Math.sqrt(r.reduce((s, v) => s + v * v, 0) / r.length);
  let verdict;
  const modelFlat = spreadR < 0.6;
  if (modelFlat) {
    verdict = spreadU < 1.0 ? 'good' : 'off';
  } else if (c > 0.72 && d < 1.5) verdict = 'good';
  else if (c > 0.4 && d < 2.4) verdict = 'close';
  else if (spreadU < 0.55) verdict = 'flat';
  else verdict = 'off';
  return { verdict, corr: c, dist: d, diff: t, spreadU, spreadR, user: u, ref: r };
}

const SHAPE_AR = {
  flat: 'مستوية',
  rise: 'طالعة لفوق',
  fall: 'نازلة لتحت',
  dip: 'نازلة وبعدين طالعة',
};

function describe(shape) {
  const z = zm(shape);
  const n = z.length;
  const head = z.slice(0, 3).reduce((a, b) => a + b, 0) / 3;
  const mid = z.slice(4, 8).reduce((a, b) => a + b, 0) / 4;
  const tail = z.slice(n - 3).reduce((a, b) => a + b, 0) / 3;
  const sd = Math.sqrt(z.reduce((s, v) => s + v * v, 0) / n);
  if (sd < 0.7) return 'flat';
  if (tail - head > 1.4 && mid < Math.min(head, tail) + 0.3) return 'dip';
  if (tail - head > 1.4) return 'rise';
  if (tail - head < -1.4) return 'fall';
  return 'flat';
}

// Arabic feedback: what he did, and the one move that closes the gap.
// Only claims that are true by arithmetic are made; the model's shape is shown on the chart.
function feedback(target, cmp) {
  const d = cmp.diff;
  const worst = ['start', 'mid', 'end'].sort((a, b) => Math.abs(d[b]) - Math.abs(d[a]))[0];
  const fix = (which) => {
    if (which === 'start') {
      if (d.start > 0.8) return 'ابدأ واطي شوية زي الموديل.';
      if (d.start < -0.8) return 'ابدأ عالي شوية زي الموديل.';
    }
    if (which === 'end') {
      if (d.end > 0.8) return 'في الآخر طلعت أكتر من الموديل، خلّي النهاية زي ما هي.';
      if (d.end < -0.8) return 'في الآخر ما وصلتش لنفس الطلعة، جرّب تطلع في الآخر زي الموديل.';
    }
    if (which === 'mid') {
      if (d.mid < -0.8) return 'في النص نزلت أكتر من الموديل، خلّي النص أعلى شوية.';
      if (d.mid > 0.8) return 'في النص ما نزلتش زي الموديل، جرّب تنزل شوية في النص.';
    }
    return 'جرّب تقلّد المنحنى الأخضر بالظبط.';
  };
  if (cmp.verdict === 'good') return { ok: true, text: 'مظبوط، منحناك زي الموديل.' };
  if (cmp.verdict === 'unclear') return { ok: false, text: 'مش واضح. اسمع الموديل تاني وقلّد المنحنى، وبعدين سجّل.' };
  if (cmp.verdict === 'flat') return { ok: false, text: 'قلتها مستوية. الموديل فيها حركة، اسمعها تاني وقلّد المنحنى الأخضر.' };
  return { ok: false, text: 'الحركة مش مطابقة للموديل. ' + fix(worst) };
}


window.HSK={readWav,resample,f0Track,contour,median,compare,feedback,describe,corr,rms,zm,resampleCurve};
})();
