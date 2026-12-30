// ---- 비브라토 ----
// 화면용 음높이는 0.09초를 뭉뚱그려 재므로 빠른 떨림이 실제보다 얕게 나온다. 비브라토는 여기서 5ms마다 따로 잰다
// 1. tracer: 두 주기 남짓한 짧은 구간끼리 견줘 음높이를 촘촘히 따라간다
// 2. vibFit: 느리게 움직이는 음(미끄러짐)을 걷어 내고 사인 곡선을 맞춰 속도와 폭을 구한다
// 3. vibCycles: 한 번 한 번의 길이와 폭을 재서 얼마나 일정한지 본다
const VH = .005; // 음높이를 재는 간격(초)
function tracer() {
  let P = [], T = 0, end = -9, y = null; // P: [{t, c}] c는 440Hz에서 떨어진 센트
  // x: 최근 파형, f: 화면에서 찾은 높이(Hz) 또는 null, t: x의 끝 시각(초)
  function push(x, f, sr, t) {
    const lost = !f; if (lost) { if (!T || t - end > .1) { T = 0; return P; } f = sr / T; } // 화면의 음이 잠깐 끊겨도 주기가 또렷하면 이어서 잰다
    const n = x.length, w = 2 * Math.PI * f * .6 / sr, cw = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al, b0 = (1 + cw) / 2 / a0, a1 = -2 * cw / a0, a2 = (1 - al) / a0;
    if (y?.length !== n) y = new Float64Array(n); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    const back = Math.min(n / sr - .06, T && t - end < .25 ? t - end : .11), from = Math.max(0, n - Math.ceil((back + .06) * sr)); // 새로 들어온 부분만 잰다. 소리가 막 났을 때는 찾는 데 걸린 시간만큼 거슬러 올라가 첫머리부터 잰다
    for (let i = from; i < n; i++) { const v = b0 * (x[i] - 2 * x1 + x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } // 웅웅거림이 주기를 흔들지 않게 음보다 낮은 소리를 걷어 낸다
    if (!T || t - end > .25 || Math.abs(Math.log2(sr / T / f)) > .25) T = sr / f;
    const st = Math.max(end + VH, t - back); let bad = 0;
    for (let q = Math.ceil(st / VH) * VH; q <= t + 1e-6; q += VH) {
      const e = n - Math.round((t - q) * sr), r = lag(y, e, T, sr, from); if (!r) { if (++bad > 3) { T = sr / f; bad = 0; } continue; } bad = 0; T = r[0];
      if (Math.abs(Math.log2(sr / T / f)) > .3) { T = sr / f; continue; }
      P.push({ t: q - (r[1] + r[2]) / 2 / sr, c: 1200 * Math.log2(sr / T / 440), w: r[1] / sr, l: r[2] / sr });
    }
    if (!lost || P.length && P[P.length - 1].t > end) end = t; while (P.length && P[0].t < t - 12) P.shift(); return P;
  }
  function lag(y, e, T0, sr, from) { // e에서 끝나는 구간과 한 주기 앞을 견준다. 주기가 짧으면 여러 주기 앞과 견줘 더 곱게 잰다. [주기, 구간 길이, 견준 거리]
    const W = Math.round(Math.max(T0 * 2, sr * .013)), k = Math.max(1, Math.round(sr * .006 / T0));
    const at = (lo, hi, st) => { if (e - W - hi - 1 < from) return null; let bi = -1, bv = -2; const r = []; for (let d = lo; d <= hi; d++) { let xy = 0, xx = 0, yy = 0; for (let i = e - W; i < e; i += st) { const u = y[i], v = y[i - d]; xy += u * v; xx += u * u; yy += v * v; } const v = xy / Math.sqrt(xx * yy + 1e-20); r.push(v); if (v > bv) { bv = v; bi = r.length - 1; } } if (bi < 1 || bi > r.length - 2) return null; const [p, q, s] = [r[bi - 1], r[bi], r[bi + 1]], u = p - 2 * q + s; return [lo + bi + (u < 0 ? (p - s) / 2 / u : 0), bv]; };
    const a = at(Math.floor(T0 * .955) - 1, Math.ceil(T0 * 1.045) + 1, T0 > 120 ? 2 : 1); if (!a || a[1] < .6) return null; if (k === 1) return [a[0], W, a[0]];
    const b = at(Math.floor(a[0] * k - 1.5), Math.ceil(a[0] * k + 1.5), 1); return b && b[1] > .5 ? [b[0] / k, W, b[0]] : [a[0], W, a[0]];
  }
  return { push, get P() { return P; }, reset() { P = []; T = 0; end = -9; } };
}
// 짧은 구간으로 재면서 얕아진 만큼 되돌리는 값
const sinc_ = x => x < 1e-6 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x), vibLoss = (p, r) => sinc_(r * p.w) * sinc_(r * p.l);
function solve_(A, b) { const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; const d = A[i][i] || 1e-12; for (let j = i + 1; j < n; j++) { const m = A[j][i] / d; for (let k = i; k < n; k++) A[j][k] -= m * A[i][k]; b[j] -= m * b[i]; } } for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) b[i] -= A[i][k] * b[k]; b[i] /= A[i][i] || 1e-12; } return b; }
// p: 이어진 음높이. 반환 { r: 초당 횟수, e: ±센트, q: 사인 곡선에 가까운 정도 0~1, c: 중심 센트, ph } 또는 null
function vibFit(p, lo = 3, hi = 10) {
  if (p.length < 60) return null; const n0 = p.length; p = p.filter((_, i) => i % 2 === 0); // 맞출 때는 10ms 간격이면 넉넉하다
  const t0 = p[0].t, L = p[p.length - 1].t - t0, m = (2 * t0 + L) / 2, N = p.length; if (L < .45 || n0 * VH < L * .75) return null;
  lo = Math.max(lo, 2 / L); if (lo >= hi) return null;
  const u = p.map(q => (q.t - m) / L * 2), w = u.map(v => .15 + .85 * Math.cos(Math.PI / 2 * Math.min(1, Math.abs(v))) ** 2), fit = (r, nb = 3) => { // 음의 이동(이차 곡선) + 사인 곡선을 한꺼번에 맞춘다
    const K = r ? nb + 2 : nb, A = Array.from({ length: K }, () => new Array(K).fill(0)), b = new Array(K).fill(0), z = new Array(K);
    for (let i = 0; i < N; i++) { z[0] = 1; z[1] = u[i]; z[2] = u[i] * u[i]; if (r) { const h = 2 * Math.PI * r * (p[i].t - m); z[nb] = Math.cos(h); z[nb + 1] = Math.sin(h); } for (let j = 0; j < K; j++) { const g = w[i] * z[j]; for (let k = j; k < K; k++) A[j][k] += g * z[k]; b[j] += g * p[i].c; } }
    for (let j = 0; j < K; j++) for (let k = 0; k < j; k++) A[j][k] = A[k][j]; const x = solve_(A, b); let s = 0; for (let i = 0; i < N; i++) { let v = x[0] + x[1] * u[i] + x[2] * u[i] * u[i]; if (r) { const h = 2 * Math.PI * r * (p[i].t - m); v += x[nb] * Math.cos(h) + x[nb + 1] * Math.sin(h); } s += w[i] * (p[i].c - v) ** 2; }
    return { s, x };
  };
  const base = fit(0).s; let br = 0, bs = 1e18; const step = Math.min(.4, .3 / L), S_ = []; for (let r = lo; r <= hi + 1e-9; r += step) { const s = fit(r).s; S_.push([r, s]); if (s < bs) { bs = s; br = r; } }
  if (br <= lo + 1e-9 || br >= hi - step) { const i = S_.findIndex(v => v[0] === br); if (i === 0 && S_[1] && S_[1][1] > S_[0][1] && lo > 2 / L + 1e-6 || i === S_.length - 1) return null; }
  for (let d = step / 2; d > .01; d /= 2) for (const r of [br - d, br + d]) { const s = fit(r).s; if (s < bs) { bs = s; br = r; } }
  const o = fit(br), a = Math.hypot(o.x[3], o.x[4]), g = vibLoss(p[N >> 1], br); return { r: br, e: a / g, q: base > 0 ? 1 - o.s / base : 0, c: o.x[0], ph: Math.atan2(o.x[4], o.x[3]), m };
}
const isVib = v => !!v && v.e >= 15 && v.e < 260 && v.q > .55; // 눈에 띄는 떨림이 고르게 되풀이될 때만 비브라토로 본다
// 한 번씩 나눠 본다. 반환 { n: 횟수, jr: 길이가 들쭉날쭉한 정도, je: 폭이 들쭉날쭉한 정도 }
function vibCycles(p, r) {
  const h = Math.max(1, Math.round(.09 / r / VH)), N = p.length, s = p.map((_, i) => { let a = 0, n = 0; for (let j = Math.max(0, i - h); j <= Math.min(N - 1, i + h); j++) { a += p[j].c; n++; } return a / n; }), X = [];
  const g = Math.round(.32 / r / VH); for (let i = g; i < N - g; i++) for (const d of [1, -1]) { let ok = true; for (let j = i - g; ok && j <= i + g; j++) if (d * s[j] > d * s[i] || j < i && s[j] === s[i]) ok = false; if (ok) { const [a, b, c] = [s[i - 1], s[i], s[i + 1]], u = a - 2 * b + c, k = u ? (a - c) / 2 / u : 0; X.push({ t: p[i].t + k * VH, v: b - (a - c) * k / 4, d }); } }
  const Y = X.filter((v, i) => !i || v.d !== X[i - 1].d); if (Y.length < 5) return null;
  const T = [], E = []; for (let i = 2; i < Y.length; i++) { T.push(Y[i].t - Y[i - 2].t); E.push(Math.abs(Y[i - 1].v - (Y[i].v + Y[i - 2].v) / 2) / 2); }
  const cv = a => { const m = avg(a); return Math.sqrt(avg(a.map(v => (v - m) ** 2))) / m; }; return { n: T.length / 2, jr: cv(T), je: cv(E) };
}
const vibEven = c => c ? Math.max(0, Math.min(1, 1 - Math.max(0, c.jr - .03) * 4.5 - Math.max(0, c.je - .08))) : 0;
// 한 음 전체: 0.8초씩 훑어 비브라토가 이어진 구간을 찾고, 그 안에서 평균을 낸다
function vibNote(P, t0, t1, lo = 3, hi = 10, span = .8) {
  const all = P.filter(q => q.t >= t0 && q.t < t1); if (all.length < 60) return { on: 0, r: null, e: null, even: 0, c: all.length ? median(all.map(q => q.c)) : null };
  const L = Math.min(span, (t1 - t0) * .95), hop = Math.min(.1, (t1 - t0 - L) / 4 + .01), F = []; for (let a = t0; a <= t1 - L + 1e-6; a += hop) { const v = vibFit(all.filter(q => q.t >= a && q.t < a + L), lo, hi); F.push({ a, v, ok: isVib(v) }); }
  const G = F.filter(f => f.ok), mark = all.map(q => G.some(f => q.t >= f.a && q.t < f.a + L)); if (!G.length) return { on: 0, r: null, e: null, even: 0, c: median(all.map(q => q.c)) };
  const V = all.filter((_, i) => mark[i]), W = G.map(f => f.v.q), sw = W.reduce((a, b) => a + b, 0), wm = k => G.reduce((s, f, i) => s + f.v[k] * W[i], 0) / sw, r = median(G.map(f => f.v.r)), e = wm('e');
  let run = [], best = []; for (const q of V) { if (run.length && q.t - run[run.length - 1].t > .03) run = []; run.push(q); if (run.length > best.length) best = run; }
  return { on: V.length * VH / (t1 - t0), r, e, even: vibEven(vibCycles(best, r)), c: wm('c') };
}
// 비브라토 음의 점수. n.v: { r: 목표 속도, tol: 만점으로 보는 차이 }, P: 그 음 동안의 음높이(시각은 연습 시작부터), lag: 노래가 밀린 시간
// 느린 떨림은 한 번이 길어서 더 길게 잘라 봐야 속도를 알 수 있다. 어긋난 속도로 점수가 줄어드는 폭도 목표에 견줘서 정한다
const vibSpan = T => Math.max(.8, 3.4 / T), vibLo = T => Math.max(.5, T * .45), vibHi = T => Math.min(11, T * 1.9), vibOff = T => Math.min(1.5, T * .375);
const ramp_ = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));
function scoreVib(n, P, a4 = 440, lag = 0) {
  const T = n.v.r, z = vibNote(P, n.t0 + .15 + lag, n.t1 + .05 + lag, vibLo(T), vibHi(T), vibSpan(T)); n.vib = z;
  n.dev = z.c === null ? null : Math.max(-200, Math.min(200, z.c - 1200 * Math.log2(a4 / 440) - (n.m - 69) * 100));
  n.score = !z.r ? 0 : 100 * Math.min(1, z.on / .8) * (.3 * (1 - ramp_(Math.abs(z.r - T), n.v.tol, n.v.tol + vibOff(T))) + .2 * ramp_(z.e, 10, 25) * (1 - ramp_(z.e, 110, 200)) + .25 * z.even + .25 * (1 - ramp_(Math.abs(n.dev), 25, 100)));
  return n;
}
