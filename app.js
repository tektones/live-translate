// Live Translate — browser-only client for Gemini Live Translate.
// Audio goes from this page straight to Google with the user's own API key. There is no server of ours.
'use strict';

const MODEL = 'gemini-4-live-translate';
const WS_URL = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=';
const RATE = 16000;
const BATCH = 5;              // 5 x 20 ms = send audio every 100 ms
const MAX_QUEUE = 3000;       // keep up to 60 s of audio while reconnecting

const $ = (id) => document.getElementById(id);
const store = {
  get: (k, d) => { try { const v = localStorage.getItem('lt_' + k); return v === null ? d : v; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('lt_' + k, v); } catch {} },
  del: (k) => { try { localStorage.removeItem('lt_' + k); } catch {} },
};

// ---------- interface language ----------
const navLang = (navigator.language || 'en').slice(0, 2);
// Interface language: ?lang= from a link (e.g. the tektones site) wins and is remembered; then the user's
// earlier choice; then the language picked on the tektones site (same origin); then the browser language.
const urlLang = new URLSearchParams(location.search).get('lang');
if (urlLang && I18N[urlLang]) store.set('ui', urlLang);
let siteLang = null; try { siteLang = localStorage.getItem('lang'); } catch {}
let ui = store.get('ui', I18N[siteLang] ? siteLang : (I18N[navLang] ? navLang : 'en'));
if (!I18N[ui]) ui = 'en';
const T = (k) => (I18N[ui] && I18N[ui][k]) || I18N.en[k] || k;
function applyUi() {
  document.documentElement.lang = ui;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T(e.dataset.t); });
  $('key').placeholder = T('keyPlaceholder');
  $('uiLang').value = ui;
  document.title = T('title');
  setState(T(stateKey), stateKind);
  applyOut();
  $('go').textContent = running ? T('stop') : T('start');
}

// ---------- output language ----------
const outSel = [$('outLang'), $('lang')];
outSel.forEach(s => OUT_LANGS.forEach(([v, n]) => { const o = document.createElement('option'); o.value = v; o.textContent = n; s.appendChild(o); }));
let out = store.get('out', ui !== 'en' ? ui : (OUT_LANGS.some(([v]) => v === navLang) ? navLang : 'en'));
function applyOut() {
  outSel.forEach(s => { s.value = out; });
  store.set('out', out);
  $('cap').dir = (out === 'he' || out === 'ar') ? 'rtl' : 'ltr';
  const name = (OUT_LANGS.find(([v]) => v === out) || [, out])[1];
  const em = $('emptyMsg'); if (em) em.textContent = T('empty').replace('{lang}', name);
}
outSel.forEach(s => s.onchange = () => { out = s.value; applyOut(); });

// ---------- theme ----------
let theme = store.get('theme', 'auto');
const mq = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const eff = theme === 'auto' ? (mq.matches ? 'dark' : 'light') : theme;
  document.documentElement.dataset.theme = eff;
  document.querySelector('meta[name="theme-color"]').content = eff === 'dark' ? '#1a1f26' : '#faf9f5';
  $('themeSel').value = theme; store.set('theme', theme);
}
$('themeSel').onchange = () => { theme = $('themeSel').value; applyTheme(); };
mq.addEventListener('change', () => { if (theme === 'auto') applyTheme(); });

// ---------- font size, original text ----------
let fs = +store.get('fs', 24);
const applyFs = () => { document.documentElement.style.setProperty('--fs', fs + 'px'); store.set('fs', fs); };
$('small').onclick = () => { fs = Math.max(14, fs - 2); applyFs(); };
$('big').onclick = () => { fs = Math.min(48, fs + 2); applyFs(); };
let showSrc = store.get('src', '0') === '1';
const applySrc = () => { $('src').classList.toggle('hidden', !showSrc); $('srcBtn').classList.toggle('on', showSrc); store.set('src', showSrc ? '1' : '0'); };
$('srcBtn').onclick = () => { showSrc = !showSrc; applySrc(); };

// ---------- views ----------
function showSetup(on) {
  $('view-setup').classList.toggle('hidden', !on);
  $('view-main').classList.toggle('hidden', on);
  $('backBtn').classList.toggle('hidden', !store.get('key', ''));
  if (on) { $('key').value = store.get('key', ''); $('testMsg').textContent = ''; }
}
$('setBtn').onclick = () => { if (!running) showSetup(true); };
$('backBtn').onclick = () => showSetup(false);
$('uiLang').onchange = () => { ui = $('uiLang').value; store.set('ui', ui); applyUi(); };
$('saveBtn').onclick = () => {
  const k = $('key').value.trim();
  if (!k) { $('testMsg').className = 'msg err'; $('testMsg').textContent = T('keyMissing'); return; }
  store.set('key', k); showSetup(false);
};
$('forgetBtn').onclick = () => { store.del('key'); $('key').value = ''; $('backBtn').classList.add('hidden'); };
$('testBtn').onclick = async () => {
  const k = $('key').value.trim();
  const m = $('testMsg');
  if (!k) { m.className = 'msg err'; m.textContent = T('keyMissing'); return; }
  m.className = 'msg'; m.textContent = T('testing');
  const r = await testKey(k);
  m.className = 'msg ' + (r.ok ? 'ok' : 'err');
  m.textContent = r.ok ? T('testOk') : T('testFail') + r.error;
};

// ---------- Gemini Live ----------
function instruction(target) {
  if (target === 'ko') {
    return '너는 강의를 한국어로 통역한다. 강사의 말은 처음부터 끝까지 존댓말(~습니다, ~요)로 옮긴다. ' +
      '강사가 인용하는 본문 속 인물의 대사도 존댓말 기준을 흐트러뜨리지 않는다. \'아\', \'어\' 같은 간투사는 옮기지 않는다.';
  }
  return `You interpret a lecture into ${LANG_EN[target] || target}. Translate the speaker faithfully and naturally, ` +
    'keeping names and technical terms. Do not render filler sounds such as "uh" or "um".';
}
function setupMsg(handle, target) {
  return { setup: {
    model: 'models/' + MODEL,
    generationConfig: { responseModalities: ['AUDIO'], translationConfig: { targetLanguageCode: target, echoTargetLanguage: false } },
    systemInstruction: { parts: [{ text: instruction(target) }] },
    sessionResumption: handle ? { handle } : {},
    contextWindowCompression: { slidingWindow: {} },
    inputAudioTranscription: {}, outputAudioTranscription: {},
  } };
}
const dec = new TextDecoder();
function parse(data) {
  try { return JSON.parse(typeof data === 'string' ? data : dec.decode(data)); } catch { return null; }
}
function closeReason(e) { return (e && (e.reason || ('code ' + e.code))) || 'closed'; }

function testKey(key) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (done) return; done = true; try { ws.close(); } catch {} resolve(r); };
    const ws = new WebSocket(WS_URL + encodeURIComponent(key));
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws.send(JSON.stringify(setupMsg(null, out)));
    ws.onmessage = (e) => { const m = parse(e.data); if (m && 'setupComplete' in m) finish({ ok: true }); };
    ws.onclose = (e) => finish({ ok: false, error: closeReason(e) });
    ws.onerror = () => {};
    setTimeout(() => finish({ ok: false, error: 'timeout' }), 15000);
  });
}

let running = false, gws = null, handle = null, queue = [], batch = [], conns = 0, liveReady = false;
let t0 = 0;
const log = [];   // {t, kind: 'in'|'out', text}

function connectOnce(key) {
  // Resolves with the reason this connection ended: 'goaway', 'stop', 'fatal:<msg>' or another string.
  return new Promise((resolve) => {
    let ended = false, setupOk = false;
    const end = (r) => { if (ended) return; ended = true; liveReady = false; try { ws.close(); } catch {} resolve(r); };
    const ws = new WebSocket(WS_URL + encodeURIComponent(key));
    gws = ws;
    ws.binaryType = 'arraybuffer';
    const setupTimer = setTimeout(() => { if (!setupOk) end('setup timeout'); }, 20000);
    ws.onopen = () => ws.send(JSON.stringify(setupMsg(handle, out)));
    ws.onmessage = (e) => {
      const m = parse(e.data); if (!m) return;
      if ('setupComplete' in m) {
        setupOk = true; clearTimeout(setupTimer); conns++; liveReady = true;
        setState(T('live'), 'live', 'live');
        flush();
        return;
      }
      const sc = m.serverContent || {};
      if (sc.inputTranscription && sc.inputTranscription.text) addIn(sc.inputTranscription.text);
      if (sc.outputTranscription && sc.outputTranscription.text) addOut(sc.outputTranscription.text);
      const u = m.sessionResumptionUpdate;
      if (u && u.resumable && u.newHandle) handle = u.newHandle;
      if (m.goAway) end('goaway');
    };
    ws.onclose = (e) => {
      clearTimeout(setupTimer);
      const r = closeReason(e);
      // A rejected key or model before setup is not worth retrying.
      if (!setupOk && (e.code === 1007 || e.code === 1008 || /api key|permission|not found|billing|location/i.test(r))) end('fatal:' + r);
      else end(r);
    };
    ws.onerror = () => {};
  });
}

function b64(buf) {
  const u = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
function sendAudio(buf) {
  gws.send(JSON.stringify({ realtimeInput: { audio: { data: b64(buf), mimeType: 'audio/pcm;rate=' + RATE } } }));
}
function flush() {
  while (liveReady && gws && gws.readyState === 1 && queue.length) sendAudio(queue.shift());
}
function onChunk(buf) {
  if (!running) return;
  batch.push(new Uint8Array(buf));
  if (batch.length < BATCH) return;
  const total = batch.reduce((a, b) => a + b.length, 0);
  const joined = new Uint8Array(total); let o = 0;
  batch.forEach(b => { joined.set(b, o); o += b.length; }); batch = [];
  queue.push(joined.buffer);
  if (queue.length > MAX_QUEUE / BATCH) queue.shift();
  flush();
}

async function runLoop(key) {
  let fails = 0;
  while (running) {
    setState(conns ? T('reconnecting') : T('connecting'), 'wait', conns ? 'reconnecting' : 'connecting');
    const reason = await connectOnce(key);
    if (!running) break;
    if (reason.startsWith('fatal:')) { setState(T('testFail') + reason.slice(6), 'err', 'fatal'); await stop(true); break; }
    if (reason === 'goaway') { fails = 0; continue; }
    fails++;
    if (fails >= 2) handle = null;
    if (fails >= 8) { setState(T('giveUp'), 'err', 'giveUp'); await stop(true); break; }
    await new Promise(r => setTimeout(r, Math.min(1000 * (1 + fails), 5000)));
  }
}

// ---------- captions ----------
let curP = null, curEnds = 0, lastOut = 0, follow = true, seg = null;
const segs = [];   // {start, end, out, src}
const cap = $('cap');
cap.addEventListener('scroll', () => {
  follow = cap.scrollHeight - cap.scrollTop - cap.clientHeight < 60;
  $('toBottom').classList.toggle('hidden', follow);
});
$('toBottom').onclick = () => { follow = true; cap.scrollTop = cap.scrollHeight; $('toBottom').classList.add('hidden'); };
const now = () => (Date.now() - t0) / 1000;

function addOut(t) {
  log.push({ t: now(), kind: 'out', text: t });
  const ts = Date.now();
  const empty = cap.querySelector('.empty'); if (empty) empty.remove();
  if (!curP || curEnds >= 2 || ts - lastOut > 3000) {
    if (curP) curP.classList.remove('cur');
    curP = document.createElement('p'); curP.className = 'cur'; cap.appendChild(curP); curEnds = 0;
    while (cap.children.length > 400) cap.firstChild.remove();
    if (seg && !seg.out) seg.start = now();          // source arrived first: keep it with this line
    else { seg = { start: now(), end: now(), out: '', src: '' }; segs.push(seg); }
  }
  let text = curP.textContent + t;
  if (out === 'ko') text = text.replace(/(^|[\s,.?!])(?:어|음)(?:,\s*|\s+(?=[가-힣]))/g, '$1');
  curP.textContent = text;
  seg.out = text; seg.end = now();
  curEnds += (t.match(/[.?!。！？](\s|$)/g) || []).length;
  lastOut = ts;
  if (follow) cap.scrollTop = cap.scrollHeight;
}
function addIn(t) {
  log.push({ t: now(), kind: 'in', text: t });
  if (seg) seg.src += t; else { seg = { start: now(), end: now(), out: '', src: t }; segs.push(seg); }
  const s = $('src'); s.textContent += t;
  if (s.textContent.length > 4000) s.textContent = s.textContent.slice(-3000);
  s.scrollTop = s.scrollHeight;
}
$('clearBtn').onclick = () => { cap.innerHTML = ''; curP = null; $('src').textContent = ''; };

// ---------- saving ----------
const pad = (n, w = 2) => String(Math.floor(n)).padStart(w, '0');
const hms = (s) => `${pad(s / 3600)}:${pad((s % 3600) / 60)}:${pad(s % 60)}`;
const srtTime = (s) => `${hms(s)},${pad((s % 1) * 1000, 3)}`;
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$('saveOpen').onclick = () => $('saveMenu').classList.toggle('hidden');
document.querySelectorAll('[data-fmt]').forEach(b => b.onclick = () => {
  const items = segs.filter(s => s.out.trim() || s.src.trim());
  if (!items.length) { setState(T('nothing'), '', 'nothing'); return; }
  const stamp = new Date(t0 || Date.now()).toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const fmt = b.dataset.fmt;
  let text;
  if (fmt === 'txt') text = items.map(s => s.out.trim()).filter(Boolean).join('\n\n') + '\n';
  else if (fmt === 'md') text = `# ${T('title')} ${new Date(t0 || Date.now()).toLocaleString()}\n\n` +
    items.map(s => `**[${hms(s.start)}]** ${s.out.trim()}\n\n> ${s.src.trim() || '—'}\n`).join('\n');
  else text = items.filter(s => s.out.trim()).map((s, i) =>
    `${i + 1}\n${srtTime(s.start)} --> ${srtTime(Math.max(s.end, s.start + 1.5))}\n${s.out.trim()}\n`).join('\n');
  download(`live-translate-${stamp}.${fmt}`, text);
  $('saveMenu').classList.add('hidden');
});

// ---------- state ----------
let stateKey = 'idle', stateKind = '';
function setState(text, kind, key) {
  if (key) stateKey = key; stateKind = kind || '';
  $('state').textContent = text;
  $('dot').className = 'dot' + (kind ? ' ' + kind : '');
}
let clockT = null;
function tick() {
  if (!running) { $('clock').textContent = ''; return; }
  const s = Math.floor(now()); $('clock').textContent = ' · ' + Math.floor(s / 60) + ':' + pad(s % 60);
}

// ---------- microphone ----------
let audioCtx = null, micStream = null, micSource = null, node = null, wakeLock = null;
const setSession = (t) => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} };
async function openMic() {
  setSession('play-and-record');
  const AC = window.AudioContext || window.webkitAudioContext;
  audioCtx = new AC();
  await audioCtx.resume();
  await audioCtx.audioWorklet.addModule('mic-worklet.js');
  micStream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  micSource = audioCtx.createMediaStreamSource(micStream);
  node = new AudioWorkletNode(audioCtx, 'mic-processor');
  micSource.connect(node);
  const mute = audioCtx.createGain(); mute.gain.value = 0;   // keeps Safari processing
  node.connect(mute).connect(audioCtx.destination);
  node.port.onmessage = (e) => onChunk(e.data);
}
function closeMic() {
  try { micSource && micSource.disconnect(); } catch {}
  try { node && node.disconnect(); } catch {}
  if (micStream) micStream.getTracks().forEach(t => t.stop());
  if (audioCtx) audioCtx.close().catch(() => {});
  micStream = micSource = node = audioCtx = null;
  setSession('auto');
}
async function lockScreen() { try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch {} }

async function start() {
  const key = store.get('key', '');
  if (!key) { showSetup(true); return; }
  if (!navigator.mediaDevices || !window.AudioWorkletNode) { setState(T('noMic'), 'err', 'noMic'); return; }
  setState(T('micOpening'), 'wait', 'micOpening');
  try { await openMic(); } catch (e) { setState(T('micFail') + e.message, 'err', 'micFail'); closeMic(); return; }
  running = true; queue = []; batch = []; handle = null; conns = 0; log.length = 0; segs.length = 0; seg = null; curP = null;
  t0 = Date.now();
  await lockScreen();
  clockT = setInterval(tick, 1000);
  $('go').textContent = T('stop'); $('go').classList.add('stop'); outSel.forEach(s => { s.disabled = true; });
  runLoop(key);
}
async function stop(keepState) {
  if (!running) return;
  running = false;
  closeMic();
  const ws = gws;
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } })); } catch {}
    setTimeout(() => { try { ws.close(); } catch {} }, 4000);   // let the last lines arrive
  }
  try { wakeLock && wakeLock.release(); } catch {} wakeLock = null;
  clearInterval(clockT); tick();
  $('go').textContent = T('start'); $('go').classList.remove('stop'); outSel.forEach(s => { s.disabled = false; });
  if (!keepState) setState(T('stopped'), '', 'stopped');
}
$('go').onclick = () => (running ? stop() : start());

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !running) return;
  await lockScreen();
  if (audioCtx && audioCtx.state !== 'running') { try { await audioCtx.resume(); } catch {} }
  const tr = micStream && micStream.getAudioTracks()[0];
  if (!tr || tr.readyState === 'ended') { closeMic(); try { await openMic(); } catch { setState(T('micFail'), 'err', 'micFail'); } }
});

// ---------- boot ----------
applyTheme(); applyFs(); applySrc(); applyUi();
showSetup(!store.get('key', ''));
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
