// ---- 노래 부르기: 유튜브 영상(노래방, MR)을 틀어 놓고 부른다. 영상은 유튜브가 주는 재생기로만 보여 주고, 그 위에는 아무것도 얹지 않는다 ----
const upQ = matchMedia('(max-width:900px) and (min-height:481px)'); upQ.addEventListener('change', () => ui()); // 세로로 든 휴대폰: 창이 아래에서 올라오고, 노래 화면의 조절 막대가 영상 아래에 모인다
let yt = null, tube = null, ytP = null, ytSt = -1, ytWant = null, song = null, songs = store.get('songs', []), songMsg = '', songWait = false, mrRate = 1;
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1, PHONE = IOS || /Android/.test(navigator.userAgent); // 휴대폰은 유튜브로 넘어가면 이 화면의 녹음이 멈춘다. 아이폰은 앱이 영상의 소리 크기를 바꿀 수 없다
const songView = () => S?.saved ? S.song || null : mode === 'song' ? song : null, ytPlaying = () => ytSt === 1 || ytSt === 3;
function ytId(s) { // 유튜브 링크에서 영상 번호와 시작 시간을 꺼낸다
  const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\/?\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/|v\/))([\w-]{11})(?![\w-])/i.exec(s = String(s)); if (!m) return null;
  const t = /[?&#](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?/.exec(s); return { id: m[1], at: t ? (t[1] || 0) * 3600 + (t[2] || 0) * 60 + +(t[3] || 0) : 0 };
}
function ytApi() { // 유튜브 재생기는 노래를 불러올 때 처음 받는다
  return ytP ||= new Promise((ok, no) => {
    if (window.YT?.Player) return ok(); const s = document.createElement('script'), bad = () => { if (window.YT?.Player) return; ytP = null; s.remove(); no(new Error('yt')); };
    window.onYouTubeIframeAPIReady = ok; s.src = 'https://www.youtube.com/iframe_api'; s.onerror = bad; setTimeout(bad, 15000); document.head.append(s);
  });
}
const YERR = { 2: '이 링크로는 영상을 열 수 없습니다.', 5: '이 영상은 재생할 수 없습니다.', 100: '지워졌거나 비공개인 영상입니다.', 101: `유튜브에서만 재생되는 영상입니다. ${PHONE ? '다른 기기에서' : '유튜브 창에서 따로'} 틀고 부르세요.`, 153: '유튜브가 이 사이트에서는 재생을 막았습니다.', file: '이 파일은 재생할 수 없습니다.' };
async function songOpen(q) { // q: { id, at, t }, 파일이면 { k: 키, f: 파일 }도
  const old = !!S?.saved; songMsg = ''; if (isFile(q.id)) return songFile(q, old); if (location.protocol === 'file:') { songMsg = '"피치모니 실행"으로 열어야 유튜브가 재생됩니다.'; return ui(); }
  songWait = true; ui(); try { await ytApi(); } catch { songWait = false; if (old && S?.song === q) toast('유튜브에 연결하지 못했습니다. 반주 없이 녹음만 들을 수 있습니다.'); else songMsg = '유튜브에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.'; return ui(); }
  songWait = false; if (old ? S?.song !== q : mode !== 'song' || S?.saved) return ui();
  songSet(q); ui(); ytLoad(q.id, S?.saved ? S.song.seg.length && mrAt(viewT) || 0 : song.at);
}
const songSet = q => { if (S?.saved) return; song = { id: q.id, at: q.at || 0, t: q.t || '', ...(isFile(q.id) ? { k: q.k || 0, n: q.n } : {}) }; mrRate = 1; if (run) freeze(); delete sess.song; S = null; if (stream) listen(); };
async function songFile(q, old) {
  let f = q.f || mrF.get(q.id); if (!f) { songWait = true; ui(); f = (await DB.getFile(q.id).catch(() => null))?.f; songWait = false; if (old ? S?.song !== q : mode !== 'song' || S?.saved) return ui(); }
  if (!f) { if (old) toast('이 녹음의 노래 파일이 지워져서 목소리만 들립니다.'); else { songs = songs.filter(s => s.id !== q.id); store.set('songs', songs); songMsg = '이 기기에서 파일이 지워졌습니다. 파일을 다시 열어 주세요.'; } return ui(); }
  mrF.clear(); mrF.set(q.id, f); songSet(q); fileLoad(q.id, f, q.t, q.k); ui();
}
const mrF = new Map(); // 지금 열어 둔 파일
function fileLoad(id, f, t, k) { tube?.pauseVideo?.(); mrP ||= mrPlayer(); yt = mrP; ytSt = -1; ytNow = S?.saved ? '' : id; mrP.load(f, t, k); mrP.setVolume(opt.mrVol); mrP.setPlaybackRate(S?.saved ? 1 : mrRate); }
let ytNow = ''; // 재생기에 들어 있는 노래. 녹음에 딸린 영상이면 비워 둔다
const songBack = () => { if (mode === 'song' && song && yt && ytNow !== song.id) isFile(song.id) ? songOpen(song) : ytLoad(song.id, song.at); };
function ytLoad(id, at) {
  if (yt?.file) { mrP.pauseVideo(); yt = tube; } ytSt = -1; ytNow = S?.saved ? '' : id; if (yt) { if (yt.cueVideoById) { yt.cueVideoById({ videoId: id, startSeconds: at }); yt.setPlaybackRate(mrRate); } else yt.later = [id, at]; return; }
  yt = tube = new YT.Player('yt', { width: '100%', height: '100%', videoId: id, host: 'https://www.youtube-nocookie.com', playerVars: { playsinline: 1, rel: 0, start: Math.floor(at) || undefined, origin: location.origin }, events: { onReady() { tube.setVolume(opt.mrVol); if (yt !== tube) return; if (yt.later) ytLoad(...yt.later); ui(); }, onStateChange: e => yt === tube ? ytState(e.data) : e.data === 1 && tube.pauseVideo(), onError: e => yt === tube && ytFail(e.data) } });
}
const songDrop = id => { songs = songs.filter(s => s.id !== id); store.set('songs', songs); if (isFile(id)) DB.delFile(id).catch(() => {}); };
let songOut = null; // 막힌 영상
$('sTip').textContent = `TJ노래방처럼 여기서 재생되지 않는 영상은 ${PHONE ? '다른 기기에서' : '유튜브 창에서 따로'} 틀고 부르세요`;
function ytFail(c) {
  const v = songView(); if (!v) return; const t = YERR[c === 150 ? 101 : c] || '이 영상은 재생할 수 없습니다.'; ytSt = -1; ytWant?.(false);
  if (S?.saved) return toast(t); if (rec) recStop(); songDrop(v.id); song = null; songMsg = t; songOut = !isFile(v.id) && [101, 150, 153].includes(c) ? v : null; ui();
}
function ytState(s) {
  ytSt = s; const v = songView(); if (!v) { if (ytPlaying()) yt.pauseVideo(); return; } // 다른 화면으로 옮긴 뒤에는 소리가 나지 않게 한다
  const t = yt.getVideoData?.()?.title; if (t) v.t = t;
  if (S?.saved) { if (s === 1) ytWant ? ytWant(true) : songFollow(); else if (s === 3) songStall(); else { ytAt = yt.getCurrentTime(); if (s === 2 && playing()) player.pause(); } return; }
  if (s === 1) { const L = [{ id: v.id, at: v.at, t: v.t, ...(isFile(v.id) ? { k: v.k, n: v.n } : {}) }, ...songs.filter(q => q.id !== v.id)]; songs = L.slice(0, 12); store.set('songs', songs); L.slice(12).forEach(q => isFile(q.id) && DB.delFile(q.id).catch(() => {})); if (stream && !run) return listen(); }
  if (s === 0 && rec) return recStop('노래가 끝나서 녹음을 저장했습니다.');
  if ((s === 0 || s === 2) && run && !rec) return freeze(); // 멈추면 방금 부른 부분을 드래그해서 볼 수 있다
  ui();
}
function songReady(then) { // 마이크를 켠 뒤에 시작한다. 마이크를 못 켜도 반주는 나온다
  if (stream) { audio(); then(); } else openMic().then(() => { if (mode === 'song' && song) then(); });
}
// 아이폰은 영상을 처음 한 번은 직접 눌러야 재생해 준다. 재생이 시작되지 않으면 그때만 알려 준다
let goT; function songGo() { yt.playVideo(); clearTimeout(goT); if (matchMedia('(pointer: coarse)').matches) goT = setTimeout(() => { if (songView() && !ytPlaying() && ytSt !== 0) toast('영상이 나오지 않으면 영상에 있는 재생 버튼을 눌러 주세요.', 8000); }, 3000); }
const songToggle = () => { if (!yt?.playVideo) return toast('영상을 불러오는 중입니다.', 2500); clearTimeout(goT); ytPlaying() ? yt.pauseVideo() : songReady(songGo); };
const songRestart = () => { if (!yt?.seekTo) return toast('영상을 불러오는 중입니다.', 2500); songReady(() => { yt.seekTo(song.at, true); songGo(); }); };
const songRec = () => { if (!yt?.playVideo) return toast('영상을 불러오는 중입니다.', 2500); songReady(() => { if (!stream) return; if (!ytPlaying()) songGo(); ear.at = -1e9; recStart(); }); };
let ytAt = 0, hushT = -1e9; // 영상이 멈춘 자리, 앱이 영상을 멈춘 때
function songFollow() { // 다시 듣기: 앱의 버튼 말고 영상에 있는 재생 버튼을 눌러도 목소리가 함께 나온다. 영상에서 자리를 옮겼으면 그 자리부터 듣는다
  if (!S.song.seg.length || !S.pcm.length || playing() || opening || performance.now() - hushT < 700) return;
  const v = yt.getCurrentTime(), g = S.song.seg.find(g => v <= g[2] + g[1] * g[3] + .4) || S.song.seg.at(-1); if (Math.abs(v - ytAt) > 1.2) viewT = clamp((v - g[2]) / g[3] + syncOf(), S.first, S.len); togglePlay();
}
const songAgain = () => { const q = S.song; closeTake(); if (song?.id !== q.id) songOpen({ id: q.id, at: songs.find(s => s.id === q.id)?.at || 0, t: q.t, k: q.k }); }; // 다시 부르기
const songHush = () => { clearTimeout(goT); hushT = performance.now(); ytWant?.(false); if (yt?.pauseVideo && ![0, 2, 5].includes(ytSt)) yt.pauseVideo(); }; // 광고가 나오는 중에도 멈춘다
function songNew() { if (rec) return toast('녹음을 끝낸 뒤에 바꿔 주세요.'); songHush(); if (run) freeze(); song = null; songMsg = ''; $('sUrl').value = ''; if (stream) listen(); ui(); }
// 녹음하는 동안 녹음 시간과 영상 시간을 함께 적어 두면, 다시 들을 때 반주를 같은 자리에 맞출 수 있다
function songMark(t, c) { // 두 시계를 바로 이어서 읽는다. ctx.currentTime은 묶음 단위로 뛰어서 평균 반 묶음만큼 앞서 있다
  if (!rec.map || c - rec.mt < .3 || ytSt !== 1) return; rec.mt = c; const r = rec, from = S.t0 + r.from + (ctx.baseLatency || 0) / 2; setTimeout(() => { if (rec === r && ytSt === 1) r.map.push([ctx.currentTime - from, yt.getCurrentTime(), yt.getPlaybackRate?.() || 1]); });
}
function songSeg(map) { // [시작, 끝, 어긋남, 빠르기]: 영상 시간 = 어긋남 + 녹음 시간 × 빠르기
  const o = []; let g = null, h = []; // h: 방금부터 벗어난 표시들. 세 번 이어서 같은 만큼 벗어나면 영상이 잠깐 멈췄던 것이므로 거기서 나눈다
  for (const [t, v, r] of map) {
    const d = v - t * r, off = g && Math.abs(d - median(g.d)); if (!g || g.r !== r || t - g.b > 1.2 || off > .35) { o.push(g = { a: t, b: t, r, d: [d] }); h = []; continue; }
    g.b = t; if (off <= .04) { h = []; g.d.push(d); continue; } h = [...h.filter(q => Math.abs(q[1] - d) < .02), [t, d]]; if (h.length > 2) { g.b = h[0][0]; o.push(g = { a: h[0][0], b: t, r, d: h.map(q => q[1]) }); h = []; }
  }
  return o.filter(g => g.d.length > 1 || o.length === 1).map(g => [+g.a.toFixed(2), +g.b.toFixed(2), +median(g.d).toFixed(3), g.r]);
}
// 녹음과 함께 적어 두는 것: in 입력 지연, out 출력 지연, x 장치의 몫, dev 장치 이름, rt 이 녹음에서 바로 잰 늦은 시간(있을 때만), lag 모두 더한 값
const ms_ = v => +v.toFixed(4), songInfo = r => { if (!r.map) return {}; const i = r.inn?.length ? median(r.inn) : inNow(), out = outNow(), x = devX(), rt = r.rts?.length ? median(r.rts) : 0; return { song: { id: r.song.id, t: r.song.t, ...(r.song.k ? { k: r.song.k } : {}), seg: songSeg(r.map), in: ms_(i), out: ms_(out), x: ms_(x), dev: devKey(), ...(rt ? { rt: ms_(rt) } : {}), lag: ms_(rt || i + out + x) } }; };
const syncHand = () => { const s = S?.song; return s?.dev === undefined ? opt.sync ?? undefined : lags[s.dev]?.hand; }; // 손으로 맞춘 값은 그때 쓴 장치에 남는다. 예전 녹음은 장치를 모르므로 함께 쓰는 값을 따로 둔다
function syncOf() { // 입력 지연과 장치의 몫은 녹음할 때의 것이다. 출력 지연은 내 파일이면 녹음할 때의 것(반주도 앱이 내므로 들을 때의 것은 서로 지워진다), 유튜브면 들을 때의 것을 쓴다
  const s = S?.song, h = syncHand(); if (h !== undefined) return h; if (!s?.dev) return s?.lag ?? inNow() + outNow() + devX();
  return s.in + (s.rt ? s.rt - s.in - s.out : lags[s.dev]?.x ?? s.x) + (isFile(s.id) ? s.out : outNow() * rate);
}
const segAt = t => { const g = S.song.seg; return g.find(q => t <= q[1] + .4) || g[g.length - 1]; };
// 배속을 바꾸면 재생기의 시간이 실제로 나는 소리보다 조금 늦게 간다(재 본 값). 목소리와 반주가 같은 배속이면 서로 지워진다
const wob = q => Math.abs(q - 1) < .002 ? 0 : q < 1 ? -.02 : -.009, wobOf = g => { const k = 2 ** ((isFile(S.song.id) && yt?.key || 0) / 12), w = r => wob(r / k) * k; return wob(rate) + (w(g[3]) - w(g[3] * rate)) / g[3]; };
const mrRaw = t => { const g = segAt(t); return g ? g[2] + (t - syncOf() - wobOf(g)) * g[3] : null; }, mrAt = t => { const v = mrRaw(t); return v === null ? null : Math.max(0, v); }; // 녹음의 t초에 들리던 반주의 자리
let syncT = 0, syncG = null, syncD = [], syncV = null, syncHold = false, hopLag = .006, playLag = .006; // hopLag·playLag: 자리를 옮기거나 틀 때 목소리가 늦어지는 시간. 재 가면서 고친다
const songT = () => { const g = syncG, v = yt.getCurrentTime(); syncT = performance.now(); syncD = []; syncHop = false; syncV = v - syncT / 1000 * g[3] * rate; return clamp((v - g[2]) / g[3] + syncOf() + wobOf(g) + playLag * rate, S.first, S.len); }; // 지금 틀면 맞는 목소리의 자리
async function songCue(t) { // 다시 듣기: 영상이 나오기 시작할 때까지 기다린다. 반환: 목소리를 시작할 시간
  const g = segAt(t); syncHold = false; syncG = null; if (!yt?.playVideo || !g) return t; syncG = g; yt.setPlaybackRate(g[3] * rate); yt.setVolume(opt.mrVol); yt.seekTo(mrAt(t), true); yt.playVideo();
  const ok = ytSt === 1 && await new Promise(r => setTimeout(() => r(ytSt === 1), 350)) || await new Promise(r => { const T = setTimeout(() => { r(false); toast('영상이 나오지 않으면 영상에 있는 재생 버튼을 눌러 주세요.', 8000); }, 5000); ytWant = v => { clearTimeout(T); r(v); }; }); ytWant = null;
  return ok ? songT() : t;
}
// 화면을 그릴 때마다 둘의 자리를 견줘서 0.35초 동안 고르게 0.01초 넘게 벌어져 있으면 목소리를 옮긴다. 유튜브는 처음 튼 뒤 0.3초쯤 시간을 틀리게 알려 줄 때가 있어서 고르지 않은 동안은 기다린다
function songSync() {
  const n = performance.now(); if (!S?.song || !yt?.getCurrentTime || ytSt !== 1 || player.seeking || hopT) return; const t = player.currentTime + S.first, g = segAt(t); if (!g) return;
  if (g !== syncG) { if (syncG?.[3] !== g[3]) yt.setPlaybackRate(g[3] * rate); syncG = g; syncD = []; syncV = null; } const v = yt.getCurrentTime(), d = (v - mrRaw(t)) / g[3];
  if (Math.abs(d) > 1.5 && !syncHold) { syncD = []; if (n - syncT > 1000) { syncT = n; yt.seekTo(mrAt(t), true); } return; } if (syncHold) return songHop(d);
  syncD.push([n, d, v - n / 1000 * g[3] * rate]); while (n - syncD[0][0] > 400) syncD.shift(); if (n - syncD[0][0] < 330 || syncD.length < 6) return;
  const a = syncD.map(q => q[1]).sort((x, y) => x - y), m = a[a.length >> 1]; if (a[a.length - 1 - (a.length >> 3)] - a[a.length >> 3] > .012) return;
  if (syncV !== null) { if (Math.abs(median(syncD.map(q => q[2])) - syncV) < .008 && Math.abs(m) < .3) syncHop ? hopLag = clamp(hopLag + m * .7, 0, .2) : playLag = clamp(playLag + m * .7, 0, .2); syncV = null; }
  if (Math.abs(m) > .01) songHop(m);
}
let hopT = 0, syncHop = false;
function songHop(d) { // 목소리를 잠깐(0.04초쯤) 줄인 사이에 옮긴다. 그래야 "툭" 소리가 나지 않는다
  clearTimeout(hopT); const s = S, wait = syncHold ? 0 : 22; syncHold = false; playG.gain.setTargetAtTime(0, ctx.currentTime, .004);
  hopT = setTimeout(() => {
    hopT = 0; if (S !== s || !playing()) return setPlay(); const up = () => { clearTimeout(T); player.removeEventListener('seeked', up); syncD = []; setPlay(); }, T = setTimeout(up, 400); player.addEventListener('seeked', up);
    syncHop = true; syncV = yt.getCurrentTime() - performance.now() / 1000 * syncG[3] * rate; player.currentTime = Math.max(0, player.currentTime + d + hopLag * rate);
  }, wait);
}
function songStall() { if (!playing() || yt.file || !S.song.seg.length) return; syncHold = true; syncD = []; playG.gain.setTargetAtTime(0, ctx.currentTime, .01); } // 영상이 끊긴 동안은 목소리도 쉬고, 다시 나오면 그 자리로 맞춘다
const thumbOf = id => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
function songUI() {
  { const box = S?.saved && S.song && upQ.matches ? $('sctl') : $('rctl'), p = $('pvL'); if (p.parentNode !== box) box === $('rctl') ? box.prepend(p) : $('mrL').after(p); put(p.firstElementChild, S?.saved && S.song ? '목소리' : '음량'); }
  const v = songView(), pick = mode === 'song' && !S?.saved && !song; document.body.dataset.song = v ? '1' : pick ? '0' : ''; $('sPick').hidden = !pick; $('sPlay').hidden = !v; const fl = !!v && isFile(v.id); $('mrBox').hidden = !fl; $('yt')?.toggleAttribute('hidden', fl);
  if (pick) {
    const link = ytId($('sUrl').value), txt = $('sUrl').value.trim(); put($('sGo'), songWait ? '불러오는 중' : !txt && canPaste ? '붙여넣기' : txt && !link && !/https?:|www\.|\.com/i.test(txt) ? '유튜브에서 찾기' : '불러오기'); $('sGo').disabled = songWait || !txt && !canPaste; $('sAct').hidden = !songOut || !songMsg || PHONE; $('sTip').hidden = !$('sAct').hidden || !!songMsg && !!songOut; put($('sMsg'), songMsg || '이어폰으로 들으면 반주가 마이크로 들어가지 않습니다');
    const h = songs.length ? `<h2>최근에 부른 노래</h2><div class="sg_">${songs.map(s => `<div><button data-id="${s.id}" tabindex="-1" aria-hidden="true">${isFile(s.id) ? `<span class="ph">${ic('song')}</span>` : `<img src="${thumbOf(s.id)}" alt="" loading="lazy" referrerpolicy="no-referrer">`}</button><button data-id="${s.id}"><b>${esc(s.t || '제목 없음')}</b></button><button data-del="${s.id}" aria-label="목록에서 지우기">${ic('x')}</button></div>`).join('')}</div>` : ''; if ($('sList')._t !== h) $('sList').innerHTML = $('sList')._t = h;
  }
  if (!v) return; const old = !!S?.saved; $('mrL').hidden = IOS && !fl; $('keyL').hidden = $('mrSeek').parentElement.hidden = old; put($('mrT'), fl ? v.t : ''); mrUI(); $('syL').hidden = !old || !S.song.seg.length; $('mrRate').hidden = old; put($('sBarT'), v.t || '노래 부르기'); put($('mrRate'), `${mrRate}배속`);
  const set = (id, x, p, o) => { const e = $(id); e.value = x; e.style.setProperty('--v', p + '%'); put(e.parentElement.querySelector('output'), o); }; set('mrVol', opt.mrVol, opt.mrVol, opt.mrVol + '%'); const y = syncOf(); set('sync', Math.round(y * 100), clamp((y + .5) * 100, 0, 100), y.toFixed(2) + '초'); $('syA').hidden = $('syL').hidden; $('syA').setAttribute('aria-pressed', syncHand() === undefined);
}
const canPaste = !!navigator.clipboard?.readText;
async function pasteUrl() {
  try { const t = (await navigator.clipboard.readText()).trim(); if (!t) return toast('복사한 링크가 없습니다.', 3000); $('sUrl').value = t.slice(0, 300); songMsg = ''; songUI(); }
  catch { $('sUrl').focus(); toast(PHONE ? '입력 칸을 길게 눌러서 붙여 넣으세요.' : '입력 칸에 Ctrl+V로 붙여 넣으세요.', 4000); }
}
$('sForm').onsubmit = e => {
  e.preventDefault(); const s = $('sUrl').value.trim(), q = ytId(s); if (songWait) return; if (!s) return canPaste && pasteUrl(); if (q) return songOpen(q);
  if (/https?:|www\.|\.com/i.test(s)) { songMsg = /youtu/i.test(s) ? '영상 하나를 연 뒤 그 링크를 복사해서 넣어 주세요.' : '유튜브 링크만 넣을 수 있습니다. 다른 노래는 파일로 열어 주세요.'; return ui(); }
  window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(s + ' 금영노래방'), '_blank', 'noopener'); songMsg = '영상의 링크를 복사해서 여기에 붙여 넣으세요.'; $('sUrl').value = ''; ui();
};
$('sAct').onclick = () => { const v = songOut, w = Math.min(640, screen.availWidth); window.open(`https://www.youtube.com/watch?v=${v.id}${v.at ? `&t=${v.at}s` : ''}`, 'pitchmony-yt', `popup,width=${w},height=${Math.round(w * .8)},left=0,top=0`); setMode('free'); ui(); toast('유튜브에서 노래를 틀고 여기에서 녹음하세요.', 8000); };
$('sUrl').oninput = () => { songMsg = ''; songUI(); };
$('sList').onclick = e => { const b = e.target.closest('button'); if (!b || songWait) return; if (b.dataset.del) return songForget(b.dataset.del); songOpen(songs.find(s => s.id === b.dataset.id)); };
async function songForget(id) { const L = songs, f = isFile(id) && await DB.getFile(id).catch(() => null); songDrop(id); songUI(); undo('목록에서 지웠습니다.', async () => { if (f) await DB.file(f); songs = L; store.set('songs', L); }); }
$('mrVol').oninput = () => { setOpt('mrVol', +$('mrVol').value); yt?.setVolume?.(opt.mrVol); songUI(); };
function syncSet(v) { // v: 손으로 맞춘 값, 없으면 자동
  const k = S?.song?.dev; if (k === undefined) setOpt('sync', v ?? null); else { const { hand, ...q } = lags[k] || {}; lags[k] = v === undefined ? q : { ...q, hand: v, d: Date.now() }; lagSave(); } syncD = []; syncV = null; songUI();
}
$('sync').oninput = () => syncSet(+$('sync').value / 100);
// 자동 맞춤: 손으로 맞춘 값을 지운다. 이 장치를 아직 재지 못했거나 이미 자동이면 직접 잴 수 있게 물어본다
const syncHere = () => S?.song?.dev === undefined || S.song.dev === devKey() || !stream && S.song.dev.split('|')[0] === outName; // 지금 쓰는 장치로 부른 녹음인지
$('syA').onclick = () => { const s = S.song, hand = syncHand() !== undefined; if (hand && (s.rt || lags[s.dev]?.x !== undefined || !syncHere())) { syncSet(); return toast('자동으로 맞췄습니다.', 2500); } syncAsk(hand); };
function syncAsk(hand) {
  const say = t => put($('syT'), t); let live = true;
  $('ask').innerHTML = `${askHead('싱크 자동 맞춤')}<p id="syT">이어폰을 마이크 가까이에 대고 측정을 누르세요. 2초 동안 소리가 납니다.</p><div class="rows_"><button class="btn pri" data-go>측정</button>${hand ? '<button class="btn" data-guess>측정하지 않고 맞추기</button>' : ''}</div>`;
  $('ask').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.close !== undefined) return; if (b.dataset.guess !== undefined) { syncSet(); $('dAsk').close(); return toast('자동으로 맞췄습니다.', 2500); }
    b.disabled = true; put(b, '측정 중'); const s = S, v = await lagTest(() => live); if (!live) return; b.disabled = false; put(b, '다시 측정'); if (v === null) return say('소리를 찾지 못했습니다. 이어폰을 마이크에 더 가까이 대고 음량을 조금 올린 뒤 다시 측정하세요.');
    const q = S === s && s?.song; $('dAsk').close(); if (!q) return; if (q.dev !== undefined && q.dev !== devKey()) return toast('다른 장치로 한 녹음이라 그대로 두었습니다. 다음 녹음부터 맞춥니다.', 7000);
    if (q.dev === undefined) { q.lag = ms_(v); songKeep(s); } syncSet(); toast(`측정한 값으로 맞췄습니다. (${syncOf().toFixed(2)}초)`, 3500);
  };
  $('dAsk').addEventListener('close', () => { live = false; }, { once: true }); $('dAsk').showModal();
}
const songKeep = s => s.meta && DB.get(s.meta.id).then(d => d && DB.put(s.meta, { ...d, song: s.song })).catch(() => {});
$('mrRate').onclick = () => { mrRate = mrRate === 1 ? .75 : mrRate === .75 ? .5 : 1; yt?.setPlaybackRate?.(mrRate); songUI(); };
$('mrNew').onclick = () => goBack();
// 영상을 누르면 키보드가 영상 쪽으로 넘어가므로 돌려받는다. Tab 키로 들어간 경우는 그대로 둔다
let tabAt = 0; addEventListener('keydown', e => { if (e.code === 'Tab') tabAt = performance.now(); }, true);
addEventListener('blur', () => setTimeout(() => { const f = $('yt'); if (document.activeElement === f && performance.now() - tabAt > 500) f.blur(); }));
