// ---- 녹음의 노이즈 제거: 재 둔 소음의 주파수 모양을 매 순간 빼 준다. 노래하는 동안의 소음도 배음 사이에서 줄어든다 ----
const NW = 2048, NH = 512, hann = Float64Array.from({ length: NW }, (_, i) => Math.sqrt(.5 - .5 * Math.cos(2 * Math.PI * i / NW)));
const TW = { c: Float64Array.from({ length: NW / 2 }, (_, k) => Math.cos(2 * Math.PI * k / NW)), s: Float64Array.from({ length: NW / 2 }, (_, k) => -Math.sin(2 * Math.PI * k / NW)), r: Uint16Array.from({ length: NW }, (_, i) => { let r = 0; for (let b = 1, j = NW >> 1; b < NW; b <<= 1, j >>= 1) if (i & b) r |= j; return r; }) };
function fftInPlace(re, im) { // 길이 NW
  const { c, s, r } = TW;
  for (let i = 0; i < NW; i++) { const j = r[i]; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let h = 1, st = NW >> 1; h < NW; h <<= 1, st >>= 1) for (let i = 0; i < NW; i += 2 * h) for (let k = 0, w = 0; k < h; k++, w += st) {
    const a = i + k, b = a + h, C = c[w], D = s[w], x = re[b] * C - im[b] * D, y = re[b] * D + im[b] * C; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
  }
}
function noiseShape(x) { // 조용할 때의 소리 → 주파수마다의 평균 세기
  const p = new Float64Array(NW / 2 + 1), re = new Float64Array(NW), im = new Float64Array(NW); let n = 0;
  for (let s = 0; s + NW <= x.length; s += NH, n++) { for (let i = 0; i < NW; i++) { re[i] = x[s + i] * hann[i]; im[i] = 0; } fftInPlace(re, im); for (let k = 0; k <= NW / 2; k++) p[k] += re[k] ** 2 + im[k] ** 2; }
  return p.map((v, k) => { let s = 0, c = 0; for (let j = Math.max(0, k - 1); j <= Math.min(NW / 2, k + 1); j++) { s += p[j]; c++; } return Math.max(v, s / c) / Math.max(1, n); });
}
async function denoise(pcm, shape, amt, tell, rest) { // pcm: Int16Array. rest: 화면이 멈추지 않게 쉬어 가는 함수
  const out = new Int16Array(pcm.length), acc = new Float64Array(NW), re = new Float64Array(NW), im = new Float64Array(NW), H = NW / 2, g = new Float64Array(H + 1), t = new Float64Array(H + 1), over = 1.5 + 3 * amt, floor = 10 ** (-(10 + 22 * amt) / 20);
  let at = Date.now(), first = true;
  for (let s = -NW + NH; s < pcm.length; s += NH) {
    for (let i = 0; i < NW; i++) { re[i] = (pcm[s + i] || 0) / 32768 * hann[i]; im[i] = 0; }
    fftInPlace(re, im);
    for (let k = 0; k <= H; k++) t[k] = Math.sqrt(Math.max(0, 1 - over * shape[k] / (re[k] * re[k] + im[k] * im[k] + 1e-12)));
    for (let k = 0; k <= H; k++) { const a = ((k ? t[k - 1] : t[0]) + 2 * t[k] + (k < H ? t[k + 1] : t[H])) / 4; g[k] = first ? a : g[k] + (a - g[k]) * (a > g[k] ? .8 : .35); } first = false; // 옆 칸, 앞뒤 순간과 고르게 해서 물방울 같은 잡음이 생기지 않게 한다
    for (let k = 0; k <= H; k++) { const v = Math.max(floor, g[k]); re[k] *= v; im[k] *= -v; if (k && k < H) { re[NW - k] = re[k]; im[NW - k] = -im[k]; } }
    fftInPlace(re, im);
    for (let i = 0; i < NW; i++) acc[i] += re[i] / NW * hann[i] / 2;
    for (let i = Math.max(0, -s); i < NH && s + i < out.length; i++) out[s + i] = Math.max(-1, Math.min(1, acc[i])) * 32767;
    acc.copyWithin(0, NH); acc.fill(0, NW - NH);
    if (Date.now() - at > (rest ? 40 : 250)) { tell?.(Math.max(0, s / pcm.length)); if (rest) await rest(); at = Date.now(); }
  }
  return out;
}
