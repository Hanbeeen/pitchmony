// 마이크 소리를 녹음용으로 넘기고, 이어폰으로 들을 소리에서는 잰 만큼의 주변 소음을 줄인다. 앞을 내다보지 않아서 소리가 늦어지지 않는다
// 낮은·가운데·높은 소리로 나눠, 각 띠가 재 둔 소음만큼 작을 때만 줄인다. 소음은 사용자가 재라고 할 때만 재고, 저절로 바뀌지 않는다
class Tap extends AudioWorkletProcessor {
  constructor() {
    super(); this.b = new Float32Array(2048); this.n = 0; this.on = false; this.amt = .6; this.m = null; this.vol = 1; this.v = 0; this.pk = 0;
    const p = f => 1 - Math.exp(-2 * Math.PI * f / sampleRate); this.kl = p(170); this.kh = p(3800); this.lo = [0, 0, 0]; this.hi = [0, 0, 0];
    this.q = [0, 1, 2].map(() => ({ e: 0, n: 0, g: 1, t: 1 }));
    const k = t => 1 - Math.exp(-1 / (t * sampleRate)); this.c = { up: k(.006), down: k(.05), open: k(.002), shut: k(.1), hit: k(.0004), rest: k(.16), ramp: k(.03) };
    this.port.onmessage = ({ data: d }) => {
      if (d.measure) this.m = { left: d.measure * sampleRate, v: [[], [], []] };
      if ('vol' in d) this.vol = d.vol; if ('on' in d) this.on = d.on; if ('amt' in d) this.amt = d.amt; if (d.n) d.n.forEach((v, j) => this.q[j].n = v);
    };
  }
  process(i, o) { // 한 번에 넘어오는 길이가 128보다 길 수 있다(app1.js audio). 128씩 나눠서 언제나 똑같이 처리한다
    const x = i[0][0], y = o[0][0]; if (!x) return true;
    if (x.length <= 128) this.step(x, y, 0); else for (let k = 0; k < x.length; k += 128) this.step(x.subarray(k, k + 128), y.subarray(k, k + 128), k);
    return true;
  }
  step(x, y, at) {
    const { c, q, lo, hi, kl, kh, m: ms } = this;
    if (ms) {
      q.forEach((b, j) => ms.v[j].push(b.e)); ms.left -= x.length;
      if (ms.left <= 0) { this.m = null; this.port.postMessage({ n: ms.v.map(v => v.sort((a, b) => a - b)[Math.floor(v.length * .95)]) }); }
    }
    for (const b of q) { const d = 10 * Math.log10((b.e + 1e-14) / (b.n + 1e-14)) - 1 - 6 * this.amt; b.t = !b.n || d >= 0 ? 0 : Math.max(d * 3, -8 - 26 * this.amt); }
    if (q[1].t > -6) { q[0].t = Math.max(q[0].t, -14); q[2].t = Math.max(q[2].t, -14); } // 노래하는 동안 다른 띠는 살짝만 줄인다
    for (const b of q) b.t = this.on ? 10 ** (b.t / 20) : 1;
    const [A, B, C] = q; let [l0, l1, l2] = lo, [h0, h1, h2] = hi;
    const run = (b, w) => { b.e += (w > b.e ? c.up : c.down) * (w - b.e); b.g += (b.t > b.g ? c.open : c.shut) * (b.t - b.g); return b.g; };
    for (let k = 0; k < x.length; k++) {
      const v = x[k];
      l0 += kl * (v - l0); l1 += kl * (l0 - l1); l2 += kl * (l1 - l2);
      h0 += kh * (v - h0); const u = v - h0; h1 += kh * (u - h1); const w = u - h1; h2 += kh * (w - h2);
      const md = h0 - l0, z = w - h2; y[k] = l0 * run(A, l2 * l2) + md * run(B, md * md) + u * run(C, z * z); // 세 띠를 더하면 원래 소리와 정확히 같다
    }
    // 듣기 크기를 곱하고, 귀가 아프지 않게 봉우리가 0.45를 넘으면 그만큼 줄인다. 작은 소리는 크게, 큰 소리는 그대로 들린다
    for (let k = 0; k < y.length; k++) { this.v += c.ramp * (this.vol - this.v); const s = y[k] * this.v, a = Math.abs(s); this.pk += (a > this.pk ? c.hit : c.rest) * (a - this.pk); y[k] = this.pk > .45 ? s * .45 / this.pk : s; }
    lo[0] = l0; lo[1] = l1; lo[2] = l2; hi[0] = h0; hi[1] = h1; hi[2] = h2;
    for (let k = 0; k < x.length;) { // 녹음은 원래 소리 그대로 남긴다
      if (!this.n) this.t = currentTime + (at + k) / sampleRate;
      const m = Math.min(x.length - k, 2048 - this.n); this.b.set(x.subarray(k, k + m), this.n); k += m; if ((this.n += m) >= 2048) { this.port.postMessage([this.t, this.b.slice()]); this.n = 0; }
    }
  }
}
registerProcessor('tap', Tap);
// 앱이 낸 소리(0번)와 마이크(1번)를 같은 순간끼리 나란히 모은다. 마이크로 새어 들어온 앱의 소리를 찾아 늦은 시간을 재는 데 쓴다(glue.js echoLag). 1초에 16000번 안팎으로 솎아서 가볍게 한다
class Ear extends AudioWorkletProcessor {
  constructor() {
    super(); this.k = Math.max(1, Math.round(sampleRate / 16000)); this.on = false; this.all = false; this.g = null; this.hot = 0; this.seq = 0; this.n = 0; this.c = 0; this.b = [new Float32Array(1024), new Float32Array(1024)];
    const w = 2 * Math.PI * .4 / this.k, c = Math.cos(w); this.q = [.5412, 1.3066].map(Q => { const a = Math.sin(w) / 2 / Q, d = 1 + a; return [(1 - c) / 2 / d, (1 - c) / d, -2 * c / d, (1 - a) / d]; }); this.z = [0, 1].map(() => [0, 0, 0, 0]);
    this.port.onmessage = ({ data: d }) => { if ('on' in d) { this.on = d.on; this.all = !!d.all; this.hot = this.n = 0; this.seq++; } if (d.grab) this.g = { t: 0, n: 0, x: new Float32Array(d.grab) }; };
  }
  process(i) {
    const r = i[0][0], m = i[1][0], g = this.g; if (!m) return true;
    if (g) { if (!g.n) g.t = currentTime; const k = Math.min(m.length, g.x.length - g.n); g.x.set(m.subarray(0, k), g.n); if ((g.n += k) >= g.x.length) { this.port.postMessage({ t: g.t, x: g.x }); this.g = null; } }
    if (!this.on) return true;
    for (let s = 0; s < m.length; s++) {
      const a = this.low(r ? r[s] : 0, this.z[0]), b = this.low(m[s], this.z[1]); if (++this.c < this.k) continue; this.c = 0;
      this.b[0][this.n] = a; this.b[1][this.n] = b; if (++this.n < 1024) continue; this.n = 0;
      let e = 0; for (const v of this.b[0]) e += v * v; this.hot = e > 1e-3 ? 12 : this.hot - 1; // 앱이 소리를 내는 동안과 그 뒤 0.7초만 모은다
      if (this.hot > 0 || this.all) this.port.postMessage({ s: this.seq++, r: this.b[0].slice(), m: this.b[1].slice() }); else if (this.hot === 0) this.seq++;
    }
    return true;
  }
  low(v, z) { for (let j = 0; j < 2; j++) { const [a, b, c, d] = this.q[j], y = a * v + z[2 * j]; z[2 * j] = b * v - c * y + z[2 * j + 1]; z[2 * j + 1] = a * v - d * y; v = y; } return v; }
}
registerProcessor('ear', Ear);
