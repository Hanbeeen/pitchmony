// ---- 반주와 함께 저장: 녹음할 때 들리던 빠르기와 키 그대로 반주를 만들고 목소리와 합친다 ----
// mr: 반주의 채널들. key만큼 높아지도록 rate로 풀어 둔 것(48kHz로 읽으면 음이 바뀌고 길이도 바뀐다). segs: [시작, 끝, 시작할 때의 반주 자리, 빠르기](초)
async function fitMr(mr, rate, sr, segs, n, tell, rest) { // 길이를 되돌린다(WSOLA): 조각을 옮겨 붙이면서 앞 조각과 물결이 가장 잘 이어지는 자리를 찾는다
  const W = 2048, H = W / 2, D = 640, q = 8, win = Float32Array.from({ length: W }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / W)), M = mr[0].length, out = mr.map(() => new Float32Array(n)), F = Math.round(sr * .008);
  const mono = new Float32Array(M); for (const x of mr) for (let i = 0; i < M; i++) mono[i] += x[i] / mr.length;
  const low = new Float32Array(Math.ceil(M / q)); for (let i = 0; i < low.length; i++) { let s = 0; for (let j = i * q; j < i * q + q; j++) s += mono[j] || 0; low[i] = s / q; }
  const like = (x, a, b, m, st) => { let s = 0, e = 1e-9; for (let i = 0; i < m; i += st) { const v = x[b + i] || 0; s += (x[a + i] || 0) * v; e += v * v; } return s / Math.sqrt(e); };
  let at = Date.now();
  for (const [a, b, v, r] of segs) {
    const i0 = Math.max(0, Math.round(a * sr)), i1 = Math.min(n, Math.round(b * sr)), step = r * rate / sr; if (i1 <= i0) continue; let u = (v + (i0 / sr - a) * r) * rate;
    if (Math.abs(step - 1) < 1e-6) { const o = Math.round(u) - i0; mr.forEach((x, c) => { for (let i = i0; i < i1; i++) out[c][i] = x[i + o] || 0; }); }
    else {
      let last = null; for (let i = i0 - H; i < i1; i += H) {
        let k = Math.round(u + (i - i0) * step); if (last !== null) { // 앞 조각이 그대로 이어졌을 때의 소리와 견준다
          const w = last + H; let g = 0, z = -1e9; for (let d = -D / q; d <= D / q; d++) { const s = like(low, Math.round(w / q), Math.round(k / q) + d, W / q, 1); if (s > z) { z = s; g = d; } }
          const c = k + g * q; z = -1e9; g = c; for (let d = -q; d <= q; d++) { const s = like(mono, w, c + d, W, 2); if (s > z) { z = s; g = c + d; } } k = g;
        }
        mr.forEach((x, c) => { const y = out[c]; for (let j = Math.max(0, i0 - i), e = Math.min(W, i1 - i); j < e; j++) y[i + j] += (x[k + j] || 0) * win[j]; }); last = k;
        if (Date.now() - at > (rest ? 40 : 250)) { tell?.(i / n); if (rest) await rest(); at = Date.now(); }
      }
    }
    for (const y of out) for (let j = 0; j < F && i0 + j < i1; j++) { y[i0 + j] *= j / F; y[i1 - 1 - j] *= j / F; }
  }
  return out;
}
function blend(voice, vc, mr, gv, gm, n, sr, end) { // 목소리와 반주를 더한다. end초부터는 반주를 서서히 줄이고, 넘치는 곳은 그 앞뒤만 잠깐 줄인다
  const o = new Float32Array(n * 2), B = 128, m = Math.ceil(n / B), need = new Float32Array(m + 1).fill(1), out = new Int16Array(n * 2), e0 = end * sr, eL = n - e0;
  for (let i = 0; i < n; i++) { const f = i > e0 ? Math.max(0, 1 - (i - e0) / eL) ** 2 : 1; let p = 0; for (const c of [0, 1]) { const x = o[2 * i + c] = (voice[vc > 1 ? 2 * i + c : i] || 0) / 32768 * gv + (mr[c] || mr[0])[i] * gm * f; p = Math.max(p, Math.abs(x)); } if (p > .97) need[i / B | 0] = Math.min(need[i / B | 0], .97 / p); }
  const g = need.map((_, i) => { let v = 1; for (let j = Math.max(0, i - 2); j <= Math.min(m, i + 2); j++) v = Math.min(v, need[j]); return v; }), up = B / sr / .25; for (let i = 1; i <= m; i++) g[i] = Math.min(g[i], g[i - 1] + up);
  for (let i = 0; i < n; i++) { const b = i / B | 0, k = (i % B) / B, v = g[b] + (g[Math.min(m, b + 1)] - g[b]) * k; out[2 * i] = Math.max(-1, Math.min(1, o[2 * i] * v)) * 32767; out[2 * i + 1] = Math.max(-1, Math.min(1, o[2 * i + 1] * v)) * 32767; }
  return out;
}
async function mixdown(d, tell, rest) { return blend(d.voice, d.vc, await fitMr(d.mr, d.rate, d.sr, d.segs, d.n, tell, rest), d.gv, d.gm, d.n, d.sr, d.end); }
