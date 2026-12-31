// ---- 내 파일로 부르기: 기기에 있는 노래 파일을 틀고 키를 바꾼다. 유튜브 재생기와 같은 이름의 함수를 갖춰서 나머지 코드는 어느 쪽인지 몰라도 된다 ----
// 키 바꾸기: 소리를 r배 빠르고 높게 읽히는 WAV로 만들고(머리말의 표본 속도만 바꾼다) 브라우저가 음높이를 지키면서 1/r배로 늦추게 하면 빠르기는 그대로고 키만 바뀐다
const isFile = id => String(id).startsWith('f:'), KEYS = 7, keyTxt = k => k ? (k > 0 ? '+' : '−') + Math.abs(k) : '원래 키';
let mrP = null;
function mrPlayer() {
  const v = $('mrV'), W = [new Audio(), new Audio()], fade = .04; let G = null, on = v, r = 1, rt = 1, vol = 1, st = 5, key = 0, want = 0, busy = null, body = null, file = null, title = '', urls = [], T0 = 0;
  const all = [v, ...W], at = e => e.currentTime * (e === v ? 1 : e.r), emit = s => { if (s === st && s !== 1) return; st = s; if (yt === P) ytState(s); };
  for (const e of all) {
    e.preservesPitch = e.webkitPreservesPitch = true; e.r = 1; e.preload = 'auto';
    e.onplaying = () => e === on && emit(1); e.onpause = () => e === on && !e.ended && emit(2); e.onended = () => { if (e === on) emit(0); };
    e.onwaiting = () => e === on && !e.paused && emit(3);
  }
  v.onerror = () => { if (file && yt === P) { const f = file; file = null; ytFail('file', f); } };
  function graph() { audio(); if (G) return; const out = ctx.createGain(); out.connect(ctx.destination); G = all.map(e => { const g = ctx.createGain(); g.gain.value = e === on ? 1 : 0; ctx.createMediaElementSource(e).connect(g).connect(out); return g; }); G.out = P.out = out; P.setVolume(vol * 100); }
  // 휴대폰은 직접 누른 순간에 한 번이라도 재생해 본 재생기만 나중에 틀어 준다. 그래서 처음 누를 때 소리 없는 파일로 미리 틀어 둔다
  const mute = URL.createObjectURL(wavBlob(new Int16Array(800), 8000)), open_ = () => { if (yt !== P) return; removeEventListener('click', open_, true); for (const e of W) if (!e.u) { e.src = mute; e.play().then(() => { if (e !== on && !e.u) e.pause(); }, () => {}); } };
  addEventListener('click', open_, true);
  const mix = (e, x, s = fade) => G[all.indexOf(e)].gain.setTargetAtTime(x, ctx.currentTime, s / 3), once = (e, n, ms = 4000) => new Promise(ok => { const f = () => { clearTimeout(t); e.removeEventListener(n, f); ok(); }, t = setTimeout(f, ms); e.addEventListener(n, f); });
  const speed = () => { for (const e of all) e.playbackRate = e.defaultPlaybackRate = rt / e.r; };
  const pcm = () => bodyP ||= decode().catch(e => { bodyP = null; throw e; }); let bodyP = null;
  async function decode() { // 키를 바꾸려면 파일을 한 번 풀어 두어야 한다
    const f = file, b = await new OfflineAudioContext(2, 1, ctx?.sampleRate || 48000).decodeAudioData(await f.arrayBuffer()), n = b.length, L = b.getChannelData(0), R = b.getChannelData(b.numberOfChannels > 1 ? 1 : 0), o = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; if (i % 1e6 === 999999) await new Promise(q => setTimeout(q)); }
    if (file !== f) throw 0; body = { b: new Blob([o]), n: n * 2, sr: b.sampleRate };
  }
  const wait = ms => new Promise(q => setTimeout(q, ms)), hop = async (e, t) => { const w = once(e, 'seeked', 1500); e.currentTime = clamp(t, 0, (P.getDuration() || 1e9) - .1) / e.r; await w; };
  // 새 키의 소리를 쉬고 있는 재생기에 준비해서 같은 자리까지 맞춘 뒤 겹쳐서 넘긴다. 그래서 바꾸는 동안에도 노래가 끊기지 않는다
  // 준비하는 동안 키를 또 바꾸거나 다른 노래를 열면 그만두고, 멈추거나 틀거나 자리를 옮기면 그대로 따라간다. 지금 나오는 재생기(on)는 넘기는 순간까지 건드리지 않는다
  async function turn(k) {
    const id = T0, old = on, gone = () => id !== T0 || want !== k; let e = v;
    if (k) {
      await pcm(); if (gone()) return; e = W.find(w => w !== old); const q = 2 ** (k / 12), sr = Math.round(body.sr * q), u = URL.createObjectURL(new Blob([wavBlob({ length: body.n }, sr, 2).slice(0, 44), body.b], { type: 'audio/wav' }));
      if (e.u) URL.revokeObjectURL(e.u); const w = once(e, 'loadedmetadata'); e.r = sr / body.sr; e.src = e.u = u; e.load(); speed(); await w; if (gone()) return; if (e.readyState < 1) throw new Error('load');
    }
    const live = () => !old.paused && !old.ended;
    for (let i = 0; i < 20; i++) { // 두 재생기의 자리와 재생 상태가 같아질 때까지 맞춘다
      if (live()) {
        if (e.paused) { await hop(e, at(old) + .25 * rt); if (gone()) return e.pause(); if (!live()) continue; graph(); mix(e, 0, .001); await e.play(); } if (e.ended) break;
        await wait(100); if (gone()) return e.pause(); if (!live()) continue; const d = at(old) - at(e); if (Math.abs(d) < .02 || i > 8 && Math.abs(d) < .1) break; await hop(e, at(e) + d + .03 * rt);
      } else { e.pause(); if (Math.abs(at(old) - at(e)) < .02) break; await hop(e, at(old)); }
      if (gone()) return e.pause();
    }
    on = e; r = e.r; key = k; if (G) { mix(e, 1); mix(old, 0); } if (e.ended) emit(0); else if (st !== 5 && st && (st === 2) !== e.paused) emit(e.paused ? 2 : 1);
    await wait(80); if (id === T0 && (old !== v || !hasPic())) old.pause(); // 소리가 다 줄어든 다음에 끈다. 이때까지 기다려야 다음 차례가 이 재생기를 다시 쓸 수 있다
  }
  const go = quiet => { // 마지막에 고른 키가 될 때까지 바꾼다. 도중에 고른 키는 건너뛴다
    const id = T0; busy = (async () => { while (id === T0 && want !== key) await turn(want); })().catch(() => { if (id !== T0) return; want = key; if (song && yt === P) keySave(key); if (!quiet) toast('이 파일은 키를 바꿀 수 없습니다.'); }).finally(() => { if (id === T0) { busy = null; mrUI(); } }); mrUI(); return busy;
  };
  const hasPic = () => v.videoWidth > 0;
  // 영상 파일은 그림이 소리를 따라간다
  setInterval(() => { if (yt !== P || !file) return; if (on !== v && hasPic()) { if (!on.paused && v.paused && !v.ended) v.play().catch(() => {}); if (on.paused && !v.paused) v.pause(); if (Math.abs(v.currentTime - at(on)) > .15) v.currentTime = at(on); } mrUI(); }, 250);
  const P = {
    file: true, get key() { return want; }, get busy() { return !!busy; },
    load(f, t, k = 0) {
      for (const e of all) { e.pause(); if (e.u) URL.revokeObjectURL(e.u); e.u = ''; if (e !== v) e.removeAttribute('src'); } if (G) all.forEach(e => mix(e, e === v ? 1 : 0, .001)); on = v; r = 1; st = 5; key = 0; want = k; busy = null; body = bodyP = null; file = f; title = t; v.src = v.u = URL.createObjectURL(f); v.r = 1; v.load(); speed();
      const id = ++T0; if (k) go(true); else if (!PHONE) setTimeout(() => id === T0 && pcm().catch(() => {}), 800); mrUI(); // PC에서는 미리 풀어 둔다. 그래야 처음 누를 때도 바로 바뀐다
    },
    setKey(k) { want = clamp(k, -KEYS, KEYS); graph(); if (busy) { mrUI(); return busy; } return go(); }, // 연달아 누르면 마지막 키로 간다
    async playVideo() { graph(); if (busy && st === 5) await busy; if (on.ended) on.currentTime = 0; on.play().catch(() => emit(2)); }, pauseVideo() { on.pause(); if (st === 3) emit(2); },
    seekTo(t) { on.currentTime = Math.max(0, t) / on.r; if (on !== v && hasPic()) v.currentTime = Math.max(0, t); },
    getCurrentTime: () => at(on), getDuration: () => isFinite(v.duration) ? v.duration || 0 : body ? body.n / 2 / body.sr : 0, setVolume(x) { vol = x / 100; if (G) G.out.gain.setTargetAtTime(vol ** 1.5, ctx.currentTime, .02); }, setPlaybackRate(x) { rt = x; speed(); }, getPlaybackRate: () => rt, getVideoData: () => ({ title }), getPlayerState: () => st
  };
  return P;
}
let mrDrag = false;
function mrUI() { // 재생 위치와 키 표시
  const f = yt?.file; if (f) { const d = yt.getDuration(), t = mrDrag ? +$('mrSeek').value : yt.getCurrentTime(); $('mrSeek').max = d || 1; if (!mrDrag) $('mrSeek').value = t; $('mrSeek').style.setProperty('--v', (d ? t / d * 100 : 0) + '%'); put($('mrTm'), `${mmss(t)} / ${mmss(d)}`); $('mrBox').classList.toggle('pic', $('mrV').videoWidth > 0); }
  const k = f ? yt.key : 0; put($('key'), f ? keyTxt(k) : '키 조절'); $('keyL').classList.toggle('one', !f); for (const e of [$('key'), $('keyNow')]) e?.classList.toggle('wait', !!f && yt.busy); document.querySelectorAll('[data-k="-1"]').forEach(b => b.disabled = k <= -KEYS); document.querySelectorAll('[data-k="1"]').forEach(b => b.disabled = k >= KEYS);
  if ($('keyNow')) { put($('keyNow'), keyTxt(k)); document.querySelectorAll('[data-key]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.key === k)); }
}
function setKey(k) {
  if (!yt?.file) return; if (rec) return toast('녹음을 끝낸 뒤에 바꿔 주세요.'); k = clamp(k, -KEYS, KEYS); if (song) keySave(k); yt.setKey(k);
}
function keySave(k) { song.k = k; songs = songs.map(s => s.id === song.id ? { ...s, k } : s); store.set('songs', songs); }
// 유튜브 영상의 소리는 유튜브 규정상 바꿀 수 없다. 그래서 키가 다른 영상을 찾아 주거나 파일로 부르게 한다
const songName = t => (t || '').replace(/\[[^\]]*\]|\([^)]*\)|【[^】]*】/g, ' ').split(/\s[/|│ㅣ]\s?/)[0].replace(/(금영|TJ|태진)\s*노래방|노래방|karaoke|instrumental|\binst\b\.?|\bMR\b|\bKY\b\.?\s*\d*|No\.\s*\w+|반주|[남여]자?\s?키|원키/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–]+|[\s\-–]+$/g, '');
function keyAsk() {
  const f = yt?.file; if (rec) return toast('녹음을 끝낸 뒤에 바꿔 주세요.');
  $('ask').innerHTML = f ? `${askHead('키 조절')}<div class="stp big_"><button data-k="-1" aria-label="낮추기"><svg class="i"><use href="#i-less"/></svg></button><b id="keyNow"></b><button data-k="1" aria-label="높이기"><svg class="i"><use href="#i-more"/></svg></button></div><div class="rows_"><button class="btn" data-key="0">원래 키</button><button class="btn" data-key="-4">여자 노래를 남자 키로 (−4)</button><button class="btn" data-key="4">남자 노래를 여자 키로 (+4)</button></div>`
    : `${askHead('키 조절')}<p>유튜브 영상의 키는 바꿀 수 없습니다. 키가 다른 영상을 찾거나, 노래 파일을 열면 키를 바꿀 수 있습니다.</p><div class="rows_"><button class="btn" data-find="남자키">남자 키 영상 찾기</button><button class="btn" data-find="여자키">여자 키 영상 찾기</button><button class="btn" data-open>내 파일 열기</button></div>`;
  $('ask').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.close !== undefined) return; if (b.dataset.k) return setKey(yt.key + +b.dataset.k); if (b.dataset.key) return setKey(+b.dataset.key);
    $('dAsk').close(); if (b.dataset.open !== undefined) return $('sPickF').click(); const t = songName(song?.t); songNew(); window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(`${t} 노래방 ${b.dataset.find}`), '_blank', 'noopener'); songMsg = '영상의 링크를 복사해서 여기에 붙여 넣으세요.'; ui();
  };
  mrUI(); $('dAsk').showModal();
}
async function fileOpen(f) {
  if (!f) return; if (rec) return toast('녹음을 끝낸 뒤에 바꿔 주세요.'); if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|m4a|aac|wav|flac|ogg|opus|mp4|webm|mov)$/i.test(f.name)) { songMsg = '음악이나 영상 파일만 열 수 있습니다.'; return ui(); }
  if (mode !== 'song' || S?.saved) setMode('song'); songHush(); const q = { id: 'f:' + Date.now().toString(36), at: 0, t: f.name.replace(/\.\w+$/, ''), k: 0 }, same = songs.find(s => isFile(s.id) && s.t === q.t && s.n === f.size); if (same) return songOpen({ ...same, f });
  q.n = f.size; DB.file({ k: q.id, f }).catch(() => {}); songOpen({ ...q, f }); // 보관할 자리가 없어도 지금 부르는 데에는 문제가 없다
}
$('sFile').onclick = () => $('sPickF').click(); $('sPickF').onchange = e => { const f = e.target.files[0]; e.target.value = ''; fileOpen(f); };
$('keyL').onclick = e => { const b = e.target.closest('button'); if (b) b.dataset.k ? setKey(yt.key + +b.dataset.k) : keyAsk(); };
$('mrSeek').oninput = () => { mrDrag = true; mrUI(); }; $('mrSeek').onchange = () => { yt?.seekTo(+$('mrSeek').value, true); mrDrag = false; mrUI(); };
$('song').ondragover = e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); }; $('song').ondrop = e => { const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); fileOpen(f); } };
