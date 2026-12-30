// ---- 음높이 찾기 ----
// 1. 배음 줄 전체가 가장 잘 맞는 높이를 고른다(SWIPE', Camacho·Harris 2008). 주기만 보면 방의 웅웅거림 한 줄에도 한 옥타브 아래로 끌려간다
// 2. 홀수 배음이 실제로 서 있는지 보고 옥타브를 확인한다
// 3. 그 근처에서만 파형의 주기를 재서 정확한 값을 얻는다. 주기가 흐리면 목소리가 아니다
// 조용할 때 learn으로 방 소리를 들어 두면 그만큼 빼고 본다
function pitchFinder() {
  const N = 4096, LO = 65, HI = 1300, PER = 48, TOP = 5000, NF = 320, n = Math.floor(PER * Math.log2(HI / LO)), cand = Array.from({ length: n }, (_, i) => LO * 2 ** (i / PER));
  const erb = f => 6.44 * (Math.log2(229 + f) - 7.84), e0 = erb(LO / 4), e1 = erb(TOP), F = Array.from({ length: NF }, (_, i) => 2 ** ((e0 + (e1 - e0) * i / (NF - 1)) / 6.44 + 7.84) - 229);
  const prime = h => { for (let j = 2; j * j <= h; j++) if (h % j === 0) return false; return true; };
  const comb = cand.map(p => { // 배음(1과 소수 번째) 자리는 더하고 그 사이는 뺀다
    const k = new Float32Array(NF); let s = 0;
    for (let h = 1; h < TOP / p - .25; h++) if (prime(h)) for (let i = 0; i < NF; i++) { const q = F[i] / p, d = Math.abs(q - h); if (d < .25) k[i] = Math.cos(2 * Math.PI * q); else if (d < .75) k[i] += Math.cos(2 * Math.PI * q) / 2; }
    for (let i = 0; i < NF; i++) { k[i] /= Math.sqrt(F[i]); if (k[i] > 0) s += k[i] * k[i]; }
    s = Math.sqrt(s); return k.map(v => v / s);
  });
  const cs = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), sn = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / N)), rev = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let b = 1, j = N >> 1; b < N; b <<= 1, j >>= 1) if (i & b) r |= j; return r; });
  const win = L => Float64Array.from({ length: L }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * (i + .5) / L)), wins = { 4096: win(4096), 2048: win(2048) }, re = new Float64Array(N), im = new Float64Array(N);
  function mag(buf, L) { // 마지막 L개의 주파수별 크기
    const w = wins[L], o = buf.length - L; re.fill(0); im.fill(0); for (let i = 0; i < L; i++) re[rev[i]] = buf[o + i] * w[i];
    for (let h = 1, st = N >> 1; h < N; h <<= 1, st >>= 1) for (let i = 0; i < N; i += 2 * h) for (let k = 0, t = 0; k < h; k++, t += st) { const a = i + k, b = a + h, x = re[b] * cs[t] - im[b] * sn[t], y = re[b] * sn[t] + im[b] * cs[t]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; }
    const m = new Float32Array(N / 2); for (let i = 0; i < N / 2; i++) m[i] = Math.hypot(re[i], im[i]) * 4 / L; return m;
  }
  const L_ = new Float32Array(NF);
  function strength(m, sr) {
    const k = sr / N; let s = 0; for (let i = 0; i < NF; i++) { const x = F[i] / k, j = x | 0, v = m[j] + (m[j + 1] - m[j]) * (x - j); L_[i] = Math.sqrt(v); s += v; } s = Math.sqrt(s) || 1;
    return comb.map(c => { let v = 0; for (let i = 0; i < NF; i++) v += c[i] * L_[i]; return v / s; });
  }
  const dB = v => 20 * Math.log10(v + 1e-9);
  // f의 홀수 배음 줄이 실제로 서 있나. n: 선 줄, of: 양옆 짝수 줄이 보여서 있어야 할 줄, ev: 짝수 줄, d: 첫 줄이 둘째 줄보다 작은 정도(dB)
  function odd(m, sr, f) {
    const k = sr / N, W = Math.min(2.2, f * .2 / k), peak = (x, m) => { let v = 0; for (let i = Math.max(1, Math.round(x / k - W)); i <= Math.min(m.length - 2, Math.round(x / k + W)); i++) if (m[i] > v) v = m[i]; return dB(v); }, at = x => { const j = x / k | 0; return dB(m[j] + (m[j + 1] - m[j]) * (x / k - j)); };
    const line = h => { const v = peak(h * f, m); return v - (at((h - .5) * f) + at((h + .5) * f)) / 2 > 10 && (!room || v > peak(h * f, room[0]) + 8) ? v : null; }, V = [];
    for (let h = 1; h <= 12 && h * f < 4500; h++) V[h] = line(h);
    let c = 0, of = 0, ev = 0; for (let h = 1; h <= 11 && (h + 1) * f < 4500; h += 2) {
      const a = V[h + 1], b = V[h - 1] ?? null; if (a !== null) ev++; if (a === null && b === null) continue;
      of++; if (V[h] !== null && V[h] > (a === null ? b : b === null ? a : (a + b) / 2) - 20) c++;
    }
    return { n: c, of, ev, d: peak(2 * f, m) - peak(f, m) };
  }
  let y = null; // f보다 낮은 소리를 걷어 낸 파형에서 f ±4.5% 안의 주기만 잰다. [높이, 주기가 어긋난 정도 0~1]
  function refine(buf, sr, f, sec = .03) {
    const w = 2 * Math.PI * f * .75 / sr, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al, b0 = (1 + c) / 2 / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0, W = Math.floor(sr * sec), lo = Math.floor(sr / f / 1.045), hi = Math.ceil(sr / f * 1.045), s = buf.length - W - hi - 2;
    if (y?.length !== buf.length) y = new Float64Array(buf.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0, e = 0;
    for (let i = Math.max(0, s - Math.floor(sr * .02)); i < buf.length; i++) { const v = b0 * (buf[i] - 2 * x1 + x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = buf[i]; y2 = y1; y1 = v; y[i] = v; }
    for (let i = s; i < s + W; i++) e += y[i] * y[i];
    const d = new Float64Array(hi - lo + 3); let b = lo; for (let t = lo - 1; t <= hi + 1; t++) { let v = 0, g = 0; for (let i = s; i < s + W; i++) { const q = y[i] - y[i + t]; v += q * q; g += y[i + t] * y[i + t]; } d[t - lo + 1] = v / (e + g + 1e-12); if (t >= lo && t <= hi && d[t - lo + 1] < d[b - lo + 1]) b = t; }
    if (b === lo || b === hi) return null;
    const [p, q, r] = [d[b - lo], d[b - lo + 1], d[b - lo + 2]], u = p - 2 * q + r; return [sr / (b + (u > 0 ? (p - r) / 2 / u : 0)), q];
  }
  let room = null; // 조용할 때의 방 소리 [긴 창, 짧은 창]
  const less = (m, r) => r ? m.map((v, i) => Math.max(v * .05, v - 2 * r[i])) : m;
  // 립트릴: 입술이 1초에 20~30번 닫히면서 소리가 끊기고 바람이 터져서 배음 줄이 번진다. 바람(낮은 소리)을 걷어 내고, 커졌다 작아졌다 하는 것을 고르게 편 다음 다시 찾는다
  const z = new Float32Array(N); let hist = [], trill = false; // hist: 최근에 립트릴로 찾은 높이들. 여러 번 같은 자리에 나와야 음으로 본다
  function flutter(buf, sr, near) {
    const cut = Math.max(85, near ? near * .7 : 0), w = 2 * Math.PI * cut / sr, c = Math.cos(w), o = buf.length - N; let mx = 0;
    z.set(o ? buf.subarray(o) : buf); for (const Q of [.541, 1.307]) { const al = Math.sin(w) / 2 / Q, a0 = 1 + al, b0 = (1 + c) / 2 / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0; let x1 = z[0], x2 = z[0], y1 = 0, y2 = 0; for (let i = 0; i < N; i++) { const x = z[i], v = b0 * (x - 2 * x1 + x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = v; z[i] = v; } }
    const H = Math.round(sr * .005), E = new Float64Array(N + 1); for (let i = 0; i < N; i++) E[i + 1] = E[i] + z[i] * z[i];
    const env = Float32Array.from({ length: N }, (_, i) => { const a = Math.max(0, i - H), b = Math.min(N, i + H); return Math.sqrt((E[b] - E[a]) / (b - a)); }); let lo = 1e9; for (let i = H; i < N - H; i++) { if (env[i] > mx) mx = env[i]; if (env[i] < lo) lo = env[i]; }
    if (lo > mx * .6) return null; // 크기가 고르면 립트릴이 아니다
    const flat = Float32Array.from(z, (v, i) => v / (env[i] + mx * .12)), m = mag(flat, 4096), a = strength(m, sr); let f = 0, top = -9;
    for (let i = 0; i < n; i++) { if (cand[i] < 80 || cand[i] > 750) continue; const v = a[i] + (near ? .1 * Math.max(0, 1 - Math.abs(Math.log2(cand[i] / near)) * 4) : 0); if (v > top) { top = v; f = cand[i]; } }
    if (!f) return null; const best = [f, ...f * 2 < 750 ? [f * 2] : [], ...f / 2 > 80 ? [f / 2] : []].map(g => [g, refine(flat, sr, g, .055)]).filter(v => v[1]); if (!best.length) return null;
    const q = Math.min(...best.map(v => v[1][1])), g = best.filter(v => v[1][1] < q + .04).sort((a, b) => b[0] - a[0])[0], r = g[1];
    if (near && Math.abs(Math.log2(r[0] / near)) < .09 && r[1] < .7) return r[0]; // 부르던 음
    hist.push([r[0], r[1], top]); if (hist.length > 8) hist.shift(); if (hist.length < 6) return null;
    const v = hist.map(q => q[0]).sort((a, b) => a - b), mid = v[v.length >> 1], ok = hist.filter(q => Math.abs(Math.log2(q[0] / mid)) < .06), avg = i => ok.reduce((s, q) => s + q[i], 0) / ok.length;
    return ok.length >= hist.length - 1 && avg(1) < .6 && avg(2) - avg(1) * .5 > -.1 && Math.abs(Math.log2(r[0] / mid)) < .06 ? r[0] : null;
  }
  // 립트릴 중에도 배음 줄이 또렷한 순간에는 보통 소리처럼 음이 찾아진다. 그래서 최근 0.085초 안에서 크기가 오르내린 폭(1 고름, 0 끊김)이 이어지는지로 립트릴인지 정한다
  let sh = 0;
  function sway(buf, sr) {
    const H = Math.round(sr * .005), o = buf.length - N, E = new Float64Array(N + 1), e = [], X = [], M = []; let a = 0, b = 1e9, r = 1;
    for (let i = 0; i < N; i++) E[i + 1] = E[i] + buf[o + i] * buf[o + i]; for (let i = H; i < N - H; i += 64) e.push(E[i + H] - E[i - H] + 1e-12);
    for (let i = e.length - 1; i >= 0; i--) { X[i] = a = Math.max(a, e[i]); M[i] = b = Math.min(b, e[i]); } a = 0; b = 1e9;
    e.forEach((v, i) => { a = Math.max(a, v); b = Math.min(b, v); r = Math.min(r, v / Math.min(a, X[i]), Math.max(b, M[i]) / v); }); return Math.sqrt(r); // 커지기만 하거나 작아지기만 한 것은 치지 않는다
  }
  // near: 방금까지 부르던 높이(Hz). 있으면 그 근처는 조금 흐려도 이어 준다
  function find(buf, sr, minRms, near = null) {
    if (rms(buf, buf.length >> 1) < minRms * (near ? .5 : 1)) { hist = []; sh = 0; trill = false; return null; }
    const f = rms(buf, buf.length >> 1) < minRms ? null : sung(buf, sr, near); if (f) hist = []; const g = f || flutter(buf, sr, near);
    sh = Math.max(0, Math.min(12, sh + (g && !f ? 3 : sway(buf, sr) < .4 ? 1 : -2))); trill = !!g && (trill ? sh > 0 : sh > 7); return g;
  }
  function sung(buf, sr, near) {
    const A = mag(buf, 4096), a = strength(less(A, room?.[0]), sr), b = strength(less(mag(buf, 2048), room?.[1]), sr); let f = 0, top = -9;
    for (let i = 0; i < n; i++) { const w = Math.max(0, Math.min(1, Math.log2(cand[i] / 170))), v = a[i] * (1 - w) + b[i] * w + (near ? .06 * Math.max(0, 1 - Math.abs(Math.log2(cand[i] / near)) * 4) : 0); if (v > top) { top = v; f = cand[i]; } }
    const u = f * 2 < HI ? odd(A, sr, f) : null; // 둘째 배음이 큰 흉성은 한 옥타브 높게, 절반 자리에 다른 소리가 있으면 낮게 고를 수 있다
    if (u && u.ev && u.of && u.n < 2 && u.d > 8) f *= 2; else if (f / 2 > LO) { const l = odd(A, sr, f / 2); if (l.n > 2 && l.n >= l.of * .6) f /= 2; }
    const r = refine(buf, sr, f), on = r => near && Math.abs(Math.log2(r[0] / near)) < .09; if (r && r[1] < (on(r) ? .35 : .15)) return r[0];
    if (!near) return null; // 크게 떨면 긴 창에서는 배음이 번져 엉뚱한 높이가 골라진다. 부르던 음 근처의 주기가 또렷하면 이어 간다
    let k = null; for (const c of [near, near * 1.035, near / 1.035]) { const s = refine(buf, sr, c, Math.max(.012, 1.6 / near)); if (s && on(s) && s[1] < .12 && (!k || s[1] < k[1])) k = s; } return k && k[0];
  }
  const learn = buf => { const m = [mag(buf, 4096), mag(buf, 2048)]; room = room ? room.map((r, j) => r.map((v, i) => v + (m[j][i] - v) * .15)) : m; };
  return { find, learn, get trill() { return trill; }, get shaky() { return sh > 2; } };
}
// ---- 발성과 모음을 재기 전에 하는 정리 ----
// 조용할 때 배운 방 소리(room, dB)를 뺀다. 다 빼면 빈자리가 생겨 엉뚱하게 읽히므로 10dB까지만
const minusRoom = (db, room) => room ? db.map((v, i) => { const p = 10 ** (v / 10); return 10 * Math.log10(Math.max(p - 2.67 * 10 ** (room[i] / 10), p * .1)); }) : db;
// 비브라토처럼 음이 움직이면 높은 배음이 번져서 같은 소리도 흉성 쪽으로 읽힌다. 음을 따라 시간을 늘이고 줄여 한 음으로 편 주파수 모양을 만든다
function straightener() {
  const N = 8192, H = N / 2, w = Float64Array.from({ length: N }, (_, i) => (.42 - .5 * Math.cos(2 * Math.PI * i / N) + .08 * Math.cos(4 * Math.PI * i / N)) / N), out = new Float32Array(H), re = new Float64Array(N), im = new Float64Array(N);
  const cs = Float64Array.from({ length: H }, (_, i) => Math.cos(2 * Math.PI * i / N)), sn = Float64Array.from({ length: H }, (_, i) => -Math.sin(2 * Math.PI * i / N)), rev = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let b = 1, j = N >> 1; b < N; b <<= 1, j >>= 1) if (i & b) r |= j; return r; });
  // 지금 높이 f에서 거꾸로 거슬러 가며 한 주기의 길이를 잰다. [몇 샘플 전, 높이]
  function follow(x, f, sr) {
    const W = Math.round(.03 * sr), hop = Math.round(.0167 * sr), t = []; let T = sr / f;
    for (let e = x.length; e > x.length - 11000; e -= hop) {
      const a = Math.floor(T * .96) - 1, n = Math.ceil(T * 1.04) + 1 - a + 1, r = new Float64Array(n); if (e - W - a - n < 0) break;
      for (let k = 0; k < n; k++) { let xy = 0, xx = 0, yy = 0; for (let i = e - W; i < e; i += 2) { const u = x[i], v = x[i - a - k]; xy += u * v; xx += u * u; yy += v * v; } r[k] = xy / Math.sqrt(xx * yy + 1e-20); }
      let b = 1; for (let k = 2; k < n - 1; k++) if (r[k] > r[b]) b = k; if (r[b] < .7) break; // 음이 끊긴 곳
      const d = r[b - 1] - 2 * r[b] + r[b + 1]; T = a + b + (d < 0 ? clamp((r[b - 1] - r[b + 1]) / (2 * d), -.5, .5) : 0); t.push([x.length - e + (W + T) / 2, sr / T]);
    }
    return t;
  }
  // x: 최근 파형 16384개. 음이 40센트 넘게 움직였을 때만 편 결과를 주고, 아니면 null
  return (x, f, sr) => {
    const t = follow(x, f, sr); let lo = 1e9, hi = 0; for (const [a, v] of t) if (a < N) { lo = Math.min(lo, v); hi = Math.max(hi, v); } if (!(hi > lo * 2 ** (40 / 1200))) return null;
    let j = 0, p = x.length - 2; const f0 = t[0][1];
    for (let i = N - 1; i >= 0; i--) {
      const back = x.length - 1 - p; while (j < t.length - 1 && t[j + 1][0] < back) j++;
      const a = t[j], b = t[j + 1], v = !b || back < a[0] ? a[1] : a[1] + (b[1] - a[1]) * (back - a[0]) / (b[0] - a[0]);
      const k = Math.floor(p), u = p - k, q = x[k - 1] || 0, r = x[k] || 0, s = x[k + 1] || 0, z = x[k + 2] || 0;
      re[rev[i]] = p < 1 ? 0 : (r + .5 * u * (s - q + u * (2 * q - 5 * r + 4 * s - z + u * (3 * (r - s) + z - q)))) * w[i]; p -= f0 / v;
    }
    im.fill(0);
    for (let h = 1, st = H; h < N; h <<= 1, st >>= 1) for (let i = 0; i < N; i += 2 * h) for (let k = 0, m = 0; k < h; k++, m += st) { const a = i + k, b = a + h, c = re[b] * cs[m] - im[b] * sn[m], d = re[b] * sn[m] + im[b] * cs[m]; re[b] = re[a] - c; im[b] = im[a] - d; re[a] += c; im[a] += d; }
    for (let i = 0; i < H; i++) out[i] = 10 * Math.log10(re[i] * re[i] + im[i] * im[i] + 1e-16); return { db: out, f: f0 };
  };
}
