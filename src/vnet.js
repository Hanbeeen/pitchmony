// 발성 신경망. 최근 0.2초의 소리를 10ms마다 80칸 스펙트럼으로 바꿔 흉성·믹스·두성일 확률을 낸다. 순수 함수. vnet-data.js 다음에 넣는다
//  - 음높이를 몰라도 되고, 칸마다의 평균을 빼므로 소리 크기와도 무관하다. 마이크 음색과 소음을 바꿔 가며 학습했다
//  - 배운 자료: 세 발성을 표시한 가수 20명(GTSinger), 성대 접촉 신호로 흉성·두성을 확인한 일반인(Saarbrücken Voice Database), 벨팅과 성악 발성(VocalSet). 큰 음성 모델(HuBERT)의 중간값도 함께 흉내 내게 했다
(function (root) {
  const E = typeof module === 'object' ? require('./vnet-data.js').VNET : root.VNET, NM = 80; let L = 64;
  const raw = s => { const b = atob(s), o = new Int8Array(b.length); for (let i = 0; i < o.length; i++) o[i] = b.charCodeAt(i) << 24 >> 24; return o; };
  // w: 출력 칸마다 배율이 따로 있는 8비트 값
  const open = ({ w, q, b, n }) => { const v = raw(w), o = new Float32Array(v.length), k = v.length / n; for (let i = 0; i < v.length; i++) o[i] = v[i] * q[i / k | 0]; return { w: o, b: Float32Array.from(b), n }; };
  const N = E.nets.map(m => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, open(v)])));
  // GELU를 표로 만들어 둔다
  const GT = new Float32Array(4098), erf = x => { const t = 1 / (1 + .3275911 * Math.abs(x)), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return x < 0 ? -y : y; };
  for (let i = 0; i < 4098; i++) { const x = (i - 2048) / 340; GT[i] = x * .5 * (1 + erf(x / Math.SQRT2)); }
  const gelu = a => { for (let i = 0; i < a.length; i++) { const x = a[i]; if (x > 6) continue; if (x < -6) { a[i] = 0; continue; } const u = x * 340 + 2048, j = u | 0; a[i] = GT[j] + (GT[j + 1] - GT[j]) * (u - j); } return a; };
  function conv2(x, ci, F, { w, b, n }) { // 3×3, 주파수 쪽으로 두 칸씩
    const G = Math.ceil(F / 2), o = new Float32Array(n * G * L);
    for (let c = 0; c < n; c++) for (let g = 0; g < G; g++) {
      const p = (c * G + g) * L; for (let t = 0; t < L; t++) o[p + t] = b[c];
      for (let i = 0; i < ci; i++) for (let k = 0; k < 3; k++) {
        const f = g * 2 + k - 1; if (f < 0 || f >= F) continue; const q = (i * F + f) * L, z = ((c * ci + i) * 3 + k) * 3, a = w[z], m = w[z + 1], d = w[z + 2];
        o[p] += m * x[q] + d * x[q + 1]; for (let t = 1; t < L - 1; t++) o[p + t] += a * x[q + t - 1] + m * x[q + t] + d * x[q + t + 1]; o[p + L - 1] += a * x[q + L - 2] + m * x[q + L - 1];
      }
    }
    return o;
  }
  function conv1(x, ci, { w, b, n }) { // 칸 하나짜리
    const o = new Float32Array(n * L);
    for (let c = 0; c < n; c++) { const p = c * L; for (let t = 0; t < L; t++) o[p + t] = b[c]; for (let i = 0; i < ci; i++) { const a = w[c * ci + i], q = i * L; if (a) for (let t = 0; t < L; t++) o[p + t] += a * x[q + t]; } }
    return o;
  }
  function deep(x, { w, b, n }, D) { // 줄마다 따로, 5칸을 D칸 간격으로
    const o = new Float32Array(n * L);
    for (let c = 0; c < n; c++) { const p = c * L; for (let t = 0; t < L; t++) { let s = b[c]; for (let k = 0; k < 5; k++) { const u = t + (k - 2) * D; if (u >= 0 && u < L) s += w[c * 5 + k] * x[p + u]; } o[p + t] = s; } }
    return o;
  }
  function net(m, x, T) {
    let h = gelu(conv2(x, 1, NM, m.f0)), c = m.f0.n; h = gelu(conv2(h, c, NM / 2, m.f1)); h = gelu(conv2(h, m.f1.n, NM / 4, m.f2)); c = m.p.n; h = conv1(h, m.f2.n * NM / 8, m.p);
    [1, 2, 4].forEach((D, i) => { const r = conv1(gelu(conv1(deep(h, m['a' + i], D), c, m['b' + i])), c * 2, m['c' + i]); for (let j = 0; j < h.length; j++) h[j] += r[j]; });
    const a = conv1(h, c, m.at); let mx = -1e9, s = 0; for (let t = 0; t < T; t++) if (a[t] > mx) mx = a[t]; for (let t = 0; t < T; t++) s += a[t] = Math.exp(a[t] - mx);
    const v = new Float32Array(c); for (let i = 0; i < c; i++) for (let t = 0; t < T; t++) v[i] += h[i * L + t] * a[t] / s;
    return [0, 1, 2].map(k => { let u = m.o.b[k]; for (let i = 0; i < c; i++) u += m.o.w[k * c + i] * v[i]; return u; });
  }
  // rows: 시간 순서대로 놓인 80칸 세기(로그 전). 뒤에서부터 많아야 64칸을 쓴다. 뒤쪽 17칸은 학습 때처럼 빈칸으로 둔다(그 너머는 결과에 영향이 없다)
  function vnetRun(rows) {
    const T = Math.min(64, rows.length), R = rows.slice(-T); L = Math.min(64, T + 17); const x = new Float32Array(NM * L); let top = 1e-20, s = 0; for (const r of R) for (const v of r) if (v > top) top = v;
    const g = E.top / top; for (let t = 0; t < T; t++) for (let i = 0; i < NM; i++) s += x[i * L + t] = Math.log10(R[t][i] * g + 1e-7); s /= T * NM; for (let t = 0; t < T; t++) for (let i = 0; i < NM; i++) x[i * L + t] -= s;
    const z = [0, 0, 0]; for (const m of N) net(m, x, T).forEach((v, k) => z[k] += v / N.length); z.forEach((_, k) => z[k] += E.bias[k]);
    const mx = Math.max(...z), p = z.map(v => Math.exp(v - mx)), q = p[0] + p[1] + p[2]; return p.map(v => v / q);
  }
  // ---- 80칸 스펙트럼. 창 64ms ----
  const mel = f => 2595 * Math.log10(1 + f / 700), hz = m => 700 * (10 ** (m / 2595) - 1), ED = Array.from({ length: NM + 2 }, (_, i) => hz(mel(50) + (mel(7800) - mel(50)) * i / (NM + 1))), S = {};
  function plan(sr) {
    const W = Math.round(sr * .064) & ~1; let n = 1024; while (n < W) n *= 2;
    const win = Float32Array.from({ length: W }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (W - 1))), cs = Float32Array.from({ length: n / 2 }, (_, i) => Math.cos(2 * Math.PI * i / n)), sn = Float32Array.from({ length: n / 2 }, (_, i) => Math.sin(2 * Math.PI * i / n)), rev = new Uint16Array(n), k = sr / n, B = [];
    for (let i = 1; i < n; i++) rev[i] = rev[i >> 1] >> 1 | (i & 1 ? n >> 1 : 0);
    for (let j = 0; j < NM; j++) { const a = Math.max(1, Math.ceil(ED[j] / k)), w = []; for (let i = a; i * k < ED[j + 2] && i < n / 2; i++) { const f = i * k; w.push(Math.min((f - ED[j]) / (ED[j + 1] - ED[j]), (ED[j + 2] - f) / (ED[j + 2] - ED[j + 1]))); } B.push([a, Float32Array.from(w)]); }
    return S[sr] = { W, n, win, cs, sn, rev, B, g: (16000 / sr) ** 2 * k / 15.625, re: new Float32Array(n), im: new Float32Array(n) };
  }
  function vnetRow(x, mid, sr) { // mid: 창 한가운데의 자리
    const { W, n, win, cs, sn, rev, B, g, re, im } = S[sr] || plan(sr), a = mid - W / 2; re.fill(0); im.fill(0);
    for (let i = 0; i < W; i++) re[rev[i]] = (x[a + i] || 0) * win[i];
    for (let h = 1, st = n >> 1; h < n; h <<= 1, st >>= 1) for (let i = 0; i < n; i += 2 * h) for (let k = 0, m = 0; k < h; k++, m += st) { const p = i + k, q = p + h, c = re[q] * cs[m] + im[q] * sn[m], d = im[q] * cs[m] - re[q] * sn[m]; re[q] = re[p] - c; im[q] = im[p] - d; re[p] += c; im[p] += d; }
    return Float32Array.from(B, ([o, w]) => { let s = 0; for (let i = 0; i < w.length; i++) { const j = o + i; s += w[i] * (re[j] * re[j] + im[j] * im[j]); } return s * g; });
  }
  // Worker 안에서: 새로 들어온 소리만 받아 10ms 칸을 이어 붙이고, 최근 0.2초로 판정해 돌려준다. t는 소리가 끝나는 시각, from은 이 음을 부르기 시작한 시각
  let rows = [], last = 0, id = -1;
  const vnetHear = ({ x, sr, t, from, n }) => {
    if (n !== id) { id = n; rows = []; last = Math.ceil(from * 100) - 1; }
    last = Math.max(last, Math.ceil((t - x.length / sr + .032) * 100) - 1);
    while ((last + 1) / 100 + .032 <= t) { last++; rows.push(vnetRow(x, Math.round(x.length - (t - last / 100) * sr), sr)); }
    if (rows.length > 20) rows = rows.slice(-20); return { n, p: rows.length < 8 ? null : vnetRun(rows) };
  };
  if (typeof WorkerGlobalScope === 'function' && root instanceof WorkerGlobalScope) root.onmessage = e => postMessage(vnetHear(e.data));
  Object.assign(root, { vnetRun, vnetRow, vnetHear });
})(typeof module === 'object' ? module.exports : self);
