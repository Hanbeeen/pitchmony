// 파형에서 포먼트 찾기(LPC). 배음이 촘촘한 낮은 음에서만 믿을 수 있다. 높은 음의 F1·F2는 register.js가 배음 세기로 구한다
(function (root) {
  const taps = new Map();
  function decimate(x, sr, from) { // 0~5kHz만 남긴다
    const M = Math.max(1, Math.round(sr / 10500)), T = 10 * M;
    if (!taps.has(M)) taps.set(M, Float64Array.from({ length: 2 * T + 1 }, (_, i) => { const n = i - T, c = .46 / M; return (n ? Math.sin(2 * Math.PI * c * n) / (Math.PI * n) : 2 * c) * (.54 + .46 * Math.cos(Math.PI * n / T)); }));
    const h = taps.get(M), o = [];
    for (let i = from + T; i < x.length - T; i += M) { let s = 0; for (let k = 0; k <= 2 * T; k++) s += h[k] * x[i + k - T]; o.push(s); }
    return { y: o, r: sr / M };
  }
  function burg(x, p) {
    const N = x.length, f = Float64Array.from(x), b = Float64Array.from(x); let a = [1];
    for (let m = 1; m <= p; m++) {
      let n = 0, d = 1e-30; for (let i = m; i < N; i++) { n += f[i] * b[i - 1]; d += f[i] * f[i] + b[i - 1] * b[i - 1]; }
      const k = -2 * n / d; a = [...a, 0].map((v, i, z) => v + k * z[m - i]);
      for (let i = N - 1; i >= m; i--) { const t = f[i]; f[i] = t + k * b[i - 1]; b[i] = b[i - 1] + k * t; }
    }
    return a;
  }
  function poles(a, sr) { // Durand–Kerner로 모든 근을 한꺼번에 구한다
    const n = a.length - 1, re = [], im = []; for (let i = 0; i < n; i++) { re.push(.9 * Math.cos(2 * Math.PI * i / n + .4)); im.push(.9 * Math.sin(2 * Math.PI * i / n + .4)); }
    for (let it = 0, move = 1; it < 60 && move > 1e-7; it++) {
      move = 0;
      for (let i = 0; i < n; i++) {
        const x = re[i], y = im[i]; let r = 1, q = 0, c = 1, d = 0, t;
        for (let k = 1; k <= n; k++) { t = r * x - q * y + a[k]; q = r * y + q * x; r = t; }
        for (let j = 0; j < n; j++) if (j !== i) { const u = x - re[j], v = y - im[j]; t = c * u - d * v; d = c * v + d * u; c = t; }
        const m = c * c + d * d + 1e-30, dx = (r * c + q * d) / m, dy = (q * c - r * d) / m; re[i] -= dx; im[i] -= dy; move = Math.max(move, Math.abs(dx) + Math.abs(dy));
      }
    }
    return re.map((x, i) => ({ f: Math.atan2(im[i], x) * sr / (2 * Math.PI), bw: -Math.log(Math.hypot(x, im[i])) * sr / Math.PI })).filter(p => p.f > 180 && p.f < 4900 && p.bw < 600).sort((p, q) => p.f - q.f);
  }
  // 마지막 45ms로 구한다. 반환: [{f, bw}] 낮은 것부터
  function lpcFormants(pcm, sr, order = 11) {
    const { y, r } = decimate(pcm, sr, Math.max(0, pcm.length - Math.round(sr * .049))), N = y.length; if (N < 100) return [];
    return poles(burg(y.map((v, i) => (v - .97 * (y[i - 1] || 0)) * (.54 - .46 * Math.cos(2 * Math.PI * i / (N - 1)))), order), r);
  }
  root.lpcFormants = lpcFormants;
})(typeof module === 'object' ? module.exports : window);
