// 발성 판별(흉성·믹스·두성), 모음, 포먼트. 순수 함수. 브라우저에서는 formant.js, net.js 다음에 넣는다
//  - 발성: 가수 20명이 같은 노래를 보통 목소리·믹스·가성으로 부르고 음소마다 사람이 표시한 녹음(GTSinger)으로 맞춘 작은 신경망
//    음높이로 찍지 않게, 같은 높이에서 세 발성의 비중을 같게 두고 학습했다
//    배음 세기(H1~H8), 높은 띠의 세기, 배음이 숨소리 위로 또렷한 정도, 음높이를 본다. 본인의 흉성·가성을 들려주면(ref) 그것과 견준다
//    소리를 세게 내거나 마이크가 밝으면 배음이 세져서 가성도 흉성처럼 보인다. 그래서 세기와 마이크 음색을 바꿔 가며 학습했다
//    맞추기에서는 말하는 목소리(낮음)와 가성(높음)을 받으므로, 본인 기준이 있는 신경망은 기준끼리 높이가 다른 상태로 학습했다
//  - 모음: 배음 꼭대기를 이은 곡선을 보는 신경망. 같은 녹음의 모음에, 한국어 단모음 실측 포먼트(한국음향학회지 23-6 2004, 말소리와 음성과학 9-2 2017)로
//    만든 소리를 더해 맞췄다. 녹음의 한국어 '어·으'는 표시가 틀린 짧은 토막이 많아 그것만으로는 배울 수 없었다. 본인의 모음(ref.v)이 있으면 그것과도 견준다
(function (root) {
  const lpcFormants = typeof module === 'object' ? require('./formant.js').lpcFormants : root.lpcFormants, N = typeof module === 'object' ? require('./net.js').VOICE_NET : root.VOICE_NET;
  const P = d => Math.exp(d * .2302585), dB = x => 10 * Math.log10(x + 1e-20), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  // ---- 배음 재기: h 봉우리, e 둘레 에너지, fl 배음 사이 바닥(숨소리·잡음). 모두 dB ----
  function harmonics(db, k, f0, top = 10400) {
    let f = f0, best = -Infinity;
    for (let j = -6; j <= 6; j++) { const g = f0 * (1 + j * .004); let s = 0; for (let n = 1; n <= 8 && n * g < 3000; n++) s += Math.max(-110, db[Math.round(n * g / k)] ?? -110); if (s > best) { best = s; f = g; } }
    const h = [], e = [], fl = [], end = Math.min(top, (db.length - 2) * k - f);
    for (let n = 1; n * f < end && n <= 60; n++) {
      let m = -200, p = 0, q = 0, c = 0;
      for (let i = Math.ceil((n - .38) * f / k); i <= (n + .38) * f / k; i++) { p += P(db[i]); if (Math.abs(i * k / f - n) <= .2 && db[i] > m) m = db[i]; }
      for (let i = Math.round((n + .42) * f / k); i <= (n + .58) * f / k; i++) { q += P(db[i]); c++; }
      h.push(m); e.push(dB(p)); fl.push(dB(q / c));
    }
    return { f, h, e, fl };
  }
  const band = (H, a, b) => { let s = 0; for (let i = 0; i < H.e.length; i++) { const f = (i + 1) * H.f; if (f >= a && f < b) s += P(H.e[i]); } return dB(s); };
  const clear = (H, a, b) => { let s = 0, c = 0; for (let i = 0; i < H.h.length; i++) { const f = (i + 1) * H.f; if (f >= a && f < b) { s += Math.min(35, H.h[i] - H.fl[i]); c++; } } return c ? s / c : 0; };
  function clarity(H, amb, k) { // 배음이 숨소리 위로 얼마나 또렷한가
    const n5 = clear(H, 5000, 8000);
    // 고음이 잘린 마이크이거나, 위쪽 바닥이 숨소리가 아니라 방의 소음이면 5kHz 위는 근거로 쓰지 않는다
    let s = 0, c = 0, a = 0; for (let i = 0; i < H.fl.length; i++) { const f = (i + 1) * H.f; if (f >= 5000 && f < 8000) { s += H.fl[i]; c++; a += amb ? amb[Math.min(amb.length - 1, Math.round((i + 1.5) * H.f / k))] : -200; } }
    const wide = c > 2 && s / c > -135 && !(n5 < 13 && s / c < a / c + 4);
    return { wide, n2: clear(H, 1500, 3000), n3: clear(H, 3000, 5000), n5 };
  }
  // ---- 신경망 ----
  const load = n => { const [A, B, C, D, L] = n.w.map(([q, t]) => { const b = atob(t); return Float32Array.from(new Int16Array(Uint8Array.from(b, c => c.charCodeAt(0)).buffer), v => v * q); }); return { ...n, A, B, C, D, L }; };
  const NR_ = N.reg.map(load), NO = N.regc.map(load), NV = N.vow.map(load), NW = N.vowc.map(load);
  function run(nets, x) { // 여러 신경망의 평균 확률
    const K = nets[0].K, out = new Array(K).fill(0);
    for (const { p, H, A, B, C, D, L } of nets) {
      const h = new Float64Array(H), o = Array.from(D);
      for (let k = 0; k < H; k++) { let u = B[k]; for (let j = 0; j < p; j++) u += A[k * p + j] * x[j]; h[k] = Math.tanh(u); }
      for (let c = 0; c < K; c++) { for (let k = 0; k < H; k++) o[c] += C[c * H + k] * h[k]; for (let j = 0; j < p; j++) o[c] += L[c * p + j] * x[j]; }
      const m = Math.max(...o), e = o.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b); e.forEach((v, c) => out[c] += v / s / nets.length);
    }
    return out;
  }
  const EB = [[800, 1200], [1200, 1800], [1800, 2400], [2400, 3200], [3200, 4200], [4200, 5500], [5500, 8000]], CB = [[250, 900], [900, 1600], [1600, 2500], [2500, 3600], [3600, 5000], [5000, 8000]], EF = Array.from({ length: 22 }, (_, i) => 220 * (5600 / 220) ** (i / 21));
  const HI = [14, 20], FLAG = 23; // 5kHz 위를 보는 칸 두 개와 "5kHz 위를 못 씀" 표시
  function voiceVec(H, nar) { // 발성 신경망의 입력 24개
    const { e, h, fl, f } = H, tot = dB(e.reduce((s, v) => s + P(v), 0)), x = [];
    for (let n = 0; n < 8; n++) x.push(clamp((e[n] ?? -200) - tot, -45, 0) / 10);
    for (const [a, b] of EB) x.push(nar && a >= 5000 ? 0 : clamp(band(H, a, b) - tot, -65, 0) / 12 + 2);
    for (const [a, b] of CB) { let s = 0, c = 0; if (!(nar && a >= 5000)) for (let i = 0; i < h.length; i++) { const g = (i + 1) * f; if (g >= a && g < b) { s += clamp(h[i] - fl[i], 0, 38); c++; } } x.push(c ? s / c / 10 - 1 : 0); }
    const lf = Math.log2(f / 300); x.push(lf * 1.5, lf * lf * 2, nar ? 1 : 0); return x;
  }
  function mouthVec(H, nar) { // 모음 신경망에 더하는 배음 곡선 22개
    const { e, f } = H, n = e.length, mx = Math.max(...e.slice(0, Math.max(3, Math.ceil(4000 / f))));
    return EF.map(g => { if (nar && g >= 5000) return 0; const u = g / f - 1, i = Math.min(n - 1, u | 0), j = Math.min(n - 1, i + 1), v = u <= 0 ? e[0] : e[i] + (e[j] - e[i]) * Math.min(1, u - i); return clamp(v - mx, -45, 0) / 12 + 1.5; });
  }
  // 가성은 여리게 낼 때와 세게 낼 때가 많이 다르다. 본인의 여린 가성(b)과 센 가성(c) 사이에서 지금 소리와 가장 가까운 곳을 찾는다
  const NS = 21; // 견주는 데 쓰는 칸 수. 음높이와 표시 칸은 뺀다
  function nearFalsetto(x, b, c) { let u = 0, d = 0; for (let j = 0; j < NS; j++) { const g = c[j] - b[j]; u += (x[j] - b[j]) * g / N.sd[j]; d += g * g / N.sd[j]; } u = clamp(u / (d + 1e-6)); return [u, b.map((v, j) => v + (c[j] - v) * u)]; }
  const away = (x, a) => { let s = 0; for (let j = 0; j < NS; j++) s += (x[j] - a[j]) ** 2 / N.sd[j]; return Math.min(4, Math.sqrt(s / NS)); };
  // 흉성, 믹스, 두성일 확률. ref: 본인의 흉성(a)·여린 가성(b)·센 가성(c) 평균. 없으면 여러 가수의 평균과 견준다
  function registerOf(x, ref) {
    const nar = x[FLAG] === 1; let a = ref ? ref.a : nar ? N.an : N.a, b = ref ? ref.b : nar ? N.bn : N.b, c = ref && (ref.c || ref.b), near = 0;
    if (ref && nar && !ref.nar) { a = [...a]; b = [...b]; c = [...c]; for (const j of HI) a[j] = b[j] = c[j] = 0; a[FLAG] = b[FLAG] = c[FLAG] = 1; }
    if (ref) [near, b] = nearFalsetto(x, b, c);
    const o = [...x]; let n = 0, d = 0; for (let j = 0; j < x.length; j++) o.push(x[j] - a[j]); for (let j = 0; j < x.length; j++) { o.push(x[j] - b[j]); const u = b[j] - a[j]; n += (x[j] - a[j]) * u; d += u * u; }
    o.push(n / (d + .5) * 2 - 1); if (ref) { const da = away(x, a), db = away(x, b); o.push(da, db, da - db, near); } const p = run(ref ? NO : NR_, o), low = clamp(-7.37 - x[21] * 8, 0, 24); // 솔3(196Hz)보다 낮으면 낮을수록 흉성으로 기운다
    p[1] *= 1.15; p[0] *= Math.exp(low * .35); const s = p[0] + p[1] + p[2]; return p.map(v => v / s); // 믹스는 가운데라 양옆에 확률을 뺏긴다. 세 발성을 고르게 맞히도록 조금 올린다
  }
  // 기울기를 뺀 곡선 모양. 마이크가 밝거나 소리를 세게 내도 그대로인 것을 본다
  const flat = e => { let y = 0, xy = 0; for (let i = 0; i < 20; i++) { y += e[i]; xy += i * e[i]; } const b = (20 * xy - 190 * y) / 13300, a = (y - b * 190) / 20; return e.slice(0, 20).map((v, i) => v - a - b * i); };
  const dist = (a, b, n) => { let s = 0; for (let j = 0; j < n; j++) s += (a[j] - b[j]) ** 2; return Math.sqrt(s / n); };
  // 아 에 이 오 우 어 으일 확률. ref.v: 본인이 낸 일곱 모음의 곡선(T)과 그때의 높이(lf)
  // 고음이 약한 여린 소리에서는 우와 어가 오와 비슷해져 오로 쏠린다. 그런 소리로 배운 신경망을 함께 쓰고, 본인 모음이 없을 때는 오의 몫을 조금 줄인다
  const even = p => { const o = p.map((u, i) => i === 3 ? u * .9 : u), s = o.reduce((c, u) => c + u); return o.map(u => u / s); };
  function vowelOf(x, H, ref) {
    const nar = x[FLAG] === 1, e = mouthVec(H, nar), p = run(NV, [...x, ...e]), v = ref && ref.v; if (!v) return even(p);
    const T = nar ? v.T.map(t => t.map((u, j) => EF[j] >= 5000 ? 0 : u)) : v.T, g = flat(e), d1 = T.map(t => dist(e, t, 22)), d2 = T.map(t => dist(g, flat(t), 20)), a = Math.min(...d1), b = Math.min(...d2);
    const q = run(NW, [...x, ...e, ...e.map((u, j) => u - T.reduce((s, t) => s + t[j], 0) / 7), v.lf, ...d1.map(u => (u - a) * 2), ...d2.map(u => (u - b) * 2), a, b]);
    const o = p.map((u, i) => (u + 1e-4) ** .2 * (q[i] + 1e-4) ** .8), s = o.reduce((c, u) => c + u); return o.map(u => u / s);
  }
  // 세 확률 → 두성의 몫(0 흉성 ~ 1 두성). 믹스는 흉성과 두성을 반씩으로 친다. 여러 가수의 흉성은 .2, 가성은 .8쯤에 온다
  // 본인 기준이 있으면(ref.z: 본인의 흉성과 가성이 이 눈금의 어디에 오나 [가운데, 사이]) 본인의 흉성과 가성이 양쪽 끝으로 가게 눈금을 옮긴다
  // AT: 흉성을 두성으로, 가성을 흉성으로 잘못 읽는 일이 비슷하게 나오는 자리. 여리게 부르거나 방이 시끄러우면 두성 쪽으로 밀리는 것까지 넣고 정했다
  const GAIN = 2.2, OWN = .7, FREE = 2.8, AT = .3, lean = ([c, m, f]) => Math.log((f + m / 2 + 1e-3) / (c + m / 2 + 1e-3));
  function headShare(p, ref) {
    const z = ref && ref.z, [g, at] = z ? [clamp(GAIN * (1 - OWN) + OWN * 4 / Math.max(.6, z[1]), 1.4, 3.4), clamp(z[0], -.8, .8) * OWN + AT] : [ref ? GAIN : FREE, AT];
    return 1 / (1 + Math.exp(-g * (lean(p) - at)));
  }
  const med = a => [...a].sort((p, q) => p - q)[a.length >> 1];
  function ownScale(ref, chest, soft, strong) { // 맞추기 때 낸 소리(0.25초씩 묶은 입력들)로 ref.z를 구한다
    const at = Z => med(Z.map(X => { const p = [0, 0, 0]; for (const x of X) registerOf(x, ref).forEach((v, i) => p[i] += v / X.length); return lean(p); })), a = at(chest), b = at(soft), c = at(strong), f = Math.min(b, c) * .7 + Math.max(b, c) * .3;
    return [(a + f) / 2, f - a].map(v => +v.toFixed(3));
  }
  // 발성 신경망(vnet.js)의 세 확률 → 두성의 몫. ref.net: 맞추기 때 본인의 흉성과 가성 가운데가 온 자리. 그 자리가 0.5 쪽으로 오게 조금 옮긴다
  const netShare = (p, ref) => 1 / (1 + Math.exp(-1.1 * (lean(p) - .1 - .4 * (ref?.net ?? 0))));
  const netScale = (chest, soft, strong) => { const u = p => { const s = p[0] + p[1] + p[2] || 1; return lean(p.map(v => v / s)); }, a = med(chest.map(u)), b = u(soft), c = u(strong), f = Math.min(b, c) * .7 + Math.max(b, c) * .3; return f - a < 1 ? 0 : +clamp((a + f) / 2, -1, 1).toFixed(3); };
  // ---- 포먼트: 가능한 입 모양과 성대 소리를 모두 맞춰 보고 가장 그럴듯한 F1·F2를 구한다 ----
  const STEP = 25, TOP = 4000, NR = 11, RD = Float32Array.from({ length: NR }, (_, i) => .5 + i * .23), BW = [90, 110, 160, 230, 300], TRACTS = [];
  const gain = (f, F) => F.reduce((a, c, k) => { const b = BW[k] * BW[k] / 4; return a + dB((c * c + b) ** 2 / (((f - c) ** 2 + b) * ((f + c) ** 2 + b))); }, 0);
  for (const s of [1, 1.17]) for (const f1 of [290, 350, 420, 500, 600, 720, 860]) for (const f2 of [750, 930, 1150, 1450, 1800, 2200]) {
    if (f2 < f1 + 180) continue;
    const F = [f1, f2, 2600, 3500, 4500].map(x => x * s);
    TRACTS.push({ l1: Math.log(F[0]), l2: Math.log(F[1]), F, g: Float32Array.from({ length: TOP / STEP + 2 }, (_, i) => gain(i * STEP, F)) });
  }
  // LF 성문 모형의 배음 세기를 짧은 식으로 근사. H1-H2 = -7.6 + 11.1Rd (Fant 1995)
  const SRC = Array.from(RD, rd => {
    const na = 1 / (2 * Math.PI * (4.8 * rd - 1) / 100), c = n => -dB(n * n) - dB(1 + (n / na) ** 2);
    return Float32Array.from({ length: 64 }, (_, i) => i ? c(i + 1) - c(2) : 11.1 * rd - 7.6);
  });
  function fitTract(H, k, mem, dt = .05) {
    const h = []; for (let i = 0; i < H.h.length && (H.f * (i + 1) < TOP - 100); i++) { const w = 2 * Math.max(3 * k, H.f * .28) / k, fl = P(H.fl[i]), p = P(H.e[i]) - fl * .76 * H.f / k; h.push({ n: i + 1, f: (i + 1) * H.f, db: dB(Math.max(p, 1e-20)), floor: H.fl[i] + dB(w) + 3, heard: p > fl * w * 3 }); }
    const K = h.length; if (h.filter(x => x.heard).length < 3 || !h[0].heard) return null;
    const wt = h.map(x => (x.f < 2500 ? 1 : .5) * (x.n <= 2 ? 1.5 : 1)), y = new Float64Array(K), E = new Float64Array(TRACTS.length * NR).fill(60); let lo = Infinity, sw = 0;
    for (let i = 0; i < K; i++) if (h[i].heard) sw += wt[i];
    const scale = 1 / (24.5 * Math.max(1, Math.sqrt(sw / 8))); // 배음이 많아도 서로 독립이 아니므로 확신을 덜어 낸다
    TRACTS.forEach((t, j) => {
      if (t.F[0] < H.f * .9) return; // 노래할 때 F1은 대개 f0보다 낮아지지 않는다
      for (let i = 0; i < K; i++) { const u = h[i].f / STEP, q = u | 0; y[i] = (h[i].heard ? h[i].db : h[i].floor) - t.g[q] - (u - q) * (t.g[q + 1] - t.g[q]); }
      for (let r = 0; r < NR; r++) {
        const s = SRC[r]; let c = 0, e = 0;
        for (let i = 0; i < K; i++) if (h[i].heard) c += wt[i] * (y[i] - s[i]);
        c /= sw;
        for (let i = 0; i < K; i++) {
          let d = y[i] - s[i] - c; if (!h[i].heard && d > 0) continue; // 안 들린 배음은 "바닥보다 작다"는 정보로만 쓴다
          d = Math.abs(d); e += wt[i] * (d < 8 ? d * d : 64 + 4 * (d - 8)); // 방 울림으로 꺼진 배음 하나에 끌려가지 않게
        }
        E[j * NR + r] = e * scale + ((RD[r] - 1.45) / .75) ** 2 / 2;
      }
    });
    // 비브라토로 배음이 조금씩 움직이면 그때마다 입 모양의 다른 자리를 비춘다. 최근 0.2초를 모아 보면 더 정확하고 덜 흔들린다
    let A = E; if (mem) { const a = mem.E ? 1 - Math.exp(-dt / .2) : 1; A = mem.E ||= new Float64Array(E.length); for (let i = 0; i < E.length; i++) A[i] += a * (E[i] - A[i]); }
    for (const v of A) if (v < lo) lo = v;
    let z = 0, a = 0, b = 0, c = 0, b2 = 0, c2 = 0; const sharp = mem ? 1.5 : 1;
    for (let i = 0; i < A.length; i++) { if (A[i] > lo + 9) continue; const p = Math.exp((lo - A[i]) * sharp), t = TRACTS[i / NR | 0]; z += p; a += p * RD[i % NR]; b += p * t.l1; b2 += p * t.l1 * t.l1; c += p * t.l2; c2 += p * t.l2 * t.l2; }
    const sd = (m, q) => Math.sqrt(Math.max(0, q / z - (m / z) ** 2));
    return { rd: a / z, f1: Math.exp(b / z), f1Sd: sd(b, b2), f2: Math.exp(c / z), f2Sd: sd(c, c2) };
  }
  // 입 모양의 울림 곡선(화면용). 가장 높은 곳이 0dB
  function tractCurve(f1, f2, fs) { const F = [f1, f2, 2750, 3600, 4600], g = fs.map(f => f > 5200 ? null : gain(f, F) - Math.max(0, Math.log2(f / 250)) * 5), m = Math.max(...g.filter(v => v !== null)); return g.map(v => v === null ? null : v - m); }
  // db: 스펙트럼(dB), pcm: 최근 파형, amb: 조용할 때의 스펙트럼(없어도 된다), mem: 같은 음을 부르는 동안 이어서 넘기는 빈 객체
  // pos: 0 흉성 ~ 1 두성. d: H1-H2(dB). p: F1 자리(0이면 H1, 1이면 H2). firm: 성대 붙음 0~1. ring: 2.3~3.4kHz가 보통보다 얼마나 센지 0~1
  // still: 움직이는 음을 곧게 편 스펙트럼 { db, f }. 있으면 발성은 그것으로 정한다
  function analyzeVoice({ db, binHz: k, pcm, sr, f0, amb, mem, dt, ref, still }) {
    const none = { head: null, conf: 0, F: [null, null, null], sd: [1, 1], ring: 0, firm: null, d: 0, p: null, raw: null, pr: null, vw: null, x: null, e: null };
    if (!(f0 > 70 && f0 < 1100)) return none;
    const H = harmonics(db, k, f0); if (H.h.length < 5 || H.h[0] - H.fl[0] < 6) return none;
    const q = clarity(H, amb, k), t = fitTract(H, k, mem, dt), d = H.e[0] - H.e[1];
    const firm = clamp(((q.wide ? (q.n5 - 7) / 16 : (q.n3 - 9) / 20) + (q.n2 - 12) / 20) / 2), nar = ref?.nar || !q.wide, x = voiceVec(H, nar), S = still ? harmonics(still.db, k, still.f) : H, xs = S === H || S.h.length < 5 ? x : voiceVec(S, nar), pr = registerOf(xs, ref);
    const e = (a, b) => { let v = 0; for (let i = Math.ceil(a / k); i <= b / k && i < db.length; i++) v += P(db[i]); return v; };
    let ring = 0, over = 0; if (t) { const F = [t.f1, t.f2, 2700, 3600, 4600]; let up = 0, dn = 0; for (let n = 1; n * H.f < 3400 && n < 64; n++) { const f = n * H.f; if (f < 2000 || f > 2300) { const v = P(gain(f, F) + SRC[2][n - 1]); f < 2000 ? dn += v : up += v; } } over = dB(e(2300, 3400)) - dB(e(H.f * .6, 2000)) - dB(up) + dB(dn); ring = clamp((over - 2) / 12); }
    return { head: headShare(pr, ref), pr, vw: vowelOf(x, H, ref), x: xs, e: mouthVec(H, x[FLAG] === 1), conf: Math.max(...pr), F: t ? [t.f1, t.f2, H.f < 230 && pcm ? pickF3(lpcFormants(pcm, sr), t.f2) : null] : [null, null, null], sd: t ? [t.f1Sd, t.f2Sd] : [1, 1], ring, firm, d, p: t ? Math.log2(t.f1 / H.f) : null, raw: { wide: q.wide, over, n2: q.n2, n5: q.n5, f0: H.f } };
  }
  const pickF3 = (l, f2) => l.find(x => x.f > Math.max(2100, f2 * 1.12) && x.f < 3500 && x.bw < 450)?.f ?? null;
  Object.assign(root, { analyzeVoice, tractCurve, headShare, ownScale, netShare, netScale, _reg: { harmonics, fitTract, clarity, band, voiceVec, registerOf, vowelOf, mouthVec, run } });
})(typeof module === 'object' ? module.exports : window);
