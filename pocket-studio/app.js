/* Pocket studio: the interface. State lives in `song` (saved, undoable) and `ui` (where you are looking). */
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const TABS = [['drums', 'Beat'], ['bass', 'Bass'], ['chords', 'Chords'], ['lead', 'Melody'], ['mix', 'Mix'], ['song', 'Song']];
const ROLLS = ['bass', 'lead', 'lead2'], PADS = ['drums', ...ROLLS];
const NAMES = { ...Object.fromEntries(TABS), lead2: 'Second melody', air: 'Texture' }, KEY = 'pocket-studio', calm = matchMedia('(prefers-reduced-motion:reduce)');
const ui = { tab: 'drums', sec: 'A', bar: 0, brush: '1', slot: 0, drum: 0, block: 0, mode: 'loop', rec: false, more: false, copying: false, learn: true, follow: true, lock: null, upto: false, select: false, over: { bass: false, chords: false, lead: false, lead2: false, drums: false } };
let mine = { t: 0, list: [] }; // sounds you kept, shared by all your songs
let song, songs = {}, past = [], future = [], lastKey = '', lastAt = 0;

/* ---------- saving: this browser at once, then the account ---------- */
let bin = null, col = null, cloud = {}, pushTimer, busy = false;
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); songs = d.songs || {}; if (d.mine?.list) mine = d.mine; feel = feelOf(d.feel); Object.assign(ui, d.ui, { rec: false, copying: false, mode: 'loop', lock: null, select: false, over: { ...ui.over, ...d.ui?.over } }); if (songs[d.cur]) song = songs[d.cur]; } catch { }
  for (const s of Object.values(songs)) try { whole(s); } catch { }
  if (!song) song = STARTERS[0].make();
}
function store() {
  if (song.t) songs[song.id] = song;
  // writing is slow enough to disturb the music, so wait for a pause in the editing
  clearTimeout(keepTimer); keepTimer = setTimeout(keep, 400); clearTimeout(pushTimer); pushTimer = setTimeout(push, 1500);
}
let keepTimer;
function keep() { if (!keepTimer) return; clearTimeout(keepTimer); keepTimer = 0; try { localStorage.setItem(KEY, JSON.stringify({ songs, cur: song.id, ui, mine, feel })); } catch { } }
async function push() {
  if (!col || busy) return; busy = true;
  try { for (const s of Object.values(songs)) if (s.t && s.t > (cloud[s.id] ?? 0)) { const t = s.t; await col.doc(s.id).set({ name: s.name, t, json: JSON.stringify(s) }); cloud[s.id] = t; } if (mine.t > (cloud['my-sounds'] ?? 0)) { const t = mine.t; await col.doc('my-sounds').set({ t, json: JSON.stringify(mine) }); cloud['my-sounds'] = t; } if (feel.t > (cloud['my-knobs'] ?? 0)) { const t = feel.t; await col.doc('my-knobs').set({ t, json: JSON.stringify(feel) }); cloud['my-knobs'] = t; } await sendSmp(); }
  catch (e) { console.warn('save', e?.code); } busy = false;
}
async function connect() {
  try {
    const [db, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]); const id = await user?.id(); if (!db || !id) return;
    const c = db.collection('data/users/' + id); bin = db.doc('data/users/' + id + '/lists'); fetchAll();
    c.onSnapshot(q => {
      let changed = false;
      for (const d of q.docs) {
        const v = d.data(); cloud[d.id] = Math.max(cloud[d.id] || 0, v.t || 0);
        if (d.id === 'my-knobs') { if (v.t > feel.t && !turn) try { feel = { ...feelOf(JSON.parse(v.json)), t: v.t }; changed = true; feelPaint(); } catch { } continue; } // how the knobs feel, the same on all your devices
        if (d.id === 'my-sounds') { if (v.t > mine.t) try { const m = JSON.parse(v.json); if (Array.isArray(m.list)) { mine = { t: v.t, list: m.list.filter(q => q?.p && SYNTHS.includes(q.tr)), smp: Array.isArray(m.smp) ? m.smp.filter(q => typeof q?.id === 'string').map(q => ({ id: q.id, name: String(q.name), root: +q.root || 60, dur: +q.dur || 0, ...(q.recipe ? { of: 0, recipe: Workshop.clean(q.recipe) } : { of: +q.of || 1 }) })) : [] }; for (const q of mine.smp) if (q.recipe && cooked.get(q.id) !== JSON.stringify(q.recipe)) SAMPLES.delete(q.id); fetchAll(); changed = true; if (SYNTHS.includes(ui.tab) && !turn && !down) render(); } } catch { } continue; }
        const own = songs[d.id]; if (own && own.t >= v.t) continue;
        if (v.del) { if (own && d.id !== song.id) delete songs[d.id]; continue; }
        let s; try { s = JSON.parse(v.json); } catch { continue; } if (!s?.secs || !s.sound) continue;
        whole(s); s.id = d.id; s.t = v.t; s.name = String(s.name); songs[d.id] = s; changed = true;
        if (song.id === d.id) { past.push(JSON.stringify(song)); song = s; applySound(); render(); toast('Song updated'); }
      }
      if (!q.metadata.fromCache && !col) { col = c; push(); }
      if (changed) { try { localStorage.setItem(KEY, JSON.stringify({ songs, cur: song.id, ui, mine, feel })); } catch { } if ($('#dlg').open && $('#dlg .list')) songsDialog(); }
    }, e => { console.warn('db', e?.code); col = null; });
  } catch (e) { console.warn('db', e); }
}
addEventListener('visibilitychange', () => { if (document.hidden) { keep(); push(); } }); addEventListener('pagehide', keep);

/* ---------- editing with undo ---------- */
function edit(fn, key = '') {
  const now = performance.now();
  if (!key || key !== lastKey || (now - lastAt > 900 && !/^(draw|turn)/.test(key))) { past.push(JSON.stringify(song)); if (past.length > 80) past.shift(); }
  future = []; lastKey = key; lastAt = now; fn(song); song.t = Date.now(); store(); applySound();
}
function travel(from, to) { settle(); if (!from.length) return; was = {}; to.push(JSON.stringify(song)); const id = song.id; song = JSON.parse(from.pop()); song.id = id; song.t = Date.now(); lastKey = ''; store(); applySound(); render(); }
function openSong(s) { settle(); was = {}; stop(); song = s; past = []; future = []; Object.assign(ui, { sec: 'A', bar: 0, slot: 0, block: 0, lock: null, select: false }); store(); resetRig(); render(); fetchAll(); }

/* ---------- playing ---------- */
let ctx, rig, playing = false, next = 0, pos = { block: 0, bar: 0, step: 0 }, queue = [], ticker, clock = null, seen = null, down = false;
const LITE = /Android/.test(navigator.userAgent) && Math.min(screen.width, screen.height) < 600; // Android phones, where the full sound stutters
function audio() {
  if (!ctx) { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { } ctx = new AudioContext(LITE ? { latencyHint: 'playback', sampleRate: 32000 } : { latencyHint: 'balanced' }); ctx.onstatechange = () => { if (playing && ctx.state !== 'running') ctx.resume(); }; // the system can take the sound away; ask for it back
  }
  if (ctx.state !== 'running') ctx.resume(); if (rig?.demo) endHear(); if (!rig) rig = makeRig(ctx, song, true, LITE); return rig;
}
function resetRig() {
  if (!rig) return; const old = rig; rig = null; old.out.gain.setTargetAtTime(0, ctx.currentTime, .012);
  setTimeout(() => { old.out.disconnect(); for (const s of Object.values(old.tr)) { s.lfo?.stop(); old.air?.src.stop(); s.in.disconnect(); s.vol.disconnect(); s.pan.disconnect(); } }, 120);
}
const applySound = () => { if (rig) setRig(rig, song); };
try { ticker = new Worker(URL.createObjectURL(new Blob(['let i;onmessage=e=>{clearInterval(i);if(e.data)i=setInterval(()=>postMessage(0),25)}']))); ticker.onmessage = tick; } catch { let i; ticker = { postMessage(on) { clearInterval(i); if (on) i = setInterval(tick, 25); } }; }
/* the bars that go round when it is not the whole section: [first, last] */
const span = () => ui.lock === null || ui.mode === 'song' ? null : [ui.upto ? 0 : ui.lock, ui.lock];
function play(block) {
  endHear(); if (playing) resetRig(); audio(); playing = true; queue = []; next = ctx.currentTime + .08; pos = { block: block ?? (ui.mode === 'song' ? Math.min(ui.block, song.order.length - 1) : 0), bar: span()?.[0] ?? 0, step: 0 };
  document.body.classList.add('playing'); $('#play').setAttribute('aria-label', 'Stop'); ticker.postMessage(1); tick();
}
function stop() {
  if (!playing) return; playing = false; ticker.postMessage(0); queue = []; clock = null; seen = null; resetRig();
  if (ui.rec) { ui.rec = false; $('#rec').setAttribute('aria-pressed', false); } document.body.classList.remove('playing'); $('#play').setAttribute('aria-label', 'Play'); $$('.now').forEach(e => e.classList.remove('now')); if (ROLLS.includes(ui.tab)) paintRoll();
}
const AHEAD = LITE ? .45 : .25; // seconds of music handed over in advance, so that a busy moment on screen can't delay a note
function tick() {
  if (!playing) return; if (!rig) audio(); if (next < ctx.currentTime - .25) next = ctx.currentTime + .05;
  while (playing && next < ctx.currentTime + AHEAD) {
    const inSong = ui.mode === 'song', part = span(); if (pos.block >= song.order.length) pos.block = 0; const b = inSong ? song.order[pos.block] : { s: ui.sec, off: [] };
    playStep(rig, song, b.s, pos.bar, pos.step, next, b.off, part && pos.bar >= part[0] && pos.bar <= part[1] && part[1] - part[0] < 3 ? part : null, inSong ? pos.block : undefined);
    clock = { t: next, at: pos.bar * 16 + pos.step }; queue.push({ t: next, ...pos, s: b.s, inSong });
    next += 15 / song.bpm;
    if (++pos.step > 15) { pos.step = 0; if (part) pos.bar = pos.bar < part[0] || pos.bar >= part[1] ? part[0] : pos.bar + 1; else if (++pos.bar > 3) { pos.bar = 0; if (inSong && ++pos.block >= song.order.length) { pos.block = 0; ui.block = 0; const end = next, run = rig; const w = () => { if (!playing || rig !== run) return; if (ctx.currentTime < end + 1.5) return setTimeout(w, 100); stop(); render(); }; next = end + 1e6; w(); window.heardSong = true; renderLesson(); return; } } }
  }
}

/* ---------- drawing what is playing ---------- */
const scope = $('#scope'), sg = scope.getContext('2d'), wave = new Float32Array(2048), mbuf = new Float32Array(512); let ink = '#000';
const readInk = () => { ink = getComputedStyle(document.body).color; };
new MutationObserver(readInk).observe(document.documentElement, { attributes: true }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', readInk);
function frame() {
  requestAnimationFrame(frame); if (document.hidden) return;
  if (playing) { const t = ctx.currentTime - (ctx.outputLatency || 0); let q; while (queue.length && queue[0].t <= t) q = queue.shift(); if (q) show(q); }
  dance();
  const w = scope.clientWidth, h = scope.clientHeight; if (w && h) {
    const r = Math.min(2, devicePixelRatio || 1); if (scope.width !== Math.round(w * r)) { scope.width = Math.round(w * r); scope.height = Math.round(h * r); }
    sg.setTransform(r, 0, 0, r, 0, 0); sg.clearRect(0, 0, w, h); sg.strokeStyle = ink; sg.lineWidth = 2.5; sg.lineJoin = 'round'; sg.beginPath();
    if (rig?.an && !calm.matches) { rig.an.getFloatTimeDomainData(wave); let z = 0; while (z < 700 && !(wave[z] <= 0 && wave[z + 1] > 0)) z++; const n = 1200; for (let x = 0; x <= w; x += 3) sg.lineTo(x, h / 2 - wave[z + Math.floor(x / w * n)] * h * .75 * Math.min(1, x / 30, (w - x) / 30)); } else { sg.moveTo(0, h / 2); sg.lineTo(w, h / 2); }
    sg.stroke();
  }
  if (ui.tab === 'mix' && rig) for (const m of $$('.mt i')) { const an = rig.tr[m.dataset.t]?.an; if (!an) continue; an.getFloatTimeDomainData(mbuf); let p = 0; for (const v of mbuf) p = Math.max(p, Math.abs(v)); m.v = Math.max(p, (m.v || 0) * .88); m.style.transform = `scaleX(${clamp(m.v * 1.3)})`; }
}
/* Follow: turn the page to the bar and section you hear, but never under a finger that is drawing */
function follow(q) {
  if (down || ui.copying || !song.secs.A[ui.tab]) return;
  if (q.inSong && q.s !== ui.sec) { const h = $('#hint')?.textContent; ui.sec = q.s; ui.bar = q.bar % (cur()[ui.tab].len || 1); render(); if (h) $('#hint').textContent = h; return; }
  const len = cur()[ui.tab].len, b = q.bar % len; if (q.s !== ui.sec || !(len > 1) || b === ui.bar) return;
  ui.bar = b; $$('[data-act=bar]').forEach(e => e.setAttribute('aria-pressed', +e.dataset.v === b)); ui.tab === 'drums' ? paintDrums() : paintRoll();
}
/* Picking a bar or section by hand means you want to stay there */
function stay() { if (playing && ui.follow) { ui.follow = false; toast('Follow is off, so the view stays here'); } }
function show(q) {
  const newBar = !seen || seen.bar !== q.bar || seen.block !== q.block || seen.s !== q.s, moved = !seen || seen.block !== q.block || seen.s !== q.s; seen = q; if (moved && q.inSong) marks();
  const tab = ui.tab; if (ui.follow) follow(q); const here = q.s === ui.sec;
  $$('.now').forEach(e => e.classList.remove('now'));
  // even when the view stays put, its buttons show what is playing
  if (q.inSong) $(`[data-act=sec][data-v=${q.s}]`)?.classList.add('now');
  const len = song.secs[ui.sec][tab]?.len; if (here && len > 1) $(`[data-act=bar][data-v="${q.bar % len}"]`)?.classList.add('now');
  if (tab === 'song') { if (q.inSong) { const b = $$('.blk')[q.block]; b?.classList.add('now'); if (newBar && q.bar === 0) b?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } return; }
  if (!here) { const h = $('.head'); if (h) h.style.left = '-10%'; return; }
  const p = song.secs[ui.sec][tab], onBar = p?.len && q.bar % p.len === ui.bar;
  if (tab === 'drums' && onBar) $$('#dgrid .dr').forEach(r => { const c = r.children[q.step + 1]; c.classList.add('now'); if (!calm.matches && /h[13]/.test(c.className)) c.animate([{ transform: 'scale(1.16)' }, { transform: 'none' }], 160); });
  if (tab === 'drums' && newBar) paintGhosts(context()[0]);
  if (ROLLS.includes(tab)) { if (newBar || q.step === 8) paintTones(...context()); const h = $('.head'); h.style.left = onBar ? q.step * 6.25 + '%' : '-10%'; if (onBar) for (const n of $$('.note')) if (+n.dataset.a <= q.step && +n.dataset.z > q.step) n.classList.add('now'); }
  if (tab === 'chords') $$('.slots button')[chordAt(song.secs[ui.sec], q.bar, q.step).at]?.classList.add('now');
}

/* ---------- small parts ---------- */
const seg = (act, items, cur, label = '') => `<div class="seg" role="group"${label ? ` aria-label="${label}"` : ''}>${label ? `<span class="lab">${label}</span>` : ''}${items.map(([v, n, x = '']) => `<button data-act="${act}" data-v="${v}" class="${x}" aria-pressed="${String(v) === String(cur)}">${n}</button>`).join('')}</div>`;
const get = path => path.split('.').reduce((o, k) => o[k], song), put = (path, v) => { const k = path.split('.'), l = k.pop(); k.reduce((o, x) => o[x], song)[l] = v; };
const pct = v => Math.round(v * 100) + '%', ms = s => s < 1 ? Math.round(s * 1000) + ' ms' : s.toFixed(1) + ' s';
const FMT = { cut: v => { const f = cutHz(v); return f < 1000 ? Math.round(f) + ' Hz' : (f / 1000).toFixed(1) + ' kHz'; }, a: v => ms(atk(v)), d: v => ms(dcy(v)), fd: v => ms(dcy(v)), r: v => ms(rel(v)), rate: v => lfoHz(v).toFixed(1) + ' Hz', pan: v => Math.abs(v - .5) < .02 ? 'Centre' : v < .5 ? 'L ' + Math.round((.5 - v) * 200) : 'R ' + Math.round((v - .5) * 200), low: v => v < .01 ? 'Off' : Math.round(30 * 2 ** (v * 5)) + ' Hz', bpm: v => v + '' };
const norm = (path, v) => path === 'bpm' ? (v - 60) / 120 : v, denorm = (path, v) => path === 'bpm' ? Math.round(60 + v * 120) : Math.round(v * 1000) / 1000;
/* One control, drawn as a slider or as a knob: the same parts, arranged by the style sheet */
const shown = (el, v) => (FMT[el.dataset.h] || pct)(v);
let was = {}; // what each control was set to before you last moved it
function sl(path, label, h) {
  const k = h || path.split('.').pop(), v = get(path), n = norm(path, v), f = FMT[k] || pct, w = path in was && was[path] !== v ? was[path] : null;
  return `<label class="sl" data-path="${path}" data-h="${k}" style="--n:${n};--w:${w === null ? n : norm(path, w)}"><span>${label}</span><output>${f(v)}</output><i><u></u><b></b></i><button class="was" data-act="wasback" data-v="${path}" aria-label="Put ${label} back to ${w === null ? '' : f(w)}"${w === null ? ' hidden' : ''}>was ${w === null ? '' : f(w)}</button><button class="mv" data-act="mvedit" data-v="${path}" hidden></button><input id="s-${path.replace(/\./g, '-')}" type="range" min="0" max="1" step="${path === 'bpm' ? 1 / 120 : .01}" value="${n}" aria-label="${label}" aria-valuetext="${f(v)}"></label>`;
}
function setSl(el, n, key = el.dataset.path) {
  if (turn?.live && turn.el === el) return handle(el, clamp(n)); n = clamp(n); const path = el.dataset.path, k = el.dataset.h, v = denorm(path, n); if (get(path) === v) return hint(k);
  edit(() => put(path, v), key); const f = shown(el, v), i = el.querySelector('input'); el.style.setProperty('--n', norm(path, v)); el.querySelector('output').textContent = f; i.value = n; i.setAttribute('aria-valuetext', f); showWas(el); hint(k);
  if (path.startsWith('sound.') && ui.tab !== 'drums') pics(); if (path === 'bpm' || path === 'swing') bottom(); renderLesson(); tools();
}
function showWas(el) {
  const path = el.dataset.path, b = el.querySelector('.was'), on = path in was && was[path] !== get(path); b.hidden = !on; el.style.setProperty('--w', on ? norm(path, was[path]) : norm(path, get(path)));
  if (on) { const f = shown(el, was[path]); b.textContent = 'was ' + f; b.setAttribute('aria-label', `Put ${el.querySelector('span').textContent} back to ${f}`); }
  fade(el);
}
/* The weight: the control follows your hand like something heavy on a spring. It starts slowly, glides, and settles without overshooting */
let turn = null;
function grab(el) { settle(); const path = touched = el.dataset.path, live = playing && movable(path) && (ui.rec || !!moveNow(path)), v = live ? el.showing ?? get(path) : get(path), n = norm(path, v); marks(); turn = { live, rec: live && ui.rec ? {} : null, el, path, from: v, start: n, raw: n, to: n, n, speed: 0, roll: 0, at: 0, key: 'turn' + Math.random(), held: true, last: 0 }; }
function pull(d) { // d: how far the hand moved, as a share of the whole range
  const g = turn; aim(g, d); if (!g.moved) { g.moved = true; if (!g.live) was[g.path] = g.from; g.el.classList.add('held'); requestAnimationFrame(glide); }
}
function aim(g, d) {
  g.raw = clamp(g.raw + d); const pan = g.path.endsWith('.pan'), stops = pan ? [g.start, .5] : [g.start];
  // sliders have a soft notch where you started. Knobs are too fine for that, so they only have a small one at the centre of Pan
  g.to = knobs() ? pan && Math.abs(g.raw - .5) < .006 ? .5 : g.raw : stops.find(x => Math.abs(g.raw - x) < .015) ?? g.raw;
}
function glide(now) {
  const g = turn; if (!g?.moved) return; const dt = Math.min(.04, g.last ? (now - g.last) / 1000 : .016), w = knobs() ? 70 - 60 * Math.sqrt(feel.weight) : 24; g.last = now;
  if (!g.held && g.roll) { aim(g, g.roll * dt); g.roll *= Math.exp(-dt * (9 - 7.4 * feel.glide)); if (Math.abs(g.roll) < .015 || !g.raw || g.raw === 1) g.roll = 0; } // a flywheel, if you asked for one
  if (calm.matches || knobs() && !feel.weight) { g.n = g.to; g.speed = 0; } else for (let k = 0; k < 4; k++) { g.speed += (w * w * (g.to - g.n) - 2 * w * g.speed) * dt / 4; g.n += g.speed * dt / 4; }
  if (Math.abs(g.to - g.n) < .0015 && Math.abs(g.speed) < .02) { g.n = g.to; g.speed = 0; if (!g.held && !g.roll) return settle(); }
  setSl(g.el, g.n, g.key); requestAnimationFrame(glide);
}
function settle() { // finish the movement now, before anything else happens to the song
  const g = turn; turn = null; fader(null, false); if (!g?.moved) return; g.el.classList.remove('held'); if (g.live) return letGo(g); if (g.to === g.start) { if (get(g.path) !== g.from) setSl(g.el, g.start, g.key); if (get(g.path) !== g.from) put(g.path, g.from); if (lastKey === g.key) { past.pop(); lastKey = ''; tools(); } } else setSl(g.el, g.to, g.key); showWas(g.el);
}
/* ---------- moves: turning a knob while recording ----------
   While your hand is on a control it always wins. With Rec on, what you do is written into the section you hear, or, when the whole song plays, into that one block.
   Without Rec the control goes back to its recorded move when you let go. */
let touched = '', dancing = new Set(), editing = null;
const movable = path => /^(sound|mix)\./.test(path) && typeof get(path) === 'number';
const heard = () => playing && seen ? { s: seen.s, b: seen.inSong ? seen.block : undefined } : ui.mode === 'song' ? { s: song.order[Math.min(ui.block, song.order.length - 1)].s, b: Math.min(ui.block, song.order.length - 1) } : { s: ui.sec };
const moveNow = path => { const h = heard(); return movesOf(song, h.s, h.b)?.[path]; };
const moveHome = h => h.b === undefined ? song.secs[h.s] : song.order[h.b];
const stepNow = () => seen.bar * 16 + seen.step + clamp((ctx.currentTime - (ctx.outputLatency || 0) - seen.t) / (15 / song.bpm));
function paintSl(el, v) { el.showing = v; el.style.setProperty('--n', v); el.style.setProperty('--w', v); el.querySelector('output').textContent = shown(el, v); fade(el); }
function handle(el, n) {
  const g = turn, v = Math.round(n * 1000) / 1000; paintSl(el, v); hint(el.dataset.h); if (!rig || !playing) return;
  (rig.hold ??= {})[g.path] = v; rig.over = { ...rig.over, [g.path]: v }; setRig(rig, song); if (!g.rec || !seen) return;
  const h = heard(), key = h.b ?? h.s, i = Math.min(63, Math.floor(stepNow())), r = g.rec[key] ??= { h, a: [], end: i, from: i }, [lo, hi] = (span() || [0, 3]).map((b, q) => b * 16 + q * 15);
  if (i >= r.end) for (let k = r.end; k <= i; k++) r.a[k] = v; else { for (let k = r.end; k <= hi; k++) r.a[k] = v; for (let k = lo; k <= i; k++) r.a[k] = v; }
  r.end = i; r.hi = hi;
}
function letGo(g) {
  if (rig?.hold) { delete rig.hold[g.path]; if (!Object.keys(rig.hold).length) rig.hold = null; } g.el.showing = undefined; dancing.add(g.el);
  const parts = Object.values(g.rec || {}); if (!parts.length) { if (!g.rec) toast(`${label(g.path)} went back to its recorded move. Press Rec to record a new one`); return; }
  edit(() => { for (const r of parts) {
    const old = movesOf(song, r.h.s, r.h.b)?.[g.path], a = old ? [...old] : Array(64).fill(get(g.path)); r.a.forEach((v, k) => { a[k] = v; });
    if (!old) for (let k = r.end + 1; k <= r.hi && r.a[k] === undefined; k++) a[k] = r.a[r.end]; // a first move stays where you left it
    (moveHome(r.h).auto ??= {})[g.path] = a;
  } }); const h = parts[0].h; toast(`Recorded. ${label(g.path)} now moves ${h.b === undefined ? `every time ${h.s} plays` : parts.length > 1 ? 'in those blocks' : `in block ${h.b + 1}`}`);
  marks(); renderLesson(); tools(); if (ui.tab === 'song') render();
}
/* controls on screen turn along with their move */
function dance() {
  const h = playing && seen ? heard() : null, mv = h && movesOf(song, h.s, h.b); if (editing) { const e = $('#mvhead'); if (e) e.style.left = h && (editing.h.b === undefined ? h.s === editing.h.s : h.b === editing.h.b) ? stepNow() / 64 * 100 + '%' : '-9%'; }
  if (!mv && !dancing.size) return; const k = h && stepNow(); let pic = null;
  for (const el of $$('.sl')) { const p = el.dataset.path, m = mv?.[p]; if (turn?.el === el) continue; if (m) { const v = Math.round(moveAt(m, k) * 1000) / 1000; if (el.showing !== v) paintSl(el, v); dancing.add(el); if (/^sound\.\w+\.(cut|env|res|[adsr])$/.test(p)) (pic ??= {})[p] = v; } else if (dancing.has(el)) { dancing.delete(el); paintSl(el, norm(p, get(p))); el.showing = undefined; showWas(el); pic ??= {}; } }
  if (!mv) dancing.clear(); if (pic && ui.tab !== 'drums') pics(overlay(song, pic));
}
const spark = (m, w = 64, h = 16) => `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="M${m.map((v, i) => (i * w / 63).toFixed(1) + ' ' + (h - 1.5 - v * (h - 3)).toFixed(1)).join('L')}"/></svg>`;
const label = path => { const k = path.split('.'), t = k[1]; return NAMES[t] + ' ' + (t === 'drums' && k[0] === 'sound' ? DRUMS[k[3]].toLowerCase() + ' ' : '') + (LABELS[k[2]] || k[2]).toLowerCase(); };
/* show which controls have a move, and list the moves of this place under them */
function marks() {
  const h = heard(), mv = movesOf(song, h.s, h.b) || {};
  for (const el of $$('.sl')) { const m = mv[el.dataset.path], b = el.querySelector('.mv'); el.classList.toggle('moves', !!m); b.hidden = !m; if (m && b.m !== m) { b.m = m; b.innerHTML = spark(m); b.setAttribute('aria-label', `Change the move of ${label(el.dataset.path)}`); } }
  const box = $('#mvs'); if (!box) return; const t = ui.tab, songTab = t === 'song', mine = songTab ? Object.keys(mv) : Object.keys(mv).filter(p => t === 'mix' ? p.startsWith('mix.') : p.split('.')[1] === t), own = song.order[h.b]?.auto || {};
  const chip = p => `<button data-act="mvedit" data-v="${p}">${spark(mv[p], 44, 16)}<span>${label(p)}${h.b === undefined ? '' : own[p] ? `, block ${h.b + 1}` : `, all of ${h.s}`}</span></button>`, can = touched && movable(touched) && !mv[touched] && $(`.sl[data-path="${touched}"]`);
  box.innerHTML = (mine.length ? `<h3>Moves</h3><div class="mvl">${mine.map(chip).join('')}</div>` : '') + (songTab ? `<button class="ghost" data-act="mvadd">Add a move to block ${h.b + 1}</button>` : can ? `<button class="ghost" data-act="mvedit" data-v="${touched}">Draw a move for ${label(touched)}</button>` : '');
}
const SHAPES = { rise: ['Rise', k => k / 63], fall: ['Fall', k => 1 - k / 63], late: ['Rise at the end', k => Math.max(0, (k - 47) / 16)], hill: ['Hill', k => Math.sin(k / 63 * Math.PI)], wave: ['Wave', k => .5 - .5 * Math.cos(k / 16 * Math.PI * 2)] };
function moveDialog(path, h = heard()) {
  // a block without a move of its own shows its section's, and that is the one you change
  if (h.b !== undefined && !song.order[h.b].auto?.[path] && song.secs[h.s].auto?.[path]) h = { s: h.s }; editing = { path, h };
  dlg.innerHTML = `<div class="top"><h2>${label(path)}</h2><button data-act="close" class="ghost">Done</button></div><p class="about">${h.b === undefined ? `This move happens every time section ${h.s} plays.` : `This move happens only in block ${h.b + 1}.`} Draw across the box, or start from a shape.</p><div id="mvpad"><div></div><div></div><div></div><div></div><span id="mvline"></span><i id="mvhead"></i><output></output></div><div class="mvbars"><span>Bar 1</span><span>Bar 2</span><span>Bar 3</span><span>Bar 4</span></div><div class="pre">${Object.entries(SHAPES).map(([k, [n]]) => `<button data-act="mvshape" data-v="${k}">${n}</button>`).join('')}<button data-act="mvsmooth">Smooth it</button></div><div class="lrow"><button class="ghost" data-act="mvplay">${playing ? 'Stop' : 'Play'}</button><button class="ghost" data-act="mvundo">Undo</button><span class="grow"></span><button class="ghost" data-act="mvdel">Remove this move</button></div>`; openDlg(); paintMove();
}
const moveNowIn = () => moveHome(editing.h).auto?.[editing.path];
function paintMove() { const m = moveNowIn(), a = m || Array(64).fill(get(editing.path)); $('#mvline').innerHTML = spark(a, 640, 200); $('#mvpad').classList.toggle('none', !m); $('[data-act=mvdel]').disabled = !m; $('[data-act=mvundo]').disabled = !past.length; }
function setMove(fn, key = '') { edit(() => { const o = moveHome(editing.h), a = o.auto?.[editing.path] || Array(64).fill(get(editing.path)); (o.auto ??= {})[editing.path] = fn([...a]).map(v => Math.round(clamp(v) * 1000) / 1000); }, key); paintMove(); tools(); }
function drawMove(e) {
  const b = $('#mvpad').getBoundingClientRect(), k = clamp(Math.floor((e.clientX - b.left) / b.width * 64), 0, 63), v = clamp(1 - (e.clientY - b.top) / b.height), g = drag, [k0, v0] = g.at || [k, v]; g.at = [k, v];
  setMove(a => { const n = Math.abs(k - k0) || 1; for (let i = 0; i <= n; i++) a[k0 + Math.sign(k - k0) * i] = k === k0 ? v : v0 + (v - v0) * i / n; return a; }, 'draw' + g.id); const o = $('#mvpad output'), f = editing.path.split('.')[2]; o.textContent = (FMT[f] || pct)(v); o.classList.add('on');
}
/* How a knob feels. You set all of this yourself under Feel, beside the Knobs and Sliders switch. It starts as you tuned it by hand on the iPad.
   move:   up (up and down), turn (around the centre), either (up or sideways, whichever you start with), any (up plus right)
   travel: how far the hand moves for the whole range, in pixels
   fine, far: a slow hand counts for 1/fine of its movement and a fast hand for `far` times it; `shape` is the curve between them
   knee:   the speed, in pixels per millisecond, at which the hand counts as fast      calm: how much sudden changes of speed are evened out, 0 to 1
   weight: how far the knob trails behind the hand, 0 to 1      glide: how long it rolls on after letting go, 0 to 1      pop: show a fader beside the finger */
const FEEL = { move: 'up', travel: 480, fine: 5, far: 1.3, shape: 'even', knee: .9, calm: 0, weight: .5, glide: 0, pop: 1 };
const CURVES = { // from the speed of the hand to how much of the change from slow to fast has happened, both 0 to 1
  even: ['Even', 'It grows steadily with your speed.', u => u],
  late: ['Stays fine', 'It stays fine for longer. Only a really quick move covers ground.', u => u ** 3],
  early: ['Gets going', 'Only a very slow hand is fine. Anything else soon covers ground.', u => u ** .4],
  soft: ['Soft S', 'Fine at the bottom, a smooth climb, and level again at the top.', u => u * u * u * (u * (u * 6 - 15) + 10)],
  gears: ['Two gears', 'Fine below a certain speed and big above it, with little between.', u => 1 / (1 + Math.exp(-(u - .5) * 26))]
};
const MOVES = [['up', 'Up and down'], ['turn', 'Turn around it'], ['either', 'Up or sideways'], ['any', 'Up plus right']];
const FEELS = [ // places to start from
  ['Your iPad tuning', {}], ['Straight', { travel: 200, fine: 1, far: 1, weight: 0 }], ['Short throw', { travel: 130, fine: 2, far: 1, weight: .2 }],
  ['Flywheel', { travel: 300, fine: 3, far: 1.3, weight: .3, glide: .55 }], ['Heavy', { travel: 420, fine: 4, far: 1.5, weight: .95 }], ['Real knob', { move: 'turn', fine: 1, far: 1, weight: .2, pop: 0 }]];
const pow = (a, b) => [u => a * (b / a) ** u, v => Math.log(v / a) / Math.log(b / a)], unit = [u => u, v => v], times = v => v < 10 ? String(Math.round(v * 10) / 10) : String(Math.round(v));
const DIALS = { // name, from the slider to the value and back, the value in words, what it does, lowest, highest
  travel: ['Travel', pow(60, 1600), v => Math.round(v) + ' pixels', 'How far your hand goes from one end to the other', 60, 1600],
  fine: ['Slow hand', pow(1, 40), v => v < 1.05 ? 'no finer' : times(v) + ' times finer', 'How precise it gets when you move slowly', 1, 40],
  far: ['Fast hand', pow(.5, 6), v => Math.abs(v - 1) < .04 ? 'as Travel says' : v < 1 ? times(1 / v) + ' times finer' : times(v) + ' times further', 'How much ground a quick move covers', .5, 6],
  knee: ['Fast starts at', pow(.15, 5), v => v < .5 ? 'a gentle move' : v < 1.4 ? 'a normal move' : v < 2.8 ? 'a quick move' : 'a flick', 'The speed at which your hand counts as fast', .15, 5],
  weight: ['Weight', unit, v => !v ? 'none' : v < .4 ? 'light' : v < .75 ? 'medium' : 'heavy', 'How much it trails behind your hand', 0, 1],
  calm: ['Even out my speed', unit, v => v < .02 ? 'no' : v < .5 ? 'a little' : 'a lot', 'Ignores small jerks of the hand', 0, 1],
  glide: ['Rolls on', unit, v => !v ? 'no' : v < .5 ? 'a little' : 'a lot', 'Keeps turning after you let go while moving', 0, 1]
};
let feel = { t: 0, ...FEEL }, before = null; // before: the feel when you opened the settings
/* anything read from the browser or the account is checked, so that a knob can always be turned */
function feelOf(o) {
  const f = { ...FEEL, t: +o?.t || 0, pop: o?.pop === 0 ? 0 : 1 }; if (MOVES.some(m => m[0] === o?.move)) f.move = o.move; if (Object.hasOwn(CURVES, o?.shape)) f.shape = o.shape;
  for (const [k, d] of Object.entries(DIALS)) if (Number.isFinite(o?.[k])) f[k] = clamp(o[k], d[4], d[5]); return f;
}
const sameFeel = (a, b) => Object.keys(FEEL).every(k => a[k] === b[k]);
/* how far the knob moves for the same movement of the hand, at a given speed */
const knobRate = speed => 1 / feel.fine + (feel.far - 1 / feel.fine) * CURVES[feel.shape][2](clamp(speed / feel.knee));
const centre = (e, q) => ({ far: Math.hypot(e.clientX - q.x, e.clientY - q.y), a: Math.atan2(e.clientY - q.y, e.clientX - q.x) * 180 / Math.PI });
/* one movement of the hand on a knob, as a share of the whole range */
function twist(g, e, dx, dy) {
  const now = e.timeStamp, dt = Math.max(4, now - g.t), fresh = Math.hypot(dx, dy) / dt, keep = feel.calm ? Math.exp(-dt / (150 * feel.calm)) : 0; let d;
  if (feel.move === 'turn') { const c = centre(e, g.q); d = c.far < 12 ? 0 : (((c.a - g.a + 540) % 360) - 180) / 270; g.a = c.a; }
  else if (feel.move === 'either') { g.axis ||= Math.abs(e.clientX - g.x0) > Math.abs(e.clientY - g.y0) ? 'x' : 'y'; d = (g.axis === 'x' ? dx : dy) / feel.travel; }
  else d = (feel.move === 'any' ? dx + dy : dy) / feel.travel;
  g.px = (g.px || 0) * keep + fresh * (1 - keep); if (g.el.closest('#feel')) dot(g.px); d *= knobRate(g.px);
  if (turn) { turn.roll = turn.roll * .6 + d / dt * 1000 * .4; turn.at = now; } return d;
}
/* ---------- the settings: changes count at once, for every knob ---------- */
function feelDialog() {
  before = { ...feel }; const on = $(`main .sl[data-path="${touched}"]`) || $(`main .sl[data-path$=".cut"]`) || $('main .sl'), path = on?.dataset.path || 'bpm';
  dlg.innerHTML = `<div id="feel"><div class="top"><h2>Knob feel</h2><button data-act="close" class="ghost">Done</button></div><div class="try"><div class="sls">${sl(path, path === 'bpm' ? 'Tempo' : label(path), on?.dataset.h)}</div><div><svg id="curve" role="img" aria-label="How far the knob goes at each speed of your hand"></svg><div class="ends"><span>slow hand</span><span>fast hand</span></div><button class="ghost" data-act="feelplay"></button></div></div>
  <div class="set"><p class="about">Try each change on this knob. It counts for every knob, and it is saved as you go.</p><h3>Start from</h3><div class="pre">${FEELS.map(([n], i) => `<button data-act="feelfrom" data-v="${i}">${n}</button>`).join('')}</div><h3>How you move it</h3><div class="pre">${MOVES.map(([v, n]) => `<button data-act="feelmove" data-v="${v}">${n}</button>`).join('')}</div>
  <h3>Speed curve</h3><div class="pre">${Object.entries(CURVES).map(([v, [n]]) => `<button data-act="feelshape" data-v="${v}">${n}</button>`).join('')}</div><p class="about" id="shapesay"></p>
  <div class="dials">${Object.entries(DIALS).map(([k, [n, , , about]]) => `<label><b>${n}</b><output id="fv-${k}"></output><input type="range" data-feel="${k}" min="0" max="1" step=".01" aria-label="${n}"><small>${about}</small></label>`).join('')}</div>
  <div class="lrow"><button class="ghost" data-act="feelpop">Fader beside my finger</button><span class="grow"></span><button class="ghost" data-act="feelback">Undo these changes</button></div></div></div>`;
  openDlg(); feelPaint();
}
function feelPaint() {
  if (!$('#feel')) return; const press = (act, f) => $$(`#feel [data-act=${act}]`).forEach(b => b.setAttribute('aria-pressed', f(b.dataset.v)));
  press('feelfrom', v => sameFeel(feel, { ...FEEL, ...FEELS[v][1] })); press('feelmove', v => v === feel.move); press('feelshape', v => v === feel.shape); press('feelpop', () => !!feel.pop); $('#shapesay').textContent = CURVES[feel.shape][1];
  for (const [k, [, [, back], say]] of Object.entries(DIALS)) { const i = $(`[data-feel=${k}]`), round = k === 'travel' && feel.move === 'turn', t = round ? 'set by the circle' : say(feel[k]); if (document.activeElement !== i) i.value = back(feel[k]); i.disabled = round; i.setAttribute('aria-valuetext', t); $('#fv-' + k).textContent = t; }
  $('[data-act=feelback]').disabled = !before || sameFeel(feel, before); $('[data-act=feelplay]').textContent = playing ? 'Stop' : 'Play'; drawCurve();
}
function setFeel(o) { settle(); feel = { ...feel, ...o, t: Date.now() }; store(); feelPaint(); }
/* speed of the hand from left to right, how far the knob goes for it from bottom to top. The dots are your own movements */
const seenSpeeds = []; let plot = null, dotsDue = 0;
function drawCurve() {
  const v = $('#curve'), W = v.clientWidth, H = v.clientHeight, end = feel.knee * 1.35, top = Math.max(feel.far, 1 / feel.fine, 1) * 1.12; if (!W) return; const X = u => 4 + u / end * (W - 8), Y = r => H - 4 - r / top * (H - 8);
  let d = ''; for (let i = 0; i <= 90; i++) d += (i ? 'L' : 'M') + X(end * i / 90).toFixed(1) + ' ' + Y(knobRate(end * i / 90)).toFixed(1);
  v.innerHTML = `<path class="fill" d="${d}V${H}H4Z"/><path class="one" d="M4 ${Y(1)}H${W - 4}"/><path d="${d}"/><g></g>`; plot = { X, Y, end }; drawDots();
}
function drawDots() { dotsDue = 0; const g = $('#curve g'); if (g && plot) g.innerHTML = seenSpeeds.map((s, i, a) => { const u = Math.min(s, plot.end), last = i === a.length - 1; return `<circle cx="${plot.X(u).toFixed(1)}" cy="${plot.Y(knobRate(u)).toFixed(1)}" r="${last ? 8 : 4.5}" opacity="${(.12 + .88 * ((i + 1) / a.length) ** 3).toFixed(2)}"/>`; }).join(''); }
function dot(speed) { seenSpeeds.push(speed); if (seenSpeeds.length > 36) seenSpeeds.shift(); dotsDue ||= requestAnimationFrame(drawDots); }
addEventListener('resize', () => $('#curve') && drawCurve());
/* a finger hides the knob it is on, so a fader shows the value beside it */
function fader(el, on) {
  let f = $('#fader'); if (!on) return f?.remove(); if (!f) { f = document.createElement('div'); f.id = 'fader'; f.innerHTML = '<i></i><b></b><output></output>'; (el.closest('dialog') || document.body).append(f); }
  const q = el.querySelector('i').getBoundingClientRect(), right = q.right + 92 < innerWidth; f.style.left = (right ? q.right + 18 : Math.max(8, q.left - 82)) + 'px'; f.style.top = clamp(q.top + q.height / 2 - 120, 50, Math.max(50, innerHeight - 250)) + 'px'; fade(el);
}
function fade(el) { const f = $('#fader'); if (!f || turn?.el !== el) return; f.style.setProperty('--n', el.style.getPropertyValue('--n')); f.lastChild.textContent = el.querySelector('output').textContent; }
const knobs = () => ui.knobs ?? matchMedia('(pointer:coarse)').matches; // fingers get knobs unless you choose otherwise
const kindBtn = () => `<div class="seg kind" role="group" aria-label="Kind of control">${[[1, 'Knobs'], ['', 'Sliders']].map(([v, n]) => `<button data-act="kind" data-v="${v}" aria-pressed="${!!v === knobs()}">${n}</button>`).join('')}</div>${knobs() ? '<button class="feelbtn" data-act="feel" aria-haspopup="dialog">Knob feel</button>' : ''}`;
const hint = k => { const h = $('#hint'); if (h && HINTS[k]) h.textContent = HINTS[k]; };
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

/* ---------- screens ---------- */
const cur = () => song.secs[ui.sec];
/* why a track makes no sound, if it doesn't: shown wherever you edit it, not only in the mixer */
function silent(t) { const m = song.mix[t]; if (!m) return ''; if (m.mute) return `${NAMES[t]} is muted`; const o = TRACKS.filter(k => song.mix[k].solo); return o.length && !m.solo ? `Only ${o.map(k => NAMES[k]).join(' and ')} is playing, because of Solo` : ''; }
function headBar(len) {
  const t = ui.tab, bars = len > 1 ? seg('bar', Array.from({ length: len }, (_, i) => [i, i + 1]), ui.bar, 'Bar') : '';
  const q = silent(t);
  return (q ? `<div class="quiet"><span>${q}</span><button data-act="unmute">Turn it on</button></div>` : '') + `<div class="bar${ui.copying ? ' copying' : ''}"><div class="secs">${seg('sec', 'ABCD'.split('').map(s => [s, s, used(song.secs[s]) ? 'has' : '']), ui.sec, 'Section')}</div>${t === 'lead' || t === 'lead2' ? seg('tab', [['lead', 'First'], ['lead2', 'Second', hasTrack(song, 'lead2') ? 'has' : '']], t, 'Melody') : ''}<button class="txt" data-act="copy">${ui.copying ? 'Pick where to copy it' : `Copy ${ui.sec} to`}</button><button class="fol" id="follow" data-act="follow_" aria-pressed="${ui.follow}" title="Turn the page to the bar that is playing" aria-label="Follow playback"><svg viewBox="0 0 20 16" aria-hidden="true"><path d="M2 1v14M6 8h11M12 3l5 5-5 5"/></svg>Follow<span> playback</span></button></div>` +
    (t === 'chords' ? '' : `<div class="bar">${t === 'drums' ? seg('brush', [['1', 'Loud'], ['2', 'Soft'], ['3', 'Double']], ui.brush, 'Hit') : ''}${t === 'bass' ? seg('follow', [['1', 'On'], ['', 'Off']], cur().bass.follow ? '1' : '', 'Follow chords') : ''}${seg('len', [[1, 1], [2, 2], [4, 4]], len, 'Loop bars')}${bars}${lockBtn()}</div>`);
}
/* the bar you are on: the one you hear if it is on screen, otherwise the one you see */
const barHere = () => ui.tab === 'chords' ? ui.slot >> 1 : context()[0];
const lockBtn = () => `<div class="locks"><button class="fol" id="lock" data-act="lock" aria-pressed="${ui.lock !== null && !ui.upto}" title="Play only the bar you are on, round and round">Loop<span> this</span> bar</button><button class="fol" id="upto" data-act="upto" aria-pressed="${ui.lock !== null && ui.upto}" title="Play from bar 1 to the end of the bar you are on, round and round">Loop up to here</button></div>`;
function setLock(upto) { ui.lock = ui.lock !== null && ui.upto === upto ? null : barHere(); ui.upto = upto; if (ui.mode === 'song') { ui.mode = 'loop'; pos.bar = span()?.[0] ?? 0; } render(); }
const selBtn = () => `<button class="fol" id="select" data-act="select" aria-pressed="${ui.select}" title="Drag a box around notes to select them. With a mouse you can also hold Shift and drag"><svg viewBox="0 0 18 16" aria-hidden="true"><path d="M2 5V2h4M12 2h4v3M16 11v3h-4M6 14H2v-3"/></svg>Select</button>`;
/* while something is selected, the row under the grid is about the selection */
function selBar() {
  const n = live().length, what = ui.tab === 'drums' ? 'hit' : 'note', b = (act, name, on) => `<button class="txt" data-act="${act}"${on ? '' : ' disabled'}>${name}</button>`;
  return `<div class="bar under">${selBtn()}${b('cp', 'Copy', n)}${b('cut', 'Cut', n)}${b('paste', 'Paste', clip?.t === ui.tab)}${b('rub', 'Delete', n)}<span id="selmsg" role="status">${n ? `${n} ${what}${n > 1 ? 's' : ''} selected` : clip?.t === ui.tab ? 'Tap where it should start, then Paste' : `Drag a box around the ${what}s you want`}</span></div>`;
}
const footBar = len => ui.tab !== 'chords' && (ui.select || live().length) ? selBar() : `<div class="bar under">${ui.tab === 'chords' ? '' : `${selBtn()}<div class="over" role="group" aria-label="Also show"><span class="lab">Also show</span>${TRACKS.filter(t => t !== 'air' && hasTrack(song, t) && t !== ui.tab && !(ui.tab === 'bass' && t === 'drums')).map(t => `<button data-act="over" data-v="${t}" style="--k:var(--${t})" aria-pressed="${ui.over[t]}">${t === 'drums' ? 'Kick' : t === 'lead2' ? 'Second' : NAMES[t]}</button>`).join('')}</div>`}<button class="txt" data-act="idea">Give me an idea</button>${len > 1 ? '<button class="txt" data-act="copybar">Copy bar to next</button>' : ''}<button class="txt" data-act="clear">Clear</button></div>`;
const airPick = () => { const A = song.sound.air, own = A.kind === 'sample'; return `<div class="pre">${Object.entries(AIRS).map(([k, n]) => `<button data-act="air" data-v="${k}" aria-pressed="${A.kind === k}">${n}</button>`).join('')}${own ? `<button aria-pressed="true" data-act="airown">${esc(song.smp?.[A.smp]?.name || 'My sound')}</button>` : ''}<button class="keep" data-act="airown">Your own</button>${A.kind ? '<button data-act="air" data-v="">None</button>' : ''}</div>`; };
const SCREENS = {
  drums() {
    const d = cur().drums; ui.bar = Math.min(ui.bar, d.len - 1);
    $('#slab').innerHTML = headBar(d.len) + `<div id="dover"></div><div class="grid" id="dgrid">${DRUMS.map((n, r) => `<div class="dr"><button class="nm" data-act="drum" data-v="${r}" aria-pressed="${ui.drum === r}">${song.sound.drums.smp?.[r] ? esc(song.smp?.[song.sound.drums.smp[r]]?.name || n) : n}</button>${Array.from({ length: 16 }, (_, i) => `<button class="cell${i % 8 < 4 ? ' b' : ''}" data-r="${r}" data-i="${i}" tabindex="${r || i ? -1 : 0}" aria-label="${n}, step ${i + 1}"></button>`).join('')}</div>`).join('')}<div id="box"></div></div><div class="pads d">${DRUMS.map((n, r) => `<button data-pad="${r}">${n}</button>`).join('')}</div>` + footBar(d.len);
    paintDrums(); const k = song.sound.drums, r = ui.drum;
    $('#sound').innerHTML = `${kindBtn()}<h3>Drum kit</h3><div class="pre">${Object.entries(KITS).map(([id, x]) => `<button data-act="kit" data-v="${id}" aria-pressed="${k.kit === id}">${x.name}</button>`).join('')}</div><p class="about">${KITS[k.kit].name} is ${KITS[k.kit].about}.</p><h3>${DRUMS[r]}</h3><div class="pre">${k.smp?.[r] ? `<button data-act="kitsnd">Drum kit</button><button aria-pressed="true" data-act="drum" data-v="${r}">${esc(song.smp?.[k.smp[r]]?.name || 'My sound')}</button>` : ''}<button class="keep" data-act="own">Use your own sound</button></div><div class="sls">${sl(`sound.drums.tune.${r}`, 'Tune', 'tune')}${sl(`sound.drums.decay.${r}`, 'Decay', 'decay')}${sl(`sound.drums.level.${r}`, 'Level', 'level')}${sl('mix.drums.room', 'Reverb', 'room')}</div><p id="hint">Tap a drum's name to hear it and shape it here.</p><div id="mvs"></div>`;
  },
  bass: () => rollScreen('bass'), lead: () => rollScreen('lead'), lead2: () => rollScreen('lead2'),
  chords() {
    const c = cur().chords, s = cur();
    $('#slab').innerHTML = headBar(4) + `<div class="slots">${c.slots.map((n, i) => { const h = chordAt(s, i >> 1, i % 2 * 8).n, held = !n && h; return `<button data-act="slot" data-v="${i}" class="${n && n < 9 ? 'on' : held ? 'held' : ''}" aria-pressed="${ui.slot === i}" aria-label="Bar ${(i >> 1) + 1}, ${i % 2 ? 'second' : 'first'} half: ${h ? chordInfo(song, h, c.color).name : 'silent'}"><small>${i % 2 ? '' : 'Bar ' + (i / 2 + 1)}</small>${n && n < 9 ? chordInfo(song, n, c.color).name : held ? '<small>held</small>' : n === 9 ? '–' : ''}</button>`; }).join('')}</div>
    <div class="pal">${[1, 2, 3, 4, 5, 6, 7].map(n => { const x = chordInfo(song, n, c.color); return `<button data-act="chord" data-v="${n}" aria-label="Chord ${n}, ${x.name}"><b>${n}</b>${x.name}</button>`; }).join('')}<button data-act="chord" data-v="0">Hold</button><button data-act="chord" data-v="9">Silence</button></div>
    <div class="bar">${seg('rhythm', [['hold', 'Hold'], ['pulse', 'Pulse'], ['offbeat', 'Offbeat'], ['stab', 'Stabs'], ['arp', 'Arp']], c.rhythm, 'Rhythm')}${seg('color', [[3, 'Plain'], [7, '7ths'], [9, '9ths']], c.color, 'Richness')}${lockBtn()}</div>` + footBar(0);
    synth('chords');
  },
  mix() {
    $('#sound').innerHTML = kindBtn() + '<p id="hint">Drag any control while the song plays. Start with the four volumes, then make room for each part.</p><div id="mvs"></div>';
    $('#slab').innerHTML = `<div class="chs">${TRACKS.filter(t => hasTrack(song, t)).map(t => { const m = song.mix[t]; return `<div class="chn" style="--k:var(--${t})"><div><h3>${NAMES[t]}</h3><div class="seg"><button data-act="mute" data-v="${t}" aria-pressed="${m.mute}">Mute</button><button data-act="solo" data-v="${t}" aria-pressed="${m.solo}">Solo</button></div></div><div class="mt"><i data-t="${t}"></i></div>${t === 'air' ? airPick() : ''}<div class="sls">${sl(`mix.${t}.vol`, 'Volume')}${t === 'air' ? sl('sound.air.cut', 'Cutoff') : ''}${sl(`mix.${t}.pan`, 'Pan')}${sl(`mix.${t}.low`, 'Low cut')}${t === 'drums' ? '' : sl(`mix.${t}.pump`, 'Pump')}${sl(`mix.${t}.echo`, 'Echo')}${sl(`mix.${t}.room`, 'Reverb')}</div></div>`; }).join('')}${hasTrack(song, 'air') ? '' : `<div class="chn quietcard" style="--k:var(--air)"><div><h3>Texture</h3></div><p>A soft sound in the background that gives the song a place to be.</p>${airPick()}</div>`}</div>`;
  },
  song() {
    ui.block = clamp(ui.block, 0, song.order.length - 1); const b = song.order[ui.block], sec = Math.round(songBars(song) * 240 / song.bpm), x = $('.blocks')?.scrollLeft;
    $('#slab').innerHTML = `<div class="tl"><div class="lanes"><span></span>${TRACKS.filter(t => hasTrack(song, t)).map(t => `<span style="color:var(--${t})">${NAMES[t]}</span>`).join('')}</div><div class="blocks">${song.order.map((o, i) => `<div class="blk${i === ui.block ? ' sel' : ''}"><button class="hd" data-act="block" data-v="${i}" aria-label="Block ${i + 1}, section ${o.s}" aria-pressed="${i === ui.block}">${o.start ? '<i class="st"></i>' : ''}${o.s}${o.end ? `<small>${ENDS[o.end].toLowerCase()}</small>` : ''}</button>${TRACKS.filter(t => hasTrack(song, t)).map(t => `<button data-act="lane" data-v="${i}" data-t="${t}" style="--k:var(--${t})" class="${o.off.includes(t) ? '' : 'on'}" aria-pressed="${!o.off.includes(t)}" aria-label="${NAMES[t]} in block ${i + 1}">${(m => m ? spark(m, 58, 40) : '')(Object.entries(movesOf(song, o.s, i) || {}).find(([p]) => p.split('.')[1] === t)?.[1])}</button>`).join('')}</div>`).join('')}</div></div>
    <div class="bar" style="margin-top:12px">${seg('add', 'ABCD'.split('').map(s => [s, s, used(song.secs[s]) ? 'has' : '']), '-', 'Add a block')}<span class="grow"></span><span>${song.order.length} block${song.order.length > 1 ? "s" : ""}, ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</span></div>
    <div class="bar" style="margin:0">${seg('swap', 'ABCD'.split('').map(s => [s, s]), b.s, `Block ${ui.block + 1} plays`)}<button class="txt" data-act="left"${ui.block ? '' : ' disabled'}>Move left</button><button class="txt" data-act="right"${ui.block < song.order.length - 1 ? '' : ' disabled'}>Move right</button><button class="txt" data-act="dup">Duplicate</button><button class="txt" data-act="del"${song.order.length > 1 ? '' : ' disabled'}>Remove</button></div>
    <div class="bar" style="margin:8px 0 0">${seg('starts', [['', 'Nothing'], ...Object.entries(STARTS)], b.start || '', 'It starts with')}${seg('ends', [['', 'Nothing'], ...Object.entries(ENDS)], b.end || '', 'It ends with')}</div>`;
    if (x) $('.blocks').scrollLeft = x;
    $('#sound').innerHTML = '<p id="hint">Each block is four bars of one section. Tap a coloured lane to leave that instrument out of the block. Tap a letter to select it, and playback in Song mode starts there.</p><div id="mvs"></div>';
  }
};
function rollScreen(t) {
  const p = cur()[t]; ui.bar = Math.min(ui.bar, p.len - 1); const follow = t === 'bass' && p.follow, rows = Array.from({ length: 15 }, (_, i) => 14 - i);
  $('#slab').innerHTML = headBar(p.len) + `<div class="roll ${t}"><span class="cx">Chord</span><div class="cx halves" id="cxc"><b></b><b></b></div>${t === 'bass' || ui.over.drums ? `<span class="cx">Kick</span><div class="cx kk" id="cxk">${'<i></i>'.repeat(16)}</div>` : ''}<div class="keys">${rows.map(d => `<span class="${d % 7 ? '' : 'r'}">${follow ? `${d + 1}<em></em>` : noteName(song, d)}</span>`).join('')}</div><div class="cells" id="roll">${rows.map((d, r) => Array.from({ length: 16 }, (_, i) => `<button class="cell${i % 8 < 4 ? ' b' : ''}" data-d="${d}" data-i="${i}" tabindex="${r || i ? -1 : 0}" aria-label="${follow ? 'Chord note ' + (d + 1) : noteName(song, d)}, step ${i + 1}"></button>`).join('')).join('')}<div class="head"></div><div id="ghosts"></div><div id="notes"></div><div id="box"></div></div></div><div class="pads">${Array.from({ length: 8 }, (_, d) => `<button data-pad="${d}">${noteName(song, d)}</button>`).join('')}</div>` + footBar(p.len);
  paintRoll(); synth(t);
}
function paintDrums() { paintGhosts(context()[0]); const d = cur().drums; $$('#dgrid .cell').forEach(c => { const h = d.rows[+c.dataset.r][ui.bar * 16 + +c.dataset.i]; for (const k of '123') c.classList.toggle('h' + k, h === k); c.setAttribute('aria-pressed', h !== '.'); }); paintSel(); }
/* Which chord the grid should explain: the one for the bar on screen. It only moves with the music when the view does,
   or when a short bassline is being carried from chord to chord */
function context() {
  if (ui.lock !== null && !ui.upto && ui.lock % (cur()[ui.tab].len || 4) === ui.bar) return [ui.lock, playing && seen ? seen.step : 0];
  const p = cur()[ui.tab], here = playing && seen && seen.s === ui.sec && seen.bar % p.len === ui.bar;
  return here && (ui.follow || (ui.tab === 'bass' && p.follow)) ? [seen.bar, seen.step] : [ui.bar, 0];
}
function paintTones(bar, step = 0) {
  const s = cur(), t = ui.tab, cache = {}, name = n => n ? chordInfo(song, n, s.chords.color).name : 'none', two = [0, 8].map(i => chordAt(s, bar, i).n);
  paintGhosts(bar); $$('#cxc b').forEach((b, i) => { b.textContent = i && two[0] === two[1] ? '' : name(two[i]); }); $('#cxc').classList.toggle('one', two[0] === two[1]);
  const now = two[step > 7 ? 1 : 0], move = now > 4 ? now - 8 : now - 1; $$('.keys em').forEach((e, i) => { e.textContent = now ? noteName(song, 14 - i + move) : ''; });
  const dr = s.drums, kick = i => dr.rows[0][bar % dr.len * 16 + i] !== '.'; $$('#cxk i').forEach((e, i) => e.classList.toggle('on', kick(i)));
  if ($('#cxk')) $$('#roll .cell').forEach(c => c.classList.toggle('k', kick(+c.dataset.i)));
  $$('#roll .cell').forEach(c => { const i = +c.dataset.i, d = +c.dataset.d, n = chordAt(s, bar, i).n, tones = n ? cache[n] ??= chordInfo(song, n).degs : []; c.classList.toggle('tone', t === 'bass' && s.bass.follow ? [0, 2, 4].includes(d % 7) : tones.includes(d % 7)); });
}
/* What another track plays in one bar, as [step, length, note of the scale 0 to 6] */
function others(t, bar) {
  const s = cur(), sc = scaleOf(song), deg = m => sc.indexOf((((m - song.key) % 12) + 12) % 12), out = [];
  if (t === 'chords') for (let i = 0; i < 16; i++) { const ev = chordEvents(song, s, bar, i, i === 0 ? [bar, bar] : null); for (const e of ev) out.push([i, Math.min(16 - i, Math.max(1, Math.round(e.len))), deg(e.m)]); }
  else { const p = s[t], a = bar % p.len * 16; for (const [k, l, d] of p.notes) { const x = Math.max(k, a) - a, z = Math.min(k + l, a + 16) - a; if (z > x) out.push([x, z - x, deg(melodicMidi(song, t, d, s, bar, x))]); } }
  return out;
}
/* Thin lines in the other instruments' colours. They keep their letter and their timing, and move to an octave that fits this grid */
function paintGhosts(bar) {
  const g = $('#ghosts'), d = $('#dover'); if (g) g.innerHTML = SYNTHS.filter(t => t !== ui.tab && ui.over[t]).map(t => others(t, bar).map(([x, l, n]) => {
    const c = chordAt(cur(), bar, x).n, move = ui.tab === 'bass' && cur().bass.follow && c ? (c > 4 ? c - 8 : c - 1) : 0, row = ((n - move) % 7 + 7) % 7 + (ui.tab === 'bass' ? 7 : 0);
    return `<i data-t="${t}" data-row="${row}" data-x="${x}" style="--k:var(--${t});left:${x * 6.25}%;width:calc(${l * 6.25}% - 2px);top:calc(${(14 - row) / 15 * 100}% + var(--rh,27px) * ${t === 'chords' ? .14 : .6})"></i>`; }).join('')).join('');
  if (d) d.innerHTML = SYNTHS.filter(t => ui.over[t]).map(t => { const seenAt = new Set(); return `<div class="dr ov"><span>${NAMES[t]}</span><div class="lane">${others(t, bar).filter(([x]) => !seenAt.has(x) && seenAt.add(x)).map(([x, l]) => `<i style="--k:var(--${t});left:${x * 6.25}%;width:calc(${l * 6.25}% - 3px)"></i>`).join('')}</div></div>`; }).join('');
}
function paintRoll() {
  const p = cur()[ui.tab]; if (!$('#roll')) return; paintTones(...context()); const a = ui.bar * 16;
  $('#notes').innerHTML = p.notes.filter(n => n[0] < a + 16 && n[0] + n[1] > a).map(([s, l, d]) => { const x = Math.max(s, a) - a, z = Math.min(s + l, a + 16) - a; return `<div class="note" data-n="${s},${l},${d}" data-a="${x}" data-z="${z}" style="left:${x * 6.25}%;width:calc(${(z - x) * 6.25}% - 1px);top:${(14 - d) / 15 * 100}%"></div>`; }).join(''); paintSel();
}
function synth(t) {
  const p = song.sound[t], P = `sound.${t}.`, w = [...(p.smp ? [['sample', 'Recording']] : []), ['sine', 'Sine'], ['triangle', 'Triangle'], ['sawtooth', 'Saw'], ['square', 'Square'], ['bell', 'FM bell']], x = PRESETS[t].find(q => q.name === p.preset), S = (k, n) => sl(P + k, n), sp = sl(`mix.${t}.echo`, 'Echo') + sl(`mix.${t}.room`, 'Reverb');
  $('#sound').innerHTML = `${kindBtn()}<h3>Sound</h3><div class="pre">${PRESETS[t].map((q, i) => `<button data-act="preset" data-v="${i}" aria-pressed="${q.name === p.preset}">${q.name}</button>`).join('')}${mine.list.filter(q => q.tr === t).map(q => `<button data-act="mine" data-v="${esc(q.id)}" aria-pressed="${q.name === p.preset}">${esc(q.name)}</button>`).join('')}${p.smp && !mine.list.some(q => q.tr === t && q.name === p.preset) ? `<button aria-pressed="true" data-act="own">${esc(p.preset)}</button>` : ''}</div><p class="about">${x ? x.about + '.' : mine.list.some(q => q.name === p.preset) ? 'A sound you made and kept.' : p.smp ? 'Your own recording. Every control below works on it.' : ''}</p>
  <div class="pics"><div>Loudness over time<svg viewBox="0 0 200 70" preserveAspectRatio="none" id="penv" aria-hidden="true"></svg></div><div>Filter, low to high<svg viewBox="0 0 200 70" preserveAspectRatio="none" id="pfil" aria-hidden="true"></svg></div></div>
  <div class="sls">${ui.more ? `<h4>Oscillator</h4><div class="pre waves" style="grid-column:1/-1">${w.map(([v, n]) => `<button data-act="wave" data-v="${v}" aria-pressed="${p.wave === v}">${n}</button>`).join('')}</div>${S('detune', 'Detune')}${S('sub', 'Sub')}${S('drive', 'Drive')}${S('glide', 'Glide')}<h4>Filter</h4>${S('cut', 'Cutoff')}${S('res', 'Resonance')}${S('env', 'Envelope amount')}${S('fd', 'Envelope decay')}${S('lfo', 'LFO')}${S('rate', 'LFO speed')}<h4>Loudness envelope</h4>${S('a', 'Attack')}${S('d', 'Decay')}${S('s', 'Sustain')}${S('r', 'Release')}<h4>Space</h4>${S('chorus', 'Chorus')}${sp}` : S('cut', 'Cutoff') + S('res', 'Resonance') + S('env', 'Envelope amount') + S('drive', 'Drive') + S('a', 'Attack') + S('r', 'Release') + sp}</div>
  <p id="hint">${t === 'bass' ? 'In the grid, the lighter rows are notes of the chord that is playing, and the orange marks show your kick.' : ROLLS.includes(t) ? 'In the grid, the lighter squares are notes of the chord shown above them.' : 'Move a control and it is explained here.'}</p><div class="lrow"><button class="ghost" data-act="more" aria-expanded="${ui.more}">${ui.more ? 'Show fewer controls' : 'Show every control'}</button><button class="ghost" data-act="own">Use your own sound</button><button class="ghost" data-act="keepsnd">Keep this sound</button></div><div id="mvs"></div>`; pics();
}
function pics(from = song) {
  const p = from.sound[ui.tab]; if (!p || !$('#penv')) return;
  const T = atk(p.a) + dcy(p.d) + .5 + rel(p.r), X = v => v / T * 200, x1 = X(atk(p.a)), x2 = x1 + X(dcy(p.d)), x3 = x2 + X(.5), sy = 66 - p.s * 60;
  $('#penv').innerHTML = `<path d="M0 66L${x1} 6Q${x1 + (x2 - x1) * .25} ${sy} ${x2} ${sy}H${x3}Q${x3 + (200 - x3) * .25} 66 200 66z"/>`;
  const cv = fc => { let s = ''; for (let x = 0; x <= 200; x += 4) { const r = 30 * 2 ** (x / 200 * 9.2) / fc, Q = 10 ** (p.res), h = 1 / Math.sqrt((1 - r * r) ** 2 + (r / Q) ** 2) / Math.sqrt((1 - r * r) ** 2 + (r / 1) ** 2), y = clamp(30 - 20 * Math.log10(h) * 1.15, 3, 70); s += (x ? 'L' : 'M') + x + ' ' + y.toFixed(1); } return s; };
  $('#pfil').innerHTML = `<path d="${cv(cutHz(p.cut))}L200 72L0 72z"/>${p.env > .03 ? `<path class="g" d="${cv(Math.min(17000, cutHz(p.cut) * 2 ** (p.env * 5)))}"/>` : ''}`;
}

/* ---------- lessons ---------- */
let grp = null; // which group of lessons is on show, when it isn't the one you are in
const nextChap = (c, dir) => { const g = LESSONS[c].g || 0; for (c += dir; LESSONS[c]; c += dir) if ((LESSONS[c].g || 0) === g) return c; return -1; };
const beside = matchMedia('(min-width:700px)');
const showChap = () => { const l = $('.chap'), b = $('.chap [aria-current]'); if (l && b && !beside.matches) l.scrollLeft = b.offsetLeft - l.offsetLeft - 60; };
function renderLesson() {
  const el = $('#lesson'); if (!ui.learn) { el.innerHTML = ''; el.dataset.k = ''; return; }
  if (!song.lesson) {
    if (el.dataset.k === 'intro' + song.id) return; el.dataset.k = 'intro' + song.id;
    el.innerHTML = `<h2>Play this one first, then build your own</h2><p>Press the big button at the bottom, then change anything you like while it plays. When you are curious how it works, seven short lessons take you from an empty grid to a finished song. Each step gives you one move to make, then a few ways to mess with it. The moves are only suggestions, so follow your ear.</p><div class="lrow"><button class="solid" data-act="start">Start lesson 1</button><button class="ghost" data-act="learn">Hide</button></div>`; return;
  }
  const [c, i] = song.lesson, L = LESSONS[c], s = L.steps[i]; let ok = false; try { ok = !!s.ok(song, L.extra ? cur() : song.secs.A); } catch { }
  // once a step is done it stays done, so that experimenting can't take the tick away
  if (ui.done?.id !== song.id) ui.done = { id: song.id, v: 2, steps: (ui.done?.steps || []).filter(x => LESSONS[+x.split('.')[0]]?.extra) }; if (ui.done.v !== 2) { ui.done.v = 2; ui.done.steps = ui.done.steps.filter(x => x[0] !== '2'); } // the bass lesson got new steps
  const id = c + '.' + i, here = [song.id, c, i, ''].join(), fresh = ok && !ui.done.steps.includes(id) && !!el.dataset.k?.startsWith(here);
  if (ok && !ui.done.steps.includes(id)) { ui.done.steps.push(id); store(); } ok = ui.done.steps.includes(id);
  const g = grp ?? (L.g || 0), part = L.extra && !s.open && (L.at === 'sound' || L.need) && song.secs[ui.sec][ui.tab], empty = !!part && (part.rows ? !/[123]/.test(part.rows.join('')) : part.slots ? !filled(song.secs[ui.sec]) : !part.notes.length), k = here + ok + g + empty + ui.tab; if (el.dataset.k === k) return; el.dataset.k = k;
  const last = i === L.steps.length - 1 && nextChap(c, 1) < 0, x = $('.chap')?.scrollLeft;
  el.innerHTML = `<div class="chap"><div class="seg grp" role="group" aria-label="Kind of lesson">${GROUPS.map((n, v) => `<button data-act="grp" data-v="${v}" aria-pressed="${v === g}">${n}</button>`).join('')}</div>${LESSONS.map((l, n) => (l.g || 0) !== g ? '' : `<button data-act="chap" data-v="${n}"${n === c ? ' aria-current="step"' : ''}>${l.name}</button>`).join('')}</div><h2>${s.t}</h2>${ok ? '' : `<p>${s.b}</p>`}${ok ? `<div class="exp"><h3>Now play with it</h3><ul>${s.more.map(x => `<li>${x}</li>`).join('')}</ul><p>You can't break anything. The undo arrow brings it back.</p></div><p class="why">${s.b}</p>` : ''}${empty ? `<div class="need"><span>There is no ${NAMES[ui.tab].toLowerCase()} in section ${ui.sec} yet, so there is nothing to hear.</span><button class="ghost" data-act="idea">Give me an idea</button></div>` : ''}${s.open && !(song.from === s.open[1]) ? `<div class="lrow"><button class="solid" data-act="apart" data-v="${s.open[1]}">${s.open[0]}</button></div>` : ''}${s.hear ? `<div class="hear"><span>Listen</span>${s.hear.map(([n], k) => `<button data-act="hear" data-v="${k}">${n}</button>`).join('')}</div>` : ''}<div class="lrow"><span class="tick${ok ? ' done' : ''}">${ok ? 'Done' : `Step ${i + 1} of ${L.steps.length}`}</span><span class="grow"></span>${i || nextChap(c, -1) >= 0 ? '<button class="ghost" data-act="backstep">Back</button>' : ''}<button class="${ok ? 'solid' : 'ghost'}${fresh ? ' go' : ''}" data-act="nextstep">${last ? 'Finish' : 'Next'}</button></div>`;
  if (x) $('.chap').scrollLeft = x; if (fresh) showChap();
}
/* Lesson examples: played next to your song, never into it. The notes show as outlines in the grid */
let hearT;
function endHear() { clearTimeout(hearT); $$('#demo').forEach(e => e.remove()); $$('.cell.demo').forEach(e => e.classList.remove('demo')); $$('[data-act=hear]').forEach(e => e.classList.remove('on')); if (rig?.demo) resetRig(); }
/* x.n are the notes for x.tr (bass if it isn't said). x.ch are chord numbers, two to a bar, or 0 for none. x.d are drum rows, x.k only a kick, x.b a bassline that follows the chords.
   x.snd picks sounds, x.set puts controls in place, x.auto moves them, as in a song */
function hear(x, btn) {
  stop(); endHear(); const tr = x.tr || 'bass', d = structuredClone(song), s = emptySec(), n = x.n || [], end = Math.max(16, ...n.map(n => n[0] + n[1]), (x.ch?.length || 0) * 8, ...(x.d || []).map(r => r.length)), bars = x.bars || Math.min(4, Math.ceil(end / 16)), full = r => (r || E16).padEnd(16, '.');
  d.sound.air = { kind: x.air || '', cut: .8 }; d.bpm = x.bpm || 100; d.swing = x.swing || 0; if (x.scale) d.scale = x.scale; d.order = x.order || []; for (const t of SYNTHS) if (x.snd?.[t] !== undefined || t === 'bass' || x.tr) d.sound[t] = preset(t, x.snd?.[t] ?? { bass: 0, chords: 1, lead: 0, lead2: 3 }[t]);
  for (const t of TRACKS) Object.assign(d.mix[t], { mute: false, solo: false, vol: t === 'chords' ? .5 : .7, low: 0, pump: 0, echo: 0, room: x.tr === 'lead' && t === 'lead' ? .25 : 0, pan: .5 }); if (x.kit) d.sound.drums = kit(x.kit);
  for (const p in x.set) { const k = p.split('.'), l = k.pop(); k.reduce((o, q) => o[q], d)[l] = x.set[p]; }
  const rows = x.d || [x.k], len = Math.max(...rows.map(r => (r || '').length), 16) / 16; s.drums = { len, rows: Array.from({ length: 6 }, (_, i) => (r => r.length < len * 16 ? r.repeat(len) : r)(full(rows[i]))) };
  if (x.ch !== 0) { (x.ch || [1]).forEach((c, i) => { s.chords.slots[i] = c; }); s.chords.rhythm = x.rh || 'hold'; s.chords.color = x.color || 3; } if (x.b) s.bass = { len: Math.max(...x.b.map(n => n[0])) > 15 ? 2 : 1, follow: true, notes: x.b }; else s.bass.follow = false;
  if (n.length) Object.assign(s[tr], { len: 4, notes: n }); if (x.n2) { s.lead2.notes = x.n2; d.sound.lead2 = preset('lead', 3); Object.assign(d.mix.lead2, { vol: .6, room: .4 }); } s.auto = x.auto; d.secs = { A: s };
  if (!ctx) audio(); if (rig) resetRig(); if (ctx.state !== 'running') ctx.resume(); rig = makeRig(ctx, d, true, LITE); rig.demo = true;
  const st = 15 / d.bpm, t = ctx.currentTime + .12; for (let k = 0; k < bars * 16; k++) x.order ? playStep(rig, d, 'A', (k >> 4) % 4, k % 16, t + k * st, x.order[k >> 6].off || [], null, k >> 6) : playStep(rig, d, 'A', k >> 4, k % 16, t + k * st, [], [0, bars - 1]);
  btn?.classList.add('on'); const g = $('#roll'); if (g && tr === ui.tab) g.insertAdjacentHTML('beforeend', `<div id="demo">${n.filter(n => n[0] < 16).map(([s, l, r]) => `<i style="left:${s * 6.25}%;width:${Math.min(l, 16 - s) * 6.25}%;top:${(14 - r) / 15 * 100}%"></i>`).join('')}</div>`);
  if (x.d && ui.tab === 'drums') $$('#dgrid .cell').forEach(c => c.classList.toggle('demo', '123'.includes((x.d[+c.dataset.r] || '').slice(-16)[+c.dataset.i] || '.'))); // of two bars, the last one: that is where the fill is
  hearT = setTimeout(endHear, (bars * 16 * st + 1.4) * 1000);
}
function goStep(c, i) {
  grp = null; song.lesson = [c, i]; const st = LESSONS[c].steps[i], t = st.tab || LESSONS[c].tab; endHear(); Object.assign(ui, { tab: t, select: false, lock: null, sec: LESSONS[c].extra ? ui.sec : 'A', bar: 0, slot: 0, learn: true, copying: false }); if (!playing) ui.mode = t === 'song' ? 'song' : 'loop';
  window.heardSong = false; if (song.t) { song.t = Date.now(); } store(); render(); $('main').scrollTop = 0; $('#lesson').scrollTop = 0; showChap();
  // lessons about the synth start at the synth, when the lesson sits beside it and the sliders are below the grid
  if (beside.matches && LESSONS[c].at === 'sound') { const a = $('#sound').getBoundingClientRect().top, m = $('main').getBoundingClientRect(); if (a > m.top + m.height * .4) $('main').scrollTop = a - m.top - 8; }
  // in a low window, bring the bottom rows of the grid into view: row 1 is down there
  else if (beside.matches && $('.roll')) { const cut = $('.roll').getBoundingClientRect().bottom - $('main').getBoundingClientRect().bottom + 8; if (cut > 0) $('main').scrollTop = cut; }
}

/* ---------- frame around the screens ---------- */
function tools() { $('#undo').disabled = !past.length; $('#redo').disabled = !future.length; }
function bottom() {
  $('#name').textContent = song.name; $('#learn').setAttribute('aria-pressed', ui.learn); $('#rec').setAttribute('aria-pressed', ui.rec);
  $('#tabs').innerHTML = TABS.map(([t, n]) => `<button data-act="tab" data-v="${t}" style="--k:var(--${t},var(--cream))"${ui.tab === t || (t === 'lead' && ui.tab === 'lead2') ? ' aria-current="page"' : ''}${silent(t) ? ` class="off" aria-label="${n}, silent"` : ''}>${n}</button>`).join('');
  $('#mode').innerHTML = [['loop', ui.lock === null ? 'Loop ' + ui.sec : ui.upto && ui.lock ? 'Bars 1–' + (ui.lock + 1) : 'Bar ' + (ui.lock + 1)], ['song', 'Song']].map(([v, n]) => `<button data-act="mode" data-v="${v}" aria-pressed="${ui.mode === v}">${n}</button>`).join('');
  $('#tempo').innerHTML = `<b>${song.bpm}</b>${TONICS[song.key]} ${SCALES[song.scale].name.toLowerCase()}`; $('#tempo').setAttribute('aria-label', `Tempo ${song.bpm}, key ${TONICS[song.key]} ${song.scale}. Change`);
}
function render() {
  const a = document.activeElement, key = a?.dataset?.act ? `[data-act="${a.dataset.act}"][data-v="${a.dataset.v ?? ''}"]${a.dataset.t ? `[data-t="${a.dataset.t}"]` : ''}` : a?.id ? '#' + a.id : '';
  document.body.dataset.tab = ui.tab; document.body.classList.toggle('knobs', knobs()); $('.desk').classList.toggle('two', !['mix', 'song'].includes(ui.tab)); SCREENS[ui.tab](); marks(); renderLesson(); bottom(); tools(); readInk();
  if (key && !document.contains(a)) try { $(key)?.focus({ preventScroll: true }); } catch { }
}

/* ---------- dialogs ---------- */
const dlg = $('#dlg'), openDlg = () => { if (!dlg.open) dlg.showModal(); };
function tempoDialog() {
  dlg.innerHTML = `<div class="top"><h2>Tempo and key</h2><button data-act="close" class="ghost">Done</button></div><div class="sls">${sl('bpm', 'Tempo (bpm)', 'bpm')}${sl('swing', 'Swing', 'swing')}</div><h3>Key</h3><div class="pre k">${TONICS.map((n, i) => `<button data-act="key" data-v="${i}" aria-pressed="${song.key === i}">${n}</button>`).join('')}</div><h3>Scale</h3><div class="pre">${Object.entries(SCALES).map(([k, s]) => `<button data-act="scale" data-v="${k}" aria-pressed="${song.scale === k}">${s.name}, ${s.mood}</button>`).join('')}</div><p class="about">Every note and chord in the studio follows this choice, so nothing you draw is out of key.</p>`; openDlg();
}
let mp3 = null, stems = null, making = false, askDel = '';
function songsDialog() {
  const list = Object.values(songs).filter(s => s.id !== song.id).sort((a, b) => b.t - a.t), typing = document.activeElement?.id === 'title';
  if (typing) return;
  dlg.innerHTML = `<div class="top"><h2>Songs</h2><button data-act="close" class="ghost">Done</button></div><label class="lab" for="title">Name of this song</label><input class="name" id="title" maxlength="60" value="${esc(song.name)}"><div class="lrow"><button class="solid" id="mp3" data-act="mp3"${making ? ' disabled' : ''}>${mp3?.id === song.id && mp3.t === song.t ? 'Save MP3' : making ? 'Making the MP3' : 'Make an MP3'}</button><button class="ghost" data-act="stems"${making ? ' disabled' : ''}>${stems?.id === song.id && stems.t === song.t ? 'Save the parts' : 'Each part as a file'}</button><button class="ghost" data-act="dupsong">Save a copy</button><button class="ghost" data-act="new">New empty song</button></div><p class="about" id="mp3msg"></p>
  ${list.length ? `<h3>Your songs</h3><div class="list">${list.map(s => `<div><button class="open" data-act="open" data-v="${esc(s.id)}"><b>${esc(s.name)}</b><small>${new Date(s.t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${s.bpm} bpm</small></button><button data-act="remove" data-v="${esc(s.id)}">${askDel === s.id ? 'Really delete?' : 'Delete'}</button></div>`).join('')}</div>` : ''}
  <h3>Songs to take apart</h3><div class="list">${STARTERS.map((s, i) => `<div><button class="open" data-act="starter" data-v="${i}"><b>${s.name}</b><small>${s.about}</small></button></div>`).join('')}</div>`; openDlg();
}
const say = m => { const e = $('#mp3msg'); if (e) e.textContent = m; };
const fileName = s => s.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'song';
async function saveFile(blob, ext, button) {
  const filename = fileName(song.name) + ext;
  if (!window.claude?.use) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); return; }
  const d = await window.claude.use('downloads'); if (!d) return say('Saving files does not work in this view. Try opening the studio in a browser.');
  try { await d.save({ filename, data: blob }); say('Saved.'); } catch (e) { say(e?.code === 'declined' ? `Not saved. Press ${button} to try again.` : e?.code === 'host_unavailable' ? 'This app cannot save files. Open the studio in a browser or on a computer and save it there.' : `That did not save. Press ${button} to try again.`); }
}
/* Every part as a WAV of the same length, all in one zip. Drop them into any music program at bar 1 and they line up */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
function wavOf(b) {
  const l = b.getChannelData(0), r = b.getChannelData(1), n = l.length, u = new Uint8Array(44 + n * 4), v = new DataView(u.buffer), w = (o, s) => [...s].forEach((c, i) => { u[o + i] = c.charCodeAt(0); }), pcm = new Int16Array(u.buffer, 44);
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { pcm[i * 2] = clamp(l[i], -1, 1) * 32767; pcm[i * 2 + 1] = clamp(r[i], -1, 1) * 32767; } return u;
}
function zipOf(files) { // stored as they are: sound does not shrink much
  const bits = [], dir = [], enc = new TextEncoder(); let at = 0;
  for (const { name, crc, size, blob } of files) { const nm = enc.encode(name), head = sig => { const h = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)), c = sig !== 0x04034b50, o = c ? 2 : 0; h.setUint32(0, sig, true); if (c) h.setUint16(4, 20, true); h.setUint16(4 + o, 20, true); h.setUint16(6 + o, 0x800, true); h.setUint16(12 + o, 0x5c21, true); h.setUint32(14 + o, crc, true); h.setUint32(18 + o, size, true); h.setUint32(22 + o, size, true); h.setUint16(26 + o, nm.length, true); if (c) h.setUint32(42, at, true); return h.buffer; }; bits.push(head(0x04034b50), nm, blob); dir.push(head(0x02014b50), nm); at += 30 + nm.length + size; }
  const len = dir.reduce((n, x) => n + x.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, len, true); e.setUint32(16, at, true); return new Blob([...bits, ...dir, e.buffer], { type: 'application/zip' });
}
async function makeStems() {
  if (stems?.id === song.id && stems.t === song.t) return saveFile(stems.blob, ' parts.zip', 'Save the parts');
  making = true; const snap = structuredClone(song); songsDialog(); stop();
  try {
    await fetchAll(snap); for (const t of TRACKS) snap.mix[t].solo = false; const parts = [...TRACKS.filter(t => hasTrack(snap, t) && !snap.mix[t].mute), ...(snap.order.some(b => b.start || (b.end && b.end !== 'stop')) ? ['fx'] : [])], files = [];
    for (const [i, t] of parts.entries()) { const nm = NAMES[t] || 'Transitions', u = wavOf(await renderSong(snap, 44100, t, p => say(`${nm}, part ${i + 1} of ${parts.length}, ${Math.round(p * 100)}%`))); let c = -1; for (let k = 0; k < u.length; k++) c = CRC[(c ^ u[k]) & 255] ^ (c >>> 8); files.push({ name: `${i + 1} ${nm}.wav`, crc: (c ^ -1) >>> 0, size: u.length, blob: new Blob([u]) }); }
    files.push(...[`${snap.name}\n${snap.bpm} bpm, ${TONICS[snap.key]} ${snap.scale}\nAll files start at bar 1 and have the same length.\n`].map(s => { const u = new TextEncoder().encode(s); let c = -1; for (const x of u) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return { name: 'Read me.txt', crc: (c ^ -1) >>> 0, size: u.length, blob: new Blob([u]) }; }));
    stems = { id: snap.id, t: snap.t, blob: zipOf(files) }; making = false; if (dlg.open && $('#mp3')) { document.activeElement?.blur(); songsDialog(); say(`Ready. ${parts.length} parts, ${Math.round(stems.blob.size / 1e6)} MB, for any other music program.`); }
  } catch (e) { console.error(e); making = false; if (dlg.open && $('#mp3')) { songsDialog(); say('That did not work. If the song is long, try it on a computer.'); } }
}
async function makeMp3() {
  if (mp3?.id === song.id && mp3.t === song.t) return saveFile(mp3.blob, '.mp3', 'Save MP3');
  making = true; const snap = structuredClone(song); songsDialog(); stop();
  try {
    await fetchAll(snap);
    if (!window.lamejs) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const b = await renderSong(snap, 44100, null, p => say(`Playing it through, ${Math.round(p * 100)}%`)), l = b.getChannelData(0), r = b.getChannelData(1), enc = new lamejs.Mp3Encoder(2, 44100, 192), out = [], N = 1152 * 40;
    const i16 = (f, a) => { const o = new Int16Array(Math.min(N, f.length - a)); for (let i = 0; i < o.length; i++) o[i] = clamp(f[a + i], -1, 1) * 32767; return o; };
    for (let a = 0; a < l.length; a += N) { out.push(enc.encodeBuffer(i16(l, a), i16(r, a))); say(`Writing the file, ${Math.round(a / l.length * 100)}%`); await new Promise(q => setTimeout(q)); }
    out.push(enc.flush()); mp3 = { id: snap.id, t: snap.t, blob: new Blob(out, { type: 'audio/mpeg' }) }; making = false; window.madeSong = song.id; renderLesson(); if (dlg.open && $('#mp3')) { document.activeElement?.blur(); songsDialog(); say('Ready.'); }
  } catch (e) { console.error(e); making = false; if (dlg.open && $('#mp3')) { songsDialog(); say('That did not work. Check your connection and try again.'); } }
}

/* ---------- your own sounds: record, load, trim ----------
   The recordings are kept in this browser and in your account, in pieces, because one piece can't be very big. `mine.smp` is the list of them. */
let shelf = null, up = new Set(); const vault = new Map(), PIECE = 160000, cooked = new Map(); // cooked: the recipe that a workshop sound was last made from
const idb = () => shelf ??= new Promise((ok, no) => { const r = indexedDB.open('pocket-studio', 1); r.onupgradeneeded = () => r.result.createObjectStore('smp', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }).catch(() => null);
const inShelf = async (mode, fn) => { const d = await idb(); if (!d) return; return new Promise(ok => { const q = fn(d.transaction('smp', mode).objectStore('smp')); q.onsuccess = () => ok(q.result); q.onerror = () => ok(); }).catch(() => { }); };
const pcmOut = f => Int16Array.from(f, v => clamp(v, -1, 1) * 32767), b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
function shelve(id, pcm, root) { const f = Float32Array.from(pcm, v => v / 32767), buf = new AudioBuffer({ length: Math.max(1, f.length), sampleRate: SMP_RATE, numberOfChannels: 1 }); buf.copyToChannel(f, 0); SAMPLES.set(id, { buf, root }); }
const pieces = () => bin?.collection('samples');
async function fetchSmp(m) { // from this browser first, then from the account
  if (SAMPLES.has(m.id)) return true; if (m.recipe) { shelve(m.id, pcmOut(Workshop.render(m.recipe, SMP_RATE)), m.root); cooked.set(m.id, JSON.stringify(m.recipe)); return true; } let r = vault.get(m.id) || await inShelf('readonly', s => s.get(m.id));
  if (!r && bin) try { const all = await Promise.all(Array.from({ length: m.of }, (_, k) => pieces().doc(m.id + '-' + k).get())); if (all.some(s => !s.exists)) return false; const s = all.map(s => atob(s.data().b)).join(''), u = Uint8Array.from(s, c => c.charCodeAt(0)); r = { id: m.id, pcm: new Int16Array(u.buffer), sent: true }; inShelf('readwrite', s => s.put(r)); } catch { return false; }
  if (!r) return false; vault.set(m.id, r); shelve(m.id, r.pcm, m.root); return true;
}
const smpIds = s => [...Object.values(s.sound.drums.smp || {}), ...SYNTHS.filter(t => s.sound[t]?.wave === 'sample').map(t => s.sound[t].smp), ...(s.sound.air?.kind === 'sample' ? [s.sound.air.smp] : [])];
const smpOf = id => mine.smp?.find(m => m.id === id);
async function fetchAll(s = song) { const ids = smpIds(s).filter(id => !SAMPLES.has(id)); if (!ids.length) return; for (const id of ids) { const m = smpOf(id) || s.smp?.[id]; if (m) await fetchSmp({ ...m, id }); } }
async function sendSmp() { if (!bin) return; for (const m of mine.smp || []) { if (m.recipe || up.has(m.id)) continue; const r = vault.get(m.id) || await inShelf('readonly', s => s.get(m.id)); if (!r || r.sent) { up.add(m.id); continue; } const u = new Uint8Array(r.pcm.buffer, r.pcm.byteOffset, r.pcm.byteLength); for (let k = 0; k < m.of; k++) await pieces().doc(m.id + '-' + k).set({ b: b64(u.subarray(k * PIECE, (k + 1) * PIECE)) }); r.sent = true; up.add(m.id); inShelf('readwrite', s => s.put(r)); } }

let samp = null; // what the sampler is working on: { for: a drum row or a track, raw, from, to, live }
const mono = async b => { const len = Math.ceil(Math.min(30, b.duration) * SMP_RATE), c = new OfflineAudioContext(1, Math.max(1, len), SMP_RATE), n = new AudioBufferSourceNode(c, { buffer: b }); n.connect(c.destination); n.start(); return (await c.startRendering()).getChannelData(0); };
function sampler(target, say = '') {
  if (target !== undefined) samp = { for: target }; const g = samp, drum = typeof g.for === 'number', name = drum ? DRUMS[g.for].toLowerCase() : NAMES[g.for].toLowerCase(), list = mine.smp || [];
  dlg.innerHTML = `<div class="top"><h2>Your own sound for the ${name}</h2><button data-act="close" class="ghost">Cancel</button></div>` + (g.raw ? `<p class="about">Drag the two edges to keep only the good part.</p><div id="smpv"><canvas></canvas><b class="l"></b><b class="r"></b></div><div class="lrow"><button class="ghost" data-act="smphear">Listen</button><button class="ghost" data-act="smpback">Play it backwards</button><button class="ghost" data-act="smpagain">Start over</button></div><label class="lab" for="smpname">Name</label><input class="name" id="smpname" maxlength="24" value="${esc(g.name)}"><div class="lrow"><button class="solid" data-act="smpuse">Use it</button></div>`
    : `<p class="about">${drum ? 'Hit a table, close a door, snap your fingers. Anything short works.' : g.for === 'air' ? 'Record a few seconds of a place: a street, a kitchen, a train. It plays quietly under the song, round and round.' : 'Sing one note, blow over a bottle, tap a glass. It finds the pitch, and then plays every note of your melody with it.'}</p><button id="smprec" data-act="smprec"><canvas></canvas><span>Record</span></button><div class="lrow"><label class="ghost btn">Choose a sound file<input type="file" id="smpfile" accept="audio/*,video/mp4,.m4a,.mp3,.wav,.aac,.ogg,.flac"></label><button class="ghost" data-act="shop">Make one in the workshop</button></div>${pasteField}${list.length ? `<h3>Sounds you have</h3><div class="list">${[...list].reverse().map(m => `<div><button class="open" data-act="smppick" data-v="${esc(m.id)}"><b>${esc(m.name)}</b><small>${m.dur.toFixed(1)} s</small></button>${m.recipe ? `<button data-act="shop" data-v="${esc(m.id)}">Change</button>` : ''}<button data-act="smpdel" data-v="${esc(m.id)}">${askDel === m.id ? 'Really delete?' : 'Delete'}</button></div>`).join('')}</div>` : ''}`) + `<p class="about" id="smpmsg" role="status">${esc(say)}</p>`;
  openDlg(); if (g.raw) drawSmp();
}
const smpSay = m => { const e = $('#smpmsg'); if (e) e.textContent = m; };
function drawSmp() {
  const c = $('#smpv canvas'), g = samp; if (!c) return; const w = c.clientWidth, h = c.clientHeight, r = Math.min(2, devicePixelRatio || 1), x = c.getContext('2d'), n = g.raw.length; c.width = w * r; c.height = h * r; x.scale(r, r);
  for (let i = 0; i < w; i += 3) { let p = 0; const a = Math.floor(i / w * n), z = Math.floor((i + 3) / w * n), st = Math.max(1, (z - a) >> 6); for (let k = a; k < z; k += st) p = Math.max(p, Math.abs(g.raw[k])); const inside = a >= g.from && z <= g.to + n / w * 3; x.fillStyle = inside ? '#ffc21a' : '#6a5c47'; const q = Math.max(2, p / g.peak * h * .9); x.fillRect(i, (h - q) / 2, 2, q); }
  $('#smpv .l').style.left = g.from / n * 100 + '%'; $('#smpv .r').style.left = g.to / n * 100 + '%';
}
function trimAt(e) { const b = $('#smpv').getBoundingClientRect(), g = samp, n = g.raw.length, k = clamp((e.clientX - b.left) / b.width) * n, min = SMP_RATE * .03, max = SMP_RATE * SMP_MAX; if (drag.l) { g.from = clamp(k, 0, g.to - min); if (g.to - g.from > max) g.to = g.from + max; } else { g.to = clamp(k, g.from + min, n); if (g.to - g.from > max) g.from = g.to - max; } drawSmp(); }
async function gotSound(blob, name) {
  try {
    if (!ctx) audio(); const raw = await mono(await ctx.decodeAudioData(await blob.arrayBuffer())); let peak = 0; for (const v of raw) peak = Math.max(peak, Math.abs(v)); if (!samp) return; if (peak < .004) return sampler(undefined, 'I heard nothing. Try again a little closer.');
    // cut the silence off both ends, but keep the very first bit of the attack
    let a = 0, z = raw.length - 1; while (a < z && Math.abs(raw[a]) < peak * .06) a++; while (z > a && Math.abs(raw[z]) < peak * .02) z--;
    Object.assign(samp, { raw, peak, name, from: Math.max(0, a - 100), to: Math.min(raw.length, z + 800) }); samp.to = Math.min(samp.to, samp.from + SMP_RATE * SMP_MAX); sampler(); ACT.smphear();
  } catch (e) { console.warn(e); sampler(undefined, 'That file could not be read as sound. MP3, WAV and M4A usually work.'); }
}
async function recSound() {
  const g = samp; if (g.live) return g.live.stop(); stop(); endHear(); ui.sampling = g.for; store(); keep();
  let mic; try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) { console.warn('mic', e?.name); delete ui.sampling; store(); soundBack(); return smpSay(e?.name === 'NotFoundError' ? 'There is no microphone here. You can choose a sound file instead.' : 'The microphone is not available in this app. Record the sound with the recorder on your device, such as Voice Memos, and choose the file here. Or open the studio in a browser.'); }
  delete ui.sampling; store(); if (samp !== g || !dlg.open) { mic.getTracks().forEach(t => t.stop()); return soundBack(); }
  if (!ctx) audio(); if (ctx.state !== 'running') ctx.resume(); const an = new AnalyserNode(ctx, { fftSize: 1024 }), src = ctx.createMediaStreamSource(mic), rec = new MediaRecorder(mic), bits = [], buf = new Float32Array(1024), btn = $('#smprec'), cv = btn.querySelector('canvas'), x = cv.getContext('2d'), peaks = []; src.connect(an);
  rec.ondataavailable = e => bits.push(e.data); rec.onstop = () => { mic.getTracks().forEach(t => t.stop()); src.disconnect(); g.live = null; soundBack(); if (samp === g && dlg.open) gotSound(new Blob(bits, { type: rec.mimeType }), `Sound ${(mine.smp?.length || 0) + 1}`); };
  g.live = { stop() { if (rec.state !== 'inactive') rec.stop(); } }; rec.start(); btn.classList.add('on'); btn.querySelector('span').textContent = 'Listening. Tap to stop'; setTimeout(() => g.live?.stop(), SMP_MAX * 1000);
  cv.width = cv.clientWidth; cv.height = cv.clientHeight; const draw = () => { if (!g.live) return; requestAnimationFrame(draw); an.getFloatTimeDomainData(buf); let p = 0; for (const v of buf) p = Math.max(p, Math.abs(v)); peaks.push(p); x.clearRect(0, 0, cv.width, cv.height); x.fillStyle = '#17130f'; peaks.slice(-(cv.width / 4)).forEach((p, i) => { const h = Math.max(2, Math.min(1, p * 1.6) * cv.height); x.fillRect(i * 4, (cv.height - h) / 2, 3, h); }); }; draw();
}
const soundBack = () => { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { } };
function useSmp(id, t = samp.for, stay = false) { // stay: keep the window open
  const m = smpOf(id); if (!m) return; if (!stay) samp = null; was = {};
  edit(s => { (s.smp ??= {})[id] = { name: m.name, root: m.root, of: m.of, ...(m.recipe && { recipe: m.recipe }) }; if (typeof t === 'number') (s.sound.drums.smp ??= {})[t] = id; else if (t === 'air') { s.sound.air = { kind: 'sample', smp: id, cut: 1 }; return; } s.sound[t] = { ...P0, wave: 'sample', smp: id, cut: 1, res: 0, d: .6, s: 1, r: .3, gain: { bass: .9, chords: 1.4, lead: 1.4, lead2: 1.4 }[t], preset: m.name }; });
  if (!stay) dlg.close(); render(); fetchSmp(m).then(ok => { if (stay) return; if (!ok) return toast('That recording is not on this device yet'); if (playing) return; if (typeof t === 'number') { audio(); playDrum(rig, song, t, ctx.currentTime + .01, .82); } else t === 'air' ? hearAir() : tryOut(t); });
}

/* ---------- the sound workshop: a page of its own, open inside the studio ----------
   A sound arrives as { type: 'workshop-sound', v: 1, id, name, recipe }. It comes from another page, so everything in it is checked.
   Only the recipe is kept. sound.js, a copy of the workshop's own file, turns it into the same samples on every device */
const WORKSHOP = 'https://claude.ai/artifact/7QGcfXb3GSqRwz9mkQUjkn'; let shop = null; // { for, call, view }
const forWhat = t => 'the ' + (typeof t === 'number' ? DRUMS[t] : NAMES[t]).toLowerCase();
async function workshop(t, m) {
  samp = null; const me = shop = { for: t, n: 0, call: got => ({ server: 'Artifacts', tool: 'render_artifact', input: { slug: WORKSHOP, input: { from: 'pocket-studio', target: forWhat(t), kind: typeof t === 'number' ? 'drum' : 'note', ...(m?.recipe && { id: m.id.slice(2), recipe: m.recipe }), ...(got && { got, n: ++me.n }) } } }) };
  dlg.innerHTML = `<div id="shop"><div class="top"><h2>Make a sound for ${forWhat(t)}</h2><span class="grow"></span><button class="ghost" data-act="shopplay">${playing ? 'Stop the song' : 'Play the song'}</button><button data-act="close" class="ghost">Done</button></div><div id="bench" title="Sound workshop"><p>Opening the workshop</p></div></div>`; openDlg();
  try { const embed = await window.claude?.use?.('embed'); if (shop !== me) return; $('#bench').innerHTML = `<p>The workshop can't open inside this window. <a href="${WORKSHOP}" target="_blank" rel="noopener">Open the sound workshop</a>, make a sound there and press Copy for the studio. Then come back and paste it here.</p>${pasteField}`; if (!embed?.render) return; const view = await embed.render($('#bench'), me.call()); if (shop !== me) return view?.remove?.(); me.view = view; view?.onMessage?.(d => { if (shop === me) arrived(d, t); }); } catch (e) { console.warn('workshop', e); }
}
const pasteField = '<label class="lab" for="shoppaste">Paste a sound from the workshop</label><input class="name" id="shoppaste" autocomplete="off" spellcheck="false" placeholder="Paste here">';
function arrived(d, t) {
  if (d?.type !== 'workshop-sound' || !d.recipe || typeof d.recipe !== 'object') return false; const recipe = Workshop.clean(d.recipe); if (!recipe.layers.length) return false;
  const wid = String(d.id ?? '').replace(/[^\w-]/g, '').slice(0, 40) || uid(), id = 'w-' + wid, name = String(d.name || recipe.name).trim().slice(0, 24) || 'My sound', old = smpOf(id), dur = Workshop.render(recipe, SMP_RATE).length / SMP_RATE;
  const on = typeof t === 'number' ? song.sound.drums.smp?.[t] === id : song.sound[t]?.smp === id && (t === 'air' ? song.sound.air.kind : song.sound[t].wave) === 'sample';
  const m = { id, name, root: recipe.note, dur, of: 0, recipe }; mine = { ...mine, t: Date.now(), smp: old ? mine.smp.map(q => q.id === id ? m : q) : [...(mine.smp || []), m] }; SAMPLES.delete(id);
  if (on) { edit(s => { (s.smp ??= {})[id] = { name, root: m.root, of: 0, recipe }; }); fetchSmp(m); render(); } else useSmp(id, t, !!shop); // changing a sound that is already here leaves its knobs alone
  if (shop?.view) shop.view.update(shop.call(wid)); toast(`${name} is on ${forWhat(t)} now`); return true;
}
function pasted(text) {
  const t = shop?.for ?? samp?.for; let d; try { d = JSON.parse(text); } catch { } if (t === undefined) return;
  if (arrived(d, t)) { dlg.close(); return; } toast('That is not a sound from the workshop'); $('#shoppaste').value = '';
}

/* ---------- pads and recording ---------- */
function pad(n, btn) {
  audio(); const t = ctx.currentTime + .004, tr = ui.tab; if (!PADS.includes(tr)) return;
  btn ??= $(`[data-pad="${n}"]`); btn?.classList.add('hit'); setTimeout(() => btn?.classList.remove('hit'), 140);
  let at = null; if (playing && clock) { const [a, z] = span() || [0, 3], n = (z - a + 1) * 16; at = clock.at + Math.round((ctx.currentTime - (ctx.outputLatency || 0) - clock.t) / (15 / song.bpm)) - a * 16; at = a * 16 + (at % n + n) % n; }
  if (tr === 'drums') playDrum(rig, song, n, t, .82); else playNote(rig, song, tr, melodicMidi(song, tr, n, { ...cur(), bass: { follow: false } }, 0, 0), t, Math.max(.28, atk(song.sound[tr].a)), 1);
  if (!ui.rec || at === null) return; if (ui.mode === 'song' && seen?.s !== ui.sec) return toast('Turn Follow on to record notes while the song plays');
  const p = cur()[tr], i = at % (p.len * 16);
  edit(() => { if (tr === 'drums') p.rows[n] = p.rows[n].slice(0, i) + '1' + p.rows[n].slice(i + 1); else { let d = n; if (tr === 'bass' && p.follow) { const c = chordAt(cur(), at >> 4, at % 16).n; if (c) { d = n - (c > 4 ? c - 8 : c - 1); while (d < 0) d += 7; } } place(p, i, 2, d, true); } }, 'rec');
  tr === 'drums' ? paintDrums() : paintRoll(); renderLesson(); tools();
}
function place(p, s, l, d, mono) { l = Math.min(l, p.len * 16 - s); p.notes = p.notes.filter(n => !((mono || n[2] === d) && n[0] >= s && n[0] < s + l)); for (const n of p.notes) if ((mono || n[2] === d) && n[0] < s && n[0] + n[1] > s) n[1] = s - n[0]; p.notes.push([s, l, d]); p.notes.sort((a, b) => a[0] - b[0]); }
const preview = (tr, d, step) => { if (!playing) { audio(); playNote(rig, song, tr, melodicMidi(song, tr, d, cur(), ui.bar, step), ctx.currentTime + .01, .3, 1); } };

/* ---------- selecting, copying and pasting ----------
   Notes are [start, length, row] and drum hits are [start, row, loudness], with starts counted from the top of the section.
   `sel` is what is selected, `mark` is the step picked for pasting, `clip` is what was copied. All belong to the bar they were made on. */
let sel = null, mark = null, clip = null;
const place3 = () => [song.id, ui.tab, ui.sec, ui.bar].join();
function live() { // the selected notes that still exist
  if (!sel || sel.here !== place3()) return []; const p = cur()[ui.tab];
  if (ui.tab === 'drums') return sel.items.filter(([k, r]) => (p.rows[r][k] ?? '.') !== '.').map(([k, r]) => [k, r, p.rows[r][k]]);
  const have = new Set(p.notes.map(String)); return sel.items.filter(n => have.has(String(n)));
}
function pickBox(x, y) { // everything the box between two squares touches
  const a = ui.bar * 16, i0 = a + Math.min(x.i, y.i), i1 = a + Math.max(x.i, y.i) + 1, dr = ui.tab === 'drums', k = dr ? 'r' : 'd', lo = Math.min(x[k], y[k]), hi = Math.max(x[k], y[k]), p = cur()[ui.tab], items = [];
  if (dr) { for (let r = lo; r <= hi; r++) for (let i = i0; i < i1; i++) if (p.rows[r][i] !== '.') items.push([i, r, p.rows[r][i]]); }
  else items.push(...p.notes.filter(n => n[2] >= lo && n[2] <= hi && n[0] < i1 && n[0] + n[1] > i0).map(n => [...n]));
  sel = { here: place3(), at: Math.min(i0, ...items.map(n => n[0])), end: dr ? i1 : Math.max(i1, ...items.map(n => Math.min(n[0] + n[1], a + 16))), lo, hi, items }; mark = items.length ? null : { here: place3(), at: i0, tap: true };
}
function paintSel() {
  const box = $('#box'); if (!box) return; const on = new Set(live().map(n => ui.tab === 'drums' ? n[1] + ',' + n[0] : String(n))), a = ui.bar * 16;
  if (ui.tab === 'drums') $$('#dgrid .cell').forEach(c => c.classList.toggle('sel', on.has(c.dataset.r + ',' + (a + +c.dataset.i)))); else $$('.note').forEach(n => n.classList.toggle('sel', on.has(n.dataset.n)));
  const boxing = drag?.k === 'box', show = on.size || boxing ? sel : mark?.here === place3() && mark.at >= a && mark.at < a + 16 ? { at: mark.at, end: mark.at + 1, lo: 0, hi: ui.tab === 'drums' ? 5 : 14 } : null;
  box.hidden = !show; if (!show) return; box.className = show === sel ? '' : 'mark';
  const at = (row, i) => $(`.cell[data-${ui.tab === 'drums' ? 'r' : 'd'}="${row}"][data-i="${clamp(i - a, 0, 15)}"]`), rows = [at(show.lo, show.at), at(show.hi, show.end - 1)].sort((x, y) => x.offsetTop - y.offsetTop), l = at(show.lo, show.at).offsetLeft, e = at(show.lo, show.end - 1);
  Object.assign(box.style, { left: l + 'px', width: e.offsetLeft + e.offsetWidth - l + 'px', top: rows[0].offsetTop + 'px', height: rows[1].offsetTop + rows[1].offsetHeight - rows[0].offsetTop + 'px' });
}
function refoot() { const f = $('.bar.under'); if (f) f.outerHTML = footBar(cur()[ui.tab].len); }
function unselect() { sel = mark = null; paintSel(); refoot(); }
function rubOut(items) { const p = cur()[ui.tab], gone = new Set(items.map(String)); if (ui.tab === 'drums') for (const [k, r] of items) p.rows[r] = p.rows[r].slice(0, k) + '.' + p.rows[r].slice(k + 1); else p.notes = p.notes.filter(n => !gone.has(String(n))); }
function copySel() { const items = live(); if (!items.length) return false; clip = { t: ui.tab, here: sel.here, at: sel.at, w: sel.end - sel.at, lo: sel.lo, hi: sel.hi, items: items.map(([k, ...x]) => [k - sel.at, ...x]) }; return items.length; }
/* Paste puts the first note on the step you picked. If you picked none it goes right after the copied part, or to the same place when you have moved to another bar */
function paste() {
  if (!clip) return; const t = ui.tab, p = cur()[t]; if (clip.t !== t) return toast(`That was copied from ${NAMES[clip.t]}, so it pastes there`);
  const here = place3(), end = p.len * 16, first = Math.min(...clip.items.map(n => n[0])), at = mark?.here === here ? mark.at - (mark.tap ? first : 0) : clip.here === here ? clip.at + clip.w : ui.bar * 16 + clip.at % 16;
  if (at + first >= end) return toast('No room after this bar. Tap where it should go'); const items = clip.items.map(([k, ...x]) => [k + at, ...x]), fit = items.filter(n => n[0] < end);
  edit(() => { for (const n of fit) if (t === 'drums') p.rows[n[1]] = p.rows[n[1]].slice(0, n[0]) + n[2] + p.rows[n[1]].slice(n[0] + 1); else { n[1] = Math.min(n[1], end - n[0]); place(p, ...n, t === 'bass'); } });
  const bar = (at + first) >> 4; if (bar !== ui.bar) { stay(); ui.bar = bar; }
  sel = { here: place3(), at, end: at + clip.w, lo: clip.lo, hi: clip.hi, items: fit }; mark = { here: place3(), at: at + clip.w }; render(); if (fit.length < items.length) toast('The end did not fit in this section');
}

/* ---------- drawing on the grids ---------- */
let drag = null; const fingers = new Set();
for (const n of ['pointerdown', 'pointerup', 'pointercancel']) addEventListener(n, e => fingers[n === 'pointerdown' ? 'add' : 'delete'](e.pointerId), true);
for (const [n, v] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]]) addEventListener(n, () => { down = v; }, true);
function drumAt(e) { for (const r of $$('#dgrid .dr')) { const c = r.children, a = c[1].getBoundingClientRect(); if (e.clientY >= a.top - 2 && e.clientY <= a.bottom + 2) { for (let i = 0; i < 16; i++) if (e.clientX < c[i + 1].getBoundingClientRect().right + 2) return e.clientX < a.left - 4 ? null : { r: +c[1].dataset.r, i }; return { r: +c[1].dataset.r, i: 15 }; } } }
function setDrum(r, i, v) { const d = cur().drums, k = ui.bar * 16 + i; if (d.rows[r][k] === v) return; edit(() => { d.rows[r] = d.rows[r].slice(0, k) + v + d.rows[r].slice(k + 1); }, 'draw' + drag?.id); paintDrums(); renderLesson(); tools(); }
const tapDrum = (r, i) => { const h = cur().drums.rows[r][ui.bar * 16 + i], v = h === ui.brush ? '.' : ui.brush; return v; };
const rollAt = e => { const b = $('#roll').getBoundingClientRect(); return { i: clamp(Math.floor((e.clientX - b.left) / b.width * 16), 0, 15), d: 14 - clamp(Math.floor((e.clientY - b.top) / b.height * 15), 0, 14) }; };
document.addEventListener('pointerdown', e => {
  if (drag?.k === 'sl' && drag.pid !== e.pointerId) return e.preventDefault(); // a second finger only makes the first one finer
  const pb = e.target.closest('[data-pad]'); if (pb) { e.preventDefault(); pad(+pb.dataset.pad, pb); return; }
  settle(); const s = e.target.closest('.sl'); if (s && e.target.closest('.was,.mv')) return; if (e.target.closest('#smpv') && e.button === 0 && samp?.raw) { e.preventDefault(); const b = $('#smpv').getBoundingClientRect(), k = (e.clientX - b.left) / b.width * samp.raw.length; drag = { k: 'smp', l: Math.abs(k - samp.from) < Math.abs(k - samp.to) }; $('#smpv').setPointerCapture(e.pointerId); trimAt(e); return; } if (e.target.closest('#mvpad') && e.button === 0) { e.preventDefault(); drag = { k: 'mv', id: Math.random() }; $('#mvpad').setPointerCapture(e.pointerId); drawMove(e); return; }
  if (s && e.button === 0) { if (knobs() && e.pointerType !== 'mouse' && !e.target.closest('i')) return hint(s.dataset.h); // beside the knob a finger scrolls the page
    grab(s); drag = { k: 'sl', pid: e.pointerId, el: s, x: e.clientX, y: e.clientY, t: e.timeStamp, x0: e.clientX, y0: e.clientY, w: s.clientWidth }; try { s.setPointerCapture(e.pointerId); } catch { } hint(s.dataset.h); if (knobs()) { const r = s.querySelector('i').getBoundingClientRect(); drag.q = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; drag.a = centre(e, drag.q).a; if (feel.pop) fader(s, true); } return; }
  if (e.button === 2) { const g = e.target.closest('#roll,#dgrid'); if (!g || e.target.closest('.nm')) return; drag = { k: 'er', id: Math.random(), grid: g.id }; g.setPointerCapture(e.pointerId); drag.row = erase(e); return; }
  if (e.button) return;
  const grid = e.target.closest('#dgrid,#roll'); if (grid && !e.target.closest('.nm')) {
    if (ui.select || e.shiftKey) { const c = grid.id === 'roll' ? rollAt(e) : drumAt(e); if (!c) return; e.preventDefault(); stay(); drag = { k: 'box', from: c }; grid.setPointerCapture(e.pointerId); pickBox(c, c); paintSel(); return; }
    if (sel || mark) unselect();
  }
  if (e.target.closest('#dgrid') && !e.target.closest('.nm')) { const c = drumAt(e); if (!c) return; drag = { k: 'dr', id: Math.random(), ...c, v: tapDrum(c.r, c.i), x: e.clientX, y: e.clientY, on: e.pointerType === 'mouse', back: null }; e.target.closest('#dgrid').setPointerCapture(e.pointerId); if (drag.on) hitDrum(drag); }
  else if (e.target.closest('#roll')) { const c = rollAt(e), a = ui.bar * 16, p = cur()[ui.tab], n = p.notes.find(n => n[2] === c.d && n[0] <= a + c.i && n[0] + n[1] > a + c.i); drag = { k: 'ro', id: Math.random(), ...c, s: a + c.i, n, x: e.clientX, y: e.clientY, on: false }; $('#roll').setPointerCapture(e.pointerId); if (e.pointerType === 'mouse' && !n) startNote(); }
});
function hitDrum(g) { g.on = true; setDrum(g.r, g.i, g.v); if (g.v !== '.' && !playing) { audio(); playDrum(rig, song, g.r, ctx.currentTime + .005, HIT[g.v]); } }
/* Right button: rub out just the step under the pointer. A long note keeps its other steps, on both sides */
function erase(e) {
  if (drag.grid === 'dgrid') { const c = drumAt(e); if (c && (drag.row ?? c.r) === c.r) setDrum(c.r, c.i, '.'); return drag.row ?? c?.r; }
  const c = rollAt(e), k = ui.bar * 16 + c.i, d = drag.row ?? c.d, p = cur()[ui.tab], hit = n => n[2] === d && n[0] <= k && n[0] + n[1] > k;
  if (p.notes.some(hit)) { edit(() => { p.notes = p.notes.flatMap(n => hit(n) ? [[n[0], k - n[0], d], [k + 1, n[0] + n[1] - k - 1, d]].filter(x => x[1] > 0) : [n]).sort((a, b) => a[0] - b[0]); }, 'draw' + drag.id); paintRoll(); }
  return d;
}
document.addEventListener('contextmenu', e => { if (e.target.closest('#roll,#dgrid')) e.preventDefault(); });
/* How far a note reaches when you swipe from it to step k: up to there, or, when another note on the same row is there, joined with all of it */
function reach(rest, from, len, d, k) {
  const m = rest.find(n => n[2] === d && n[0] <= k && n[0] + n[1] > k); if (k >= from) return [from, (m ? m[0] + m[1] : k + 1) - from];
  return m ? [m[0], from + len - m[0]] : [from, 1];
}
function startNote() { const g = drag; g.on = true; g.made = true; edit(() => place(cur()[ui.tab], g.s, 1, g.d, ui.tab === 'bass'), 'draw' + g.id); g.base = JSON.stringify(cur()[ui.tab].notes.filter(n => !(n[0] === g.s && n[2] === g.d))); preview(ui.tab, g.d, g.i); paintRoll(); }
document.addEventListener('pointermove', e => {
  if (!drag) return; const far = Math.abs(e.clientX - drag.x) > 7;
  if (drag.k === 'sl') {
    if (drag.pid !== e.pointerId) return;
    const g = drag, k = knobs(), dx = e.clientX - g.x, dy = g.y - e.clientY; if (!turn) return;
    if (!g.on) { if ((!k ? Math.abs(e.clientX - g.x0) : feel.move === 'up' ? Math.abs(e.clientY - g.y0) : Math.hypot(e.clientX - g.x0, e.clientY - g.y0)) < (k ? 3 : 4)) return; g.on = true; if (!k) { g.x = e.clientX; g.y = e.clientY; g.t = e.timeStamp; return; } }
    // Shift, or a second finger, makes any control finer still
    pull((k ? twist(g, e, dx, dy) : dx / g.w) * (e.shiftKey || fingers.size > 1 ? .25 : 1)); g.x = e.clientX; g.y = e.clientY; g.t = e.timeStamp;
  }
  else if (drag.k === 'mv') drawMove(e);
  else if (drag.k === 'smp') trimAt(e);
  else if (drag.k === 'er') erase(e);
  else if (drag.k === 'box') { const c = ui.tab === 'drums' ? drumAt(e) : rollAt(e); if (c) { pickBox(drag.from, c); paintSel(); } }
  else if (drag.k === 'dr') { if (!drag.on) { if (!far) return; hitDrum(drag); } const c = drumAt(e); if (c) setDrum(e.pointerType === 'mouse' ? c.r : drag.r, c.i, drag.v); }
  else if (drag.k === 'ro') {
    if (!drag.on && !far) return; const g = drag, a = ui.bar * 16, k = a + rollAt(e).i; if (g.n) { g.on = true; g.base ??= JSON.stringify(cur()[ui.tab].notes.filter(n => String(n) !== String(g.n))); } else if (!g.made) startNote();
    // always work from how the grid was before the swipe, so that going back gives every other note back
    const rest = JSON.parse(g.base), [from, len] = g.n || [g.s, 1], [s, l] = reach(rest, from, len, g.n ? g.n[2] : g.d, k), now = s + ',' + l; if (now === (g.now ?? from + ',' + len)) return; g.now = now;
    edit(() => { const p = cur()[ui.tab]; p.notes = rest; place(p, s, l, g.n ? g.n[2] : g.d, ui.tab === 'bass'); }, 'draw' + g.id); paintRoll();
  }
});
document.addEventListener('pointerup', e => {
  if (drag?.k === 'sl' && drag.pid !== e.pointerId) return;
  const g = drag; if (!g) return; if (g.k === 'smp') { drag = null; ACT.smphear(); return; } if (g.k === 'mv') { drag = null; $('#mvpad output')?.classList.remove('on'); return; } if (g.k === 'dr' && !g.on) hitDrum(g);
  if (g.k === 'ro' && !g.on) { if (g.n) { edit(() => { const p = cur()[ui.tab]; p.notes = p.notes.filter(n => !(n[0] === g.n[0] && n[2] === g.n[2])); }); paintRoll(); } else startNote(); }
  drag = null; if (g.k === 'sl' && turn) { turn.held = false; if (!knobs() || !feel.glide || calm.matches || e.timeStamp - turn.at > 70) turn.roll = 0; fader(null, false); if (!turn.moved) turn = null; } if (g.k === 'box') { paintSel(); refoot(); return; } if (g.k !== 'sl') { renderLesson(); tools(); }
});
document.addEventListener('pointercancel', e => { if (drag?.k === 'sl' && drag.pid !== e.pointerId) return; const g = drag; drag = null; if (g?.k === 'sl') settle(); if (g?.k === 'box') unselect(); });
document.addEventListener('input', e => { const f = e.target.dataset.feel; if (f) return setFeel({ [f]: Math.round(DIALS[f][1][0](+e.target.value) * 1000) / 1000 }); const s = e.target.closest('.sl'); if (s) { settle(); const k = s.dataset.path; if (lastKey !== k || performance.now() - lastAt > 900) was[k] = get(k); setSl(s, +e.target.value); } if (e.target.id === 'title') { edit(() => { song.name = e.target.value || 'Untitled'; }, 'name'); bottom(); } });
document.addEventListener('dblclick', e => { const b = e.target.closest('.sl i')?.closest('.sl').querySelector('.was'); if (b && !b.hidden) ACT.wasback(b.dataset.v, b); });
document.addEventListener('focusin', e => { const s = e.target.closest?.('.sl'); if (s) { hint(s.dataset.h); if (touched !== s.dataset.path && !turn) { touched = s.dataset.path; marks(); } } });

/* ---------- buttons ---------- */
function tryOut(t) { if (t === 'chords') { if (!playing) { audio(); chordMidi(song, 1, cur().chords.color).forEach(m => playNote(rig, song, t, m, ctx.currentTime + .02, .8, 1)); } } else preview(t, t === 'bass' ? 0 : 4, 0); }
function hearAir() { if (playing) return; audio(); const t = ctx.currentTime + .02; playAir(rig, song, true, t); if (rig.air) rig.air.g.gain.setTargetAtTime(0, t + 2.5, .3); const r = rig; setTimeout(() => { if (rig === r && !playing && r.air) { r.air.src.stop(); r.air = null; } }, 4200); }
function dlg_closed() { $('#dlg').addEventListener('change', e => { const f = e.target.id === 'smpfile' && e.target.files[0]; if (f) { smpSay('Reading the file'); gotSound(f, f.name.replace(/\.\w+$/, '').slice(0, 24)); } }); $('#dlg').addEventListener('input', e => { if (e.target.id === 'shoppaste' && e.target.value.trim()) pasted(e.target.value); }); $('#dlg').addEventListener('close', () => { if (shop && !dlg.open) { shop.view?.remove?.(); shop = null; dlg.innerHTML = ''; } if (samp) { samp.live?.stop(); samp.src?.stop(); samp = null; } if (editing) { editing = null; render(); } if (before && !dlg.open) { before = null; settle(); dlg.innerHTML = ''; render(); } }); }
const ACT = {
  air(v) { was = {}; edit(s => { s.sound.air = v ? { kind: v, cut: v === 'crackle' ? 1 : .8 } : { ...s.sound.air, kind: '' }; }); render(); if (v) hearAir(); }, airown() { askDel = ''; sampler('air'); },
  starts(v) { edit(s => { const b = s.order[ui.block]; if (v) b.start = v; else delete b.start; }); render(); if (v && !playing) { audio(); crash(rig, ctx.currentTime + .02); } },
  ends(v) { edit(s => { const b = s.order[ui.block]; if (v) b.end = v; else delete b.end; }); render(); if (v) { ui.mode = 'song'; if (!playing) play(ui.block); pos = { block: ui.block, bar: 2, step: 0 }; bottom(); } },
  mvedit(v) { moveDialog(v); }, mvshape(v) { const b = get(editing.path), lo = clamp(b - .4), hi = clamp(b + .4), f = SHAPES[v][1]; setMove(a => a.map((_, k) => lo + (hi - lo) * f(k))); },
  mvsmooth() { setMove(a => { for (let n = 0; n < 4; n++) a = a.map((v, i) => (a[Math.max(0, i - 1)] + v * 2 + a[Math.min(63, i + 1)]) / 4); return a; }); },
  mvdel() { edit(() => { const o = moveHome(editing.h); delete o.auto[editing.path]; if (!Object.keys(o.auto).length) delete o.auto; }); dlg.close(); toast('Move removed. Undo brings it back'); }, mvundo() { travel(past, future); editing.h.b >= song.order.length ? dlg.close() : paintMove(); },
  mvplay(v, b) { if (playing) stop(); else { ui.mode = editing.h.b === undefined ? 'loop' : 'song'; if (ui.mode === 'loop') { ui.sec = editing.h.s; ui.lock = null; } play(editing.h.b); } b.textContent = playing ? 'Stop' : 'Play'; },
  mvadd() { const ks = { drums: ['vol', 'room', 'echo', 'low'], bass: ['cut', 'res', 'drive', 'vol'], chords: ['cut', 'res', 'vol', 'pump', 'room', 'echo', 'low'], lead: ['cut', 'res', 'vol', 'pan', 'room', 'echo'], air: ['vol', 'cut', 'room'] }; ks.lead2 = ks.lead;
    dlg.innerHTML = `<div class="top"><h2>What should move?</h2><button data-act="close" class="ghost">Cancel</button></div><p class="about">It moves only in block ${ui.block + 1}. The cutoff of a synth is a good first one.</p>${TRACKS.filter(t => hasTrack(song, t)).map(t => `<h3>${NAMES[t]}</h3><div class="pre">${ks[t].map(k => `<button data-act="mvpick" data-v="${k in song.mix[t] ? 'mix' : 'sound'}.${t}.${k}">${LABELS[k]}</button>`).join('')}</div>`).join('')}`; openDlg(); },
  mvpick(v) { moveDialog(v, { s: song.order[ui.block].s, b: ui.block }); },
  tab(v) { ui.tab = v; ui.select = false; ui.copying = false; ui.bar = 0; if (!playing) ui.mode = v === 'song' ? 'song' : 'loop'; render(); $('main').scrollTop = 0; store(); },
  mode(v) { ui.lock = null; ui.mode = v; if (playing) { pos.block = clamp(ui.block, 0, song.order.length - 1); if (v === 'song') { pos.bar = 0; } } render(); },
  sec(v) { if (ui.copying && v !== ui.sec) { const from = ui.sec; edit(s => { s.secs[v] = structuredClone(s.secs[from]); }); toast(`Copied ${from} to ${v}`); } ui.copying = false; if (ui.mode === 'song' && v !== ui.sec) stay(); ui.sec = v; ui.bar = 0; render(); store(); },
  follow_() { ui.follow = !ui.follow; if (ui.follow && playing && seen) follow(seen); render(); store(); },
  copy() { ui.copying = !ui.copying; render(); }, bar(v) { if (ui.lock !== null) ui.lock = +v; if (ui.lock === null || ui.upto) stay(); ui.bar = +v; render(); store(); }, brush(v) { ui.brush = v; render(); },
  len(v) { const n = +v, t = ui.tab, p = cur()[t]; if (n === p.len) return; const old = p.len;
    edit(() => { if (t === 'drums') p.rows = p.rows.map(r => n > old ? r.repeat(n / old) : r.slice(0, n * 16)); else if (n > old) { const src = p.notes; p.notes = []; for (let k = 0; k < n / old; k++) p.notes.push(...src.map(([s, l, d]) => [s + k * old * 16, l, d])); } else p.notes = p.notes.filter(x => x[0] < n * 16).map(([s, l, d]) => [s, Math.min(l, n * 16 - s), d]); p.len = n; }); ui.bar = 0; render(); },
  copybar() { const t = ui.tab, p = cur()[t], a = ui.bar, b = (a + 1) % p.len;
    edit(() => { if (t === 'drums') p.rows = p.rows.map(r => r.slice(0, b * 16) + r.slice(a * 16, a * 16 + 16) + r.slice(b * 16 + 16)); else { const c = p.notes.filter(n => n[0] >> 4 === a).map(([s, l, d]) => [s + (b - a) * 16, l, d]); p.notes = p.notes.filter(n => n[0] >> 4 !== b).concat(c).sort((x, y) => x[0] - y[0]); } }); if (playing) ui.follow = false; ui.bar = b; render(); toast(`Copied to bar ${b + 1}`); },
  idea() { const t = ui.tab; edit(s => { cur()[t] = IDEAS[t](s, cur()); }); ui.bar = 0; render(); if (!playing) play(); },
  clear() { const t = ui.tab, p = cur()[t]; edit(() => { if (t === 'drums') p.rows = p.rows.map(r => '.'.repeat(r.length)); else if (t === 'chords') p.slots = Array(8).fill(0); else p.notes = []; }); render(); toast('Cleared. Undo brings it back'); },
  drum(v) { ui.drum = +v; render(); audio(); playDrum(rig, song, +v, ctx.currentTime + .005, .82); },
  feel() { feelDialog(); }, feelfrom(v) { setFeel({ ...FEEL, ...FEELS[v][1] }); }, feelmove(v) { setFeel({ move: v }); }, feelshape(v) { setFeel({ shape: v }); }, feelpop() { setFeel({ pop: feel.pop ? 0 : 1 }); }, feelback() { setFeel(before); }, feelplay() { if (playing) stop(); else play(); feelPaint(); },
  kind(v) { ui.knobs = !!v; render(); store(); }, wasback(v, b) { settle(); const el = b.closest('.sl'), now = get(v), old = was[v]; was[v] = now; setSl(el, norm(v, old), 'turn' + Math.random()); },
  kit(v) { was = {}; edit(s => { s.sound.drums.kit = v; }); render(); }, follow(v) { edit(() => { cur().bass.follow = !!v; }); render(); },
  lock() { setLock(false); }, upto() { setLock(true); },
  select() { ui.select = !(ui.select || live().length); sel = mark = null; render(); },
  cp() { const n = copySel(); if (n) { mark = null; toast('Copied. Tap where it should go, then Paste'); refoot(); } }, cut() { const items = live(); if (!copySel()) return; const at = sel.at; edit(() => rubOut(items)); sel = null; mark = { here: place3(), at: Math.max(at, ui.bar * 16) }; render(); },
  rub() { const items = live(); if (!items.length) return; edit(() => rubOut(items)); sel = null; render(); }, paste,
  over(v) { ui.over[v] = !ui.over[v]; render(); store(); },
  slot(v) { ui.slot = +v; if (ui.lock !== null) ui.lock = ui.slot >> 1; render(); },
  chord(v) { const n = +v, i = ui.slot; edit(() => { cur().chords.slots[i] = n; }); if (n && n < 9 && !playing) { audio(); chordMidi(song, n, cur().chords.color).forEach(m => playNote(rig, song, 'chords', m, ctx.currentTime + .01, .7, 1)); } ui.slot = (i + (i % 2 ? 1 : 2)) % 8; render(); },
  rhythm(v) { edit(() => { cur().chords.rhythm = v; }); render(); }, color(v) { edit(() => { cur().chords.color = +v; }); render(); },
  preset(v) { was = {}; const t = ui.tab, q = PRESETS[t][v]; edit(s => { s.sound[t] = preset(t, v); Object.assign(s.mix[t], q.fx); }); render(); tryOut(t); },
  wave(v) { edit(s => { s.sound[ui.tab].wave = v; }); render(); hint('wave'); }, more() { ui.more = !ui.more; render(); store(); },
  mute(v) { edit(s => { s.mix[v].mute = !s.mix[v].mute; }); render(); }, solo(v) { edit(s => { s.mix[v].solo = !s.mix[v].solo; }); render(); },
  unmute() { const t = ui.tab; edit(s => { s.mix[t].mute = false; for (const k of TRACKS) s.mix[k].solo = false; }); render(); },
  block(v) { ui.block = +v; if (playing && ui.mode === 'song') { pos = { block: +v, bar: 0, step: 0 }; } render(); },
  lane(v, el) { const t = el.dataset.t; edit(s => { const b = s.order[v]; b.off = b.off.includes(t) ? b.off.filter(x => x !== t) : [...b.off, t]; }); render(); },
  add(v) { if (song.order.length > 47) return toast('That is long enough'); edit(s => { s.order.push({ s: v, off: [] }); }); ui.block = song.order.length - 1; render(); $('.blocks').scrollLeft = 1e6; },
  swap(v) { edit(s => { s.order[ui.block].s = v; }); render(); },
  left() { const i = ui.block; edit(s => { [s.order[i - 1], s.order[i]] = [s.order[i], s.order[i - 1]]; }); ui.block--; render(); }, right() { const i = ui.block; edit(s => { [s.order[i + 1], s.order[i]] = [s.order[i], s.order[i + 1]]; }); ui.block++; render(); },
  dup() { edit(s => { s.order.splice(ui.block + 1, 0, structuredClone(s.order[ui.block])); }); ui.block++; render(); }, del() { edit(s => { s.order.splice(ui.block, 1); }); render(); },
  key(v) { edit(s => { s.key = +v; }); render(); tempoDialog(); }, scale(v) { edit(s => { s.scale = v; }); render(); tempoDialog(); },
  close() { dlg.close(); },
  learn() { ui.learn = !ui.learn; if (ui.learn) $('#lesson').dataset.k = ''; render(); store(); if (ui.learn) $('main').scrollTop = 0; },
  start() { openSong(blankSong(Object.values(songs).some(s => s.name === 'My first song') ? 'New song' : 'My first song')); goStep(0, 0); },
  chap(v) { goStep(+v, 0); }, grp(v) { grp = +v; renderLesson(); },
  apart(v) { const [c, i] = song.lesson, s = STARTERS[v].make(); s.from = +v; s.name += ', taken apart'; openSong(s); goStep(c, i); play(); },
  keepsnd() { const t = ui.tab, n = mine.list.filter(q => q.tr === t).length + 1; dlg.innerHTML = `<div class="top"><h2>Keep this sound</h2><button data-act="close" class="ghost">Cancel</button></div><label class="lab" for="sndname">Give it a name</label><input class="name" id="sndname" maxlength="24" value="My ${NAMES[t].toLowerCase()} ${n}"><div class="lrow"><button class="solid" data-act="keepnow">Keep it</button></div>${n > 1 ? `<h3>Sounds you kept</h3><div class="list">${mine.list.filter(q => q.tr === t).map(q => `<div><b class="open">${esc(q.name)}</b><button data-act="losesnd" data-v="${esc(q.id)}">Delete</button></div>`).join('')}</div>` : ''}`; openDlg(); $('#sndname').select(); },
  keepnow() { const t = ui.tab, name = $('#sndname').value.trim() || 'My sound', p = { ...song.sound[t], preset: name }, m = song.mix[t]; mine = { ...mine, t: Date.now(), list: [...mine.list, { id: uid(), tr: t, name, p, fx: { echo: m.echo, room: m.room } }] }; edit(s => { s.sound[t].preset = name; }); dlg.close(); render(); toast(`${name} is with your sounds, in every song`); },
  losesnd(v) { mine = { ...mine, t: Date.now(), list: mine.list.filter(q => q.id !== v) }; store(); render(); ACT.keepsnd(); },
  mine(v) { was = {}; const t = ui.tab, q = mine.list.find(q => q.id === v); if (!q) return; edit(s => { s.sound[t] = { ...P0, ...q.p }; Object.assign(s.mix[t], q.fx); if (q.p.smp && smpOf(q.p.smp)) { const m = smpOf(q.p.smp); (s.smp ??= {})[m.id] = { name: m.name, root: m.root, of: m.of, ...(m.recipe && { recipe: m.recipe }) }; } }); render(); fetchAll().then(() => tryOut(t)); },
  own() { askDel = ''; sampler(ui.tab === 'drums' ? ui.drum : ui.tab); }, shop(v) { workshop(samp.for, v && smpOf(v)); }, shopplay(v, b) { if (playing) stop(); else play(); b.textContent = playing ? 'Stop the song' : 'Play the song'; }, smprec: recSound, smpagain() { sampler(samp.for); },
  smphear() { const g = samp; audio(); g.src?.stop(); const f = g.raw.slice(g.from | 0, g.to | 0), b = new AudioBuffer({ length: f.length, sampleRate: SMP_RATE, numberOfChannels: 1 }); b.copyToChannel(f, 0); g.src = new AudioBufferSourceNode(ctx, { buffer: b }); g.src.connect(new GainNode(ctx, { gain: Math.min(20, .7 / g.peak) })).connect(ctx.destination); g.src.start(); },
  smpback() { const g = samp, n = g.raw.length; g.name = $('#smpname').value; g.raw.reverse(); [g.from, g.to] = [n - g.to, n - g.from]; drawSmp(); ACT.smphear(); },
  smpuse() {
    const g = samp, f = g.raw.slice(g.from | 0, g.to | 0), id = uid(), name = $('#smpname').value.trim() || 'My sound', fade = Math.min(200, f.length >> 2); let p = 0; for (const v of f) p = Math.max(p, Math.abs(v)); for (let i = 0; i < f.length; i++) f[i] *= .92 / (p || 1) * Math.min(1, i / 32, (f.length - i) / fade);
    const pcm = pcmOut(f), m = { id, name, root: Math.round(findPitch(f, SMP_RATE) * 100) / 100, dur: f.length / SMP_RATE, of: Math.ceil(pcm.byteLength / PIECE) }; g.src?.stop(); vault.set(id, { id, pcm, sent: false }); inShelf('readwrite', s => s.put({ id, pcm, sent: false })); shelve(id, pcm, m.root);
    mine = { ...mine, t: Date.now(), smp: [...(mine.smp || []), m] }; useSmp(id);
  },
  smppick(v) { useSmp(v); }, smpdel(v) { if (askDel !== v) { askDel = v; sampler(undefined, 'Songs that use it would play the plain sound again.'); return; } askDel = ''; const m = smpOf(v); mine = { ...mine, t: Date.now(), smp: mine.smp.filter(q => q.id !== v) }; SAMPLES.delete(v); vault.delete(v); inShelf('readwrite', s => s.delete(v)); if (bin && m) for (let k = 0; k < m.of; k++) pieces().doc(v + '-' + k).delete().catch(() => { }); store(); sampler(); },
  kitsnd() { const r = ui.drum; edit(s => { delete s.sound.drums.smp[r]; }); render(); audio(); playDrum(rig, song, r, ctx.currentTime + .005, .82); },
  hear(v, b) { const [c, i] = song.lesson; hear(LESSONS[c].steps[i].hear[v][1], b); },
  backstep() { let [c, i] = song.lesson; if (--i < 0) { c = nextChap(c, -1); if (c < 0) return; i = LESSONS[c].steps.length - 1; } goStep(c, i); },
  nextstep() { let [c, i] = song.lesson; if (++i >= LESSONS[c].steps.length) { i = 0; const g = LESSONS[c].g; c = nextChap(c, 1); if (c < 0) { endHear(); ui.learn = false; render(); store(); toast(g ? 'Done. Now go and use it' : 'You made a song. There is more under Lessons'); return; } } goStep(c, i); },
  mp3: makeMp3, stems: makeStems, dupsong() { settle(); const s = structuredClone(song), base = song.name.replace(/ \(copy( \d+)?\)$/, ''), names = new Set([song, ...Object.values(songs)].map(q => q.name)); if (!song.t) { song.t = Date.now(); songs[song.id] = song; } let n = 1, name; do name = `${base} (copy${n > 1 ? ' ' + n : ''})`.slice(0, 60); while (names.has(name) && n++ < 99); s.id = uid(); s.name = name; s.t = Date.now(); keepTimer ??= 1; keep(); dlg.close(); const { tab, sec, bar, block, slot } = ui; openSong(s); Object.assign(ui, { tab, sec, bar, block, slot }); render(); toast(`This is the copy now. ${base} is safe`); }, new() { dlg.close(); ui.learn = false; ui.tab = 'drums'; openSong(blankSong('New song')); },
  open(v) { dlg.close(); if (songs[v]) { openSong(songs[v]); toast(song.name); } }, starter(v) { dlg.close(); openSong(STARTERS[v].make()); play(); },
  remove(v) { if (askDel !== v) { askDel = v; return songsDialog(); } askDel = ''; const t = Date.now(); delete songs[v]; store(); if (col && cloud[v]) { cloud[v] = t; col.doc(v).set({ t, del: true }).catch(() => { }); } songsDialog(); }
};
document.addEventListener('click', e => {
  if (ctx && ctx.state !== 'running') ctx.resume(); if (e.target === dlg) return samp?.live || dlg.close();
  const b = e.target.closest('[data-act]'); if (b && !b.disabled) return ACT[b.dataset.act](b.dataset.v, b);
  const c = e.target.closest('.cell'); if (c && e.detail === 0) { if (c.dataset.r) { const r = +c.dataset.r, i = +c.dataset.i; drag = { id: Math.random() }; setDrum(r, i, tapDrum(r, i)); drag = null; } else { const s = ui.bar * 16 + +c.dataset.i, d = +c.dataset.d, p = cur()[ui.tab], n = p.notes.find(n => n[2] === d && n[0] <= s && n[0] + n[1] > s); edit(() => { if (n) p.notes = p.notes.filter(x => x !== n); else place(p, s, 2, d, ui.tab === 'bass'); }); paintRoll(); renderLesson(); tools(); } }
});
$('#play').addEventListener('click', () => playing ? stop() : play()); $('#undo').addEventListener('click', () => travel(past, future)); $('#redo').addEventListener('click', () => travel(future, past));
$('#rec').addEventListener('click', () => { settle(); ui.rec = !ui.rec; bottom(); if (ui.rec) { if (!playing) play(); toast(PADS.includes(ui.tab) ? 'Recording. Tap the pads, or turn any knob' : ui.tab === 'song' ? 'Recording. Go to a sound or the mix and turn a knob' : 'Recording. Turn any knob and it remembers the move'); } });
$('#learn').addEventListener('click', () => ACT.learn()); $('#tempo').addEventListener('click', tempoDialog); $('#songs').addEventListener('click', () => { askDel = ''; songsDialog(); });
document.addEventListener('keydown', e => {
  if (e.target.matches('input:not([type=range]),textarea')) return; if (e.key !== 'Shift') settle(); const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') { e.preventDefault(); return e.shiftKey ? travel(future, past) : travel(past, future); } if (mod && k === 'y') { e.preventDefault(); return travel(future, past); }
  if (PADS.includes(ui.tab) && !dlg.open && !e.altKey) {
    const go = f => { e.preventDefault(); f(); };
    if (mod && !e.shiftKey) { if (k === 'c' && live().length && !String(getSelection())) return go(ACT.cp); if (k === 'x' && live().length) return go(ACT.cut); if (k === 'v' && clip) return go(paste); if (k === 'a') return go(() => { stay(); pickBox({ i: 0, r: 0, d: 0 }, { i: 15, r: 5, d: 14 }); paintSel(); refoot(); }); }
    else if ((k === 'delete' || k === 'backspace') && live().length) return go(ACT.rub); else if (k === 'escape' && (sel || mark || ui.select)) return go(() => { ui.select = false; unselect(); });
  }
  if (mod || e.altKey || dlg.open) return;
  const c = e.target.closest('.cell'); if (c && k.startsWith('arrow')) { e.preventDefault(); const l = $$('.cell'), i = l.indexOf(c) + { arrowleft: -1, arrowright: 1, arrowup: -16, arrowdown: 16 }[k]; if (l[i]) { c.tabIndex = -1; l[i].tabIndex = 0; l[i].focus(); } return; }
  if (k === ' ' && !(e.target.matches('button:not(#play)') && e.target.matches(':focus-visible'))) { e.preventDefault(); return playing ? stop() : play(); }
  const p = 'asdfghjk'.indexOf(k); if (p >= 0 && !e.repeat && p < (ui.tab === 'drums' ? 6 : 8)) pad(p); else if (k >= '1' && k <= '6') ACT.tab(TABS[k - 1][0]);
});
HINTS.bpm = ''; HINTS.swing = '';
dlg_closed(); load(); render(); frame(); connect(); fetchAll();
// allowing the microphone can reload the page, so carry on where you were
if (ui.sampling !== undefined) { const t = ui.sampling; delete ui.sampling; sampler(t, 'The microphone is ready. Press Record.'); }
}
