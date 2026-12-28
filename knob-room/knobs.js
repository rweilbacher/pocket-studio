/* Knob room. Every knob is the same knob with different settings, so any of them can be copied and adjusted.
   move:   up (up and down), turn (around the centre), either (up or sideways, whichever you start with), any (up plus right)
   travel: how far the hand moves for the whole range, in pixels
   fine, far: a slow hand counts for 1/fine of its movement and a fast hand for `far` times it; `shape` is the curve between them
   knee: the speed, in pixels per millisecond, at which the hand counts as fast      calm: how much sudden changes of speed are evened out, 0 to 1
   weight: how far the knob trails behind the hand, 0 to 1              glide: how long it rolls on after letting go, 0 to 1
   notch:  number of steps, 0 for none                                  pop: show a fader beside the finger */
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const KNOBS = [
  ['plain', 'Straight', 'Drag up or down. It stays exactly with your hand.', { move: 'up', travel: 200 }],
  ['turn', 'Round and round', 'Turn it like a real one. Pull further away from it for finer control.', { move: 'turn' }],
  ['fader', 'Pop-up fader', 'Hold it and a fader appears beside your finger. Drag up or down.', { move: 'up', travel: 240, pop: 1 }],
  ['slow', 'Slow is fine', 'Drag up or down. Move slowly for tiny changes, fast for big ones.', { move: 'up', travel: 190, fine: 2.78, far: 1.24 }],
  ['short', 'Short throw', 'Drag up or down. A small movement goes a long way.', { move: 'up', travel: 95 }],
  ['wheel', 'Flywheel', 'Drag up or down and let go while moving. It rolls on and slows down.', { move: 'up', travel: 220, glide: .55 }],
  ['notch', 'Notches', 'Drag up or down. It clicks from step to step.', { move: 'up', travel: 260, notch: 20 }],
  ['now', 'The first studio knob', 'Drag up or right. It trails behind your hand like something heavy.', { move: 'any', travel: 260, weight: .6, fine: 1.47, far: 1.12 }]
];
const FULL = { move: 'up', travel: 200, weight: 0, glide: 0, fine: 1, far: 1, shape: 'even', knee: .9, calm: 0, notch: 0, pop: 0 };
const SHAPES = { // from the speed of the hand to how much of the change from slow to fast has happened, both 0 to 1
  even: ['Even', 'Grows steadily with your speed. This is how your knob works now.', u => u],
  late: ['Stays fine', 'Stays fine for longer. Only a really quick move covers ground.', u => u ** 3],
  early: ['Gets going', 'Only a very slow hand is fine. Anything else soon covers ground.', u => u ** .4],
  soft: ['Soft S', 'Fine at the bottom, a smooth climb, and level again at the top.', u => u * u * u * (u * (u * 6 - 15) + 10)],
  gears: ['Two gears', 'Fine below a certain speed and big above it, with little between.', u => 1 / (1 + Math.exp(-(u - .5) * 26))]
};
/* how far the knob moves for the same movement of the hand, at a given speed */
const rate = (p, speed) => 1 / p.fine + (p.far - 1 / p.fine) * SHAPES[p.shape][2](clamp(speed / p.knee));
const PARAMS = { cut: ['Cutoff', v => { const f = cutHz(v); return f < 1000 ? Math.round(f) + ' Hz' : (f / 1000).toFixed(1) + ' kHz'; }], res: ['Resonance', v => Math.round(v * 100) + '%'], drive: ['Drive', v => Math.round(v * 100) + '%'] };
let S = { votes: {}, own: { ...FULL, travel: 480, weight: .5, fine: 5, far: 1.3, pop: 1 }, note: '', aim: {}, param: 'cut' }, col = null, t0 = 0;
try { S = { ...S, ...JSON.parse(localStorage.getItem('knob-room') || '{}') }; } catch { }
/* tunings saved before the curves existed had one setting, `slow` */
const update = o => { const { slow, ...p } = { ...FULL, ...o }; if (slow !== undefined) { p.fine = Math.round(100 / (1 - .8 * slow)) / 100; p.far = slow ? 1 + Math.round(30 * slow) / 100 : 1; } return p; };
S.own = update(S.own);
let hand = matchMedia('(pointer:coarse)').matches ? 'touch' : 'mouse'; // how the knobs are being used right now
const spec = id => ({ ...FULL, ...(id === 'own' ? S.own : id.startsWith('c-') ? { ...S.own, shape: id.slice(2) } : KNOBS.find(k => k[0] === id)[3]) });

/* ---------- the sound: the studio's own bass and drums ---------- */
const song = blankSong('Knob room'); Object.assign(song, { bpm: 104, key: 4, scale: 'minor', swing: .1 });
Object.assign(song.sound, { bass: { ...preset('bass', 2), res: .3, cut: .45, env: .15, lfo: 0 } }); Object.assign(song.mix.bass, { vol: .72, pump: .25 }); song.mix.drums.vol = .5;
Object.assign(song.secs.A, { bass: { len: 1, follow: false, notes: [[0, 3, 0], [3, 3, 0], [6, 4, 7], [10, 2, 4], [12, 4, 3]] }, drums: { len: 1, rows: ['1...1...1...1...', '................', '....2.......2...', '..2...2...2...2.', '................', '................'] } });
let ctx, rig, on = false, next = 0, step = 0;
function sound() { if (!ctx) { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { } ctx = new AudioContext({ latencyHint: 'balanced' }); rig = makeRig(ctx, song); } if (ctx.state !== 'running') ctx.resume(); }
setInterval(() => { if (!on || !ctx) return; if (next < ctx.currentTime - .2) next = ctx.currentTime + .05; while (next < ctx.currentTime + .25) { playStep(rig, song, 'A', 0, step, next, ['chords', 'lead']); next += 15 / song.bpm; step = (step + 1) % 16; } }, 40);
$('#play').onclick = () => { on = !on; if (on) { sound(); step = 0; next = ctx.currentTime + .06; } $('#play').setAttribute('aria-pressed', on); $('#play').textContent = on ? 'Stop' : 'Play the bass'; };
const click = () => { if (!ctx) return; const o = new OscillatorNode(ctx, { frequency: 1900 }), g = new GainNode(ctx, { gain: .07 }), t = ctx.currentTime; g.gain.setTargetAtTime(0, t, .004); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .04); };

/* ---------- what is on the page ---------- */
const say = t => { $('#say').textContent = t; };
const card = (id, name, about) => `<div class="k" id="k-${id}"><h3>${name}</h3><output></output><div class="dial" data-id="${id}" role="slider" tabindex="0" aria-label="${name}" aria-valuemin="0" aria-valuemax="100"><u></u><b></b></div>${id.startsWith('c-') ? `<svg class="curve" data-shape="${id.slice(2)}" aria-hidden="true"></svg>` : ''}<p>${about}</p><div><div class="vote" role="group" aria-label="How does ${name} feel?">${[['yes', 'Good'], ['near', 'Nearly'], ['no', 'No']].map(([v, n]) => `<button data-vote="${v}" data-id="${id}">${n}</button>`).join('')}</div><small></small>${id === 'own' ? '' : `<br><button class="tune" data-tune="${id}">${id.startsWith('c-') ? 'Use this curve' : 'Tune this one'}</button>`}</div></div>`;
$('#knobs').innerHTML = KNOBS.map(([id, n, a]) => card(id, n, a)).join(''); $('#big').innerHTML = card('own', 'Yours', ''); $('#curves').innerHTML = Object.entries(SHAPES).map(([k, [n, a]]) => card('c-' + k, n, a)).join('');
$('#param').innerHTML = Object.entries(PARAMS).map(([k, [n]]) => `<button data-param="${k}">${n}</button>`).join('');
$('#note').value = S.note;
const MOVES = [['up', 'Up and down'], ['turn', 'Turn around it'], ['either', 'Up or sideways'], ['any', 'Up plus right']];
const times = v => v < 10 ? (Math.round(v * 10) / 10) + '' : Math.round(v) + '', pow = (a, b) => [u => a * (b / a) ** u, v => Math.log(v / a) / Math.log(b / a)], line = (a, b) => [u => a + (b - a) * u, v => (v - a) / (b - a)];
const DIALS = [ // name, slider position to value and back, words, note
  ['travel', 'Travel', pow(60, 1600), v => Math.round(v) + ' pixels', 'at normal speed'],
  ['fine', 'Slow hand', pow(1, 40), v => v < 1.05 ? 'no finer' : times(v) + ' times finer', ''],
  ['far', 'Fast hand', pow(.5, 6), v => Math.abs(v - 1) < .04 ? 'as travel says' : v < 1 ? times(1 / v) + ' times finer' : times(v) + ' times further', ''],
  ['knee', 'Fast starts at', pow(.15, 5), v => v < .5 ? 'a gentle move' : v < 1.4 ? 'a normal move' : v < 2.8 ? 'a quick move' : 'a flick', ''],
  ['calm', 'Even out my speed', line(0, 1), v => v < .02 ? 'no' : v < .5 ? 'a little' : 'a lot', ''],
  ['weight', 'Weight', line(0, 1), v => !v ? 'none' : v < .4 ? 'light' : v < .75 ? 'heavy' : 'very heavy', ''],
  ['glide', 'Rolls on after letting go', line(0, 1), v => !v ? 'no' : v < .5 ? 'a little' : 'a lot', ''],
  ['notch', 'Notches', line(0, 40), v => v < 2 ? 'none' : v + ' steps', '']
];
$('#set').innerHTML = `<div class="wide"><b>How you move it</b><div class="seg" role="group" aria-label="How you move it">${MOVES.map(([v, n]) => `<button data-move="${v}">${n}</button>`).join('')}</div></div><div class="wide"><b>Speed curve</b><div class="seg" role="group" aria-label="Speed curve">${Object.entries(SHAPES).map(([v, [n]]) => `<button data-shape="${v}">${n}</button>`).join('')}</div></div>` + DIALS.map(([k, n, , , note]) => `<label>${n}<small id="v-${k}"></small><input type="range" id="i-${k}" data-k="${k}" min="0" max="1" step="${k === 'notch' ? .025 : .01}"></label>`).join('') + `<div><b>Pop-up fader</b><br><button id="i-pop">Show it beside my finger</button></div>`;
let val = song.sound.bass[S.param], mark = .7;
function paint() { // all knobs hold the same value, so you can go from one to the next
  const f = PARAMS[S.param][1](val); for (const d of $$('.dial')) { d.style.setProperty('--n', val); d.style.setProperty('--m', mark); d.setAttribute('aria-valuenow', Math.round(val * 100)); d.setAttribute('aria-valuetext', f); }
  for (const o of $$('.k output')) o.textContent = f; $('#fader').style.setProperty('--n', val); $('#fader output').textContent = f;
}
function set(v) { if (v === val) return; val = v; song.sound.bass[S.param] = v; if (rig) setRig(rig, song); paint(); }
function panel() {
  for (const b of $$('[data-param]')) b.setAttribute('aria-pressed', b.dataset.param === S.param);
  for (const b of $$('[data-vote]')) b.setAttribute('aria-pressed', S.votes[b.dataset.id]?.[hand] === b.dataset.vote);
  for (const b of $$('[data-move]')) b.setAttribute('aria-pressed', b.dataset.move === S.own.move);
  for (const b of $$('button[data-shape]')) b.setAttribute('aria-pressed', b.dataset.shape === S.own.shape);
  for (const [k, , [, back], f] of DIALS) { if (document.activeElement !== $('#i-' + k)) $('#i-' + k).value = back(S.own[k]); $('#v-' + k).textContent = k === 'travel' && S.own.move === 'turn' ? 'set by the circle' : f(S.own[k]); }
  $('#i-pop').setAttribute('aria-pressed', !!S.own.pop);
  graph(); for (const k of $$('.k')) { const a = S.aim[k.id.slice(2)]?.[hand]; k.querySelector('small').textContent = a ? `${a.n} hit${a.n > 1 ? 's' : ''}, about ${(a.ms / a.n / 1000).toFixed(1)} s each` : ''; }
}
/* the curve: speed of the hand from left to right, how far the knob goes for it from bottom to top. The dots are your own movements */
const seen = []; let dots = 0;
function graph() {
  for (const v of $$('.curve')) {
    const W = v.clientWidth, H = v.clientHeight, big = v.id === 'graph', p = { ...S.own, shape: v.dataset.shape || S.own.shape }, end = p.knee * 1.35, top = Math.max(p.far, 1 / p.fine, big ? 1 : 0) * 1.12, L = big ? 4 : 3, X = u => L + u / end * (W - 2 * L), Y = r => H - L - r / top * (H - 2 * L); if (!W) continue;
    let d = ''; for (let i = 0; i <= 90; i++) { const u = end * i / 90; d += (i ? 'L' : 'M') + X(u).toFixed(1) + ' ' + Y(rate(p, u)).toFixed(1); }
    v.innerHTML = `<path class="fill" d="${d}V${H}H${L}Z"/>${big ? `<path class="one" d="M${L} ${Y(1)}H${W - L}"/><text x="${W - L - 4}" y="${Y(1) + (Y(1) > 24 ? -7 : 18)}" text-anchor="end">normal</text>` : ''}<path d="${d}"/>${big ? '<g></g>' : ''}`; if (big) v.plot = { X, Y, end, p };
  }
}
function dot(speed) { seen.push(speed); if (seen.length > 40) seen.shift(); if (!dots) dots = requestAnimationFrame(() => { dots = 0; const q = $('#graph').plot, g2 = $('#graph g'); if (q && g2) g2.innerHTML = seen.map((u, i) => { u = Math.min(u, q.end); return `<circle cx="${q.X(u).toFixed(1)}" cy="${q.Y(rate(q.p, u)).toFixed(1)}" r="${i === seen.length - 1 ? 9 : 5}" opacity="${(.12 + .88 * (i / seen.length) ** 3).toFixed(2)}"/>`; }).join(''); }); }
new ResizeObserver(graph).observe($('#graph'));

/* saved on this device at once, and to your account so that the answers reach Claude */
let timer; function save() { S.t = Date.now(); try { localStorage.setItem('knob-room', JSON.stringify(S)); } catch { } clearTimeout(timer); timer = setTimeout(push, 600); }
async function push() { if (!col || !S.t) return; try { await col.doc('answers').set({ t: S.t, json: JSON.stringify(S) }); $('#saved').textContent = 'Saved. Claude can read your answers when you ask.'; } catch { $('#saved').textContent = 'Saved on this device only.'; } }
(async () => { try {
  const [db, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]), id = await user?.id(); if (!db || !id) return; const c = db.collection('data/users/' + id);
  const d = await c.doc('answers').get(), x = d?.data?.(); if (x?.json && x.t > (S.t || 0)) { const o = JSON.parse(x.json), v = { ...o.votes }; S = { ...S, ...o, votes: v }; S.own = update(S.own); $('#note').value = S.note; val = song.sound.bass[S.param]; paint(); panel(); } col = c; if (S.t > (x?.t || 0)) push();
} catch (e) { console.warn(e); } })();

/* ---------- the hand ---------- */
let g = null; const down = new Set(); // g: the knob being moved, or still rolling
const near = (a, b) => ((a - b + 540) % 360) - 180, angle = (e, q) => Math.atan2(e.clientY - q.y, e.clientX - q.x) * 180 / Math.PI;
function rest() { const o = g; g = null; if (!o) return; o.el.classList.remove('on'); $('#fader').hidden = true; if (!o.moved) return; set(o.to()); landed(o); }
addEventListener('pointerdown', e => { down.add(e.pointerId); const h = e.pointerType === 'mouse' ? 'mouse' : 'touch'; if (h !== hand) { hand = h; panel(); } }, true);
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { down.delete(e.pointerId); if (g?.id !== e.pointerId) return; g.held = false; g.el.classList.remove('on'); $('#fader').hidden = true; if (performance.now() - g.t > 70 || !g.p.glide) g.speed = 0; if (n === 'pointercancel') g.speed = 0; }, true);
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.dial'); if (!el || e.button || g?.held) return; rest(); sound(); if (e.pointerType === 'mouse') e.preventDefault(); el.focus({ preventScroll: true }); el.setPointerCapture(e.pointerId); el.classList.add('on');
  const r = el.getBoundingClientRect(), p = spec(el.dataset.id), q = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  g = { el, id: e.pointerId, name: el.dataset.id, p, q, r: r.width / 2, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, a: angle(e, q), t: performance.now(), t1: performance.now(), raw: val, n: val, v: 0, speed: 0, px: 0, held: true, moved: false };
  g.to = function () { return this.p.notch > 1 ? Math.round(this.raw * this.p.notch) / this.p.notch : this.raw; };
  if (p.pop) { const f = $('#fader'), left = q.x + r.width / 2 + 90 < innerWidth ? q.x + r.width / 2 + 18 : q.x - r.width / 2 - 82; f.style.left = Math.max(8, left) + 'px'; f.style.top = Math.min(Math.max(50, q.y - 120), innerHeight - 250) + 'px'; f.hidden = false; }
  requestAnimationFrame(run);
});
document.addEventListener('pointermove', e => {
  if (!g?.held || e.pointerId !== g.id) return; const p = g.p, now = performance.now(), dt = Math.max(4, now - g.t), dx = e.clientX - g.x, dy = g.y - e.clientY; let d;
  if (p.move === 'turn') { const far = Math.hypot(e.clientX - g.q.x, e.clientY - g.q.y), a = angle(e, g.q); d = far < 12 ? 0 : near(a, g.a) / 270; g.a = a; }
  else if (p.move === 'either') { if (!g.axis && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 3) g.axis = Math.abs(e.clientX - g.x0) > Math.abs(e.clientY - g.y0) ? 'x' : 'y'; d = !g.axis ? 0 : (g.axis === 'x' ? dx : dy) / p.travel; if (!g.axis) return; }
  else d = (p.move === 'any' ? dx + dy : dy) / p.travel;
  const fresh = Math.hypot(dx, dy) / dt, keep = p.calm ? Math.exp(-dt / (150 * p.calm)) : 0; g.px = g.px * keep + fresh * (1 - keep); // the speed of the hand, evened out if asked
  d *= rate(p, g.px); if (g.name === 'own' || g.name.startsWith('c-')) dot(g.px);
  if (e.shiftKey || down.size > 1) d *= .2; // Shift, or a second finger anywhere, is extra fine
  g.x = e.clientX; g.y = e.clientY; g.t = now; if (!d) return; g.moved = true; g.speed = g.speed * .6 + d / dt * 1000 * .4; const was = g.to(); g.raw = clamp(g.raw + d); if (p.notch > 1 && g.to() !== was) click();
});
let last = 0;
function run(now) {
  if (!g) { last = 0; return; } const dt = last ? Math.min(.04, (now - last) / 1000) : .016; last = now; const p = g.p;
  if (!g.held && g.speed) { const was = g.to(); g.raw = clamp(g.raw + g.speed * dt); g.speed *= Math.exp(-dt * (9 - 7.4 * p.glide)); if (Math.abs(g.speed) < .015 || g.raw === 0 || g.raw === 1) g.speed = 0; if (p.notch > 1 && g.to() !== was) click(); }
  const to = g.to(); if (!p.weight) g.n = to; else { const w = 70 - 60 * Math.sqrt(p.weight); for (let i = 0; i < 4; i++) { g.v += (w * w * (to - g.n) - 2 * w * g.v) * dt / 4; g.n += g.v * dt / 4; } if (Math.abs(to - g.n) < .001 && Math.abs(g.v) < .01) { g.n = to; g.v = 0; } }
  if (g.moved) set(clamp(g.n)); if (!g.held && !g.speed && g.n === to) { rest(); last = 0; return; } requestAnimationFrame(run);
}
/* ---------- aim game: a mark to reach. The time runs from the first touch until you let go on the mark ---------- */
let aiming = false, from = 0;
function landed(o) {
  if (!aiming) return; from ||= o.t1; if (Math.abs(val - mark) > .02) return say('Not quite. The light mark is the target.');
  const a = ((S.aim[o.name] ??= {})[hand] ??= { n: 0, ms: 0 }), ms = performance.now() - from; a.n++; a.ms += ms; from = 0; say(`Hit in ${(ms / 1000).toFixed(1)} s. Next mark, on any knob.`);
  const k = o.el.closest('.k'); k.classList.add('hit'); setTimeout(() => k.classList.remove('hit'), 250); let m; do m = .08 + Math.random() * .84; while (Math.abs(m - mark) < .2); mark = m; paint(); panel(); save();
}
$('#aim').onclick = () => { aiming = !aiming; from = 0; document.body.classList.toggle('aim', aiming); $('#aim').setAttribute('aria-pressed', aiming); if (Math.abs(val - mark) < .1) mark = val > .5 ? .2 : .8; paint(); say(aiming ? 'Turn any knob to the light mark and let go.' : ''); };

/* ---------- buttons and keys ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const { vote, id, tune, param, move, shape } = b.dataset;
  if (vote) { const v = S.votes[id] ??= {}; v[hand] === vote ? delete v[hand] : v[hand] = vote; }
  else if (b.id === 'studio') S.own = { ...FULL, travel: 480, weight: .5, fine: 5, far: 1.3, pop: 1 };
  else if (tune) { S.own = spec(tune); $('#own').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'center' }); }
  else if (param) { rest(); S.param = param; val = song.sound.bass[param]; paint(); } else if (move) S.own.move = move; else if (shape) S.own.shape = shape; else if (b.id === 'i-pop') S.own.pop = S.own.pop ? 0 : 1; else return;
  panel(); save();
});
document.addEventListener('input', e => { const k = e.target.dataset.k; if (k) { const v = DIALS.find(d => d[0] === k)[2][0](+e.target.value); S.own[k] = k === 'notch' ? Math.round(v) : Math.round(v * 1000) / 1000; panel(); save(); } if (e.target.id === 'note') { S.note = e.target.value; save(); } });
document.addEventListener('keydown', e => { const d = e.target.closest('.dial'), s = { ArrowUp: .01, ArrowRight: .01, ArrowDown: -.01, ArrowLeft: -.01, PageUp: .1, PageDown: -.1 }[e.key]; if (d && s) { e.preventDefault(); rest(); set(clamp(Math.round((val + s) * 100) / 100)); } });
paint(); panel();
}
