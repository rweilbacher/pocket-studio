/* Sound workshop: the page. `now` is the recipe you are working on. sound.js turns it into samples, this file plays and draws them. */
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KEY = 'sound-workshop', COL = ['#ff5a36', '#ffc21a', '#6b97ff'], STUDIO = 'https://claude.ai/artifact/HoE7Jsfc6ex44uGgMGLt4Z', NOTES = [0, 3, 5, 7, 10, 12, 15, 17], calm = matchMedia('(prefers-reduced-motion:reduce)');
let now, kept = {}, id = '', from = 'Kick', cur = 0, past = [], future = []; // `id` is set while you work on a sound you kept, `from` names the start it came from
const start = n => { const s = STARTS.find(q => q.name === n) || STARTS[0]; return Workshop.clean(s); };
const okKept = k => k && typeof k.id === 'string' && k.recipe && typeof k.recipe === 'object';

/* ---------- saving: this browser at once, then the account ---------- */
let col = null, cloud = {}, saveT;
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k of Object.values(d.kept || {})) if (k?.del || okKept(k)) kept[k.id] = k; if (d.now) { now = Workshop.clean(d.now); id = kept[d.id] && !kept[d.id].del ? d.id : ''; from = String(d.from || ''); } } catch { }
  if (!now?.layers.length) { now = start('Kick'); from = 'Kick'; id = ''; }
}
function store() { clearTimeout(saveT); saveT = setTimeout(flush, 300); }
function flush() { clearTimeout(saveT); try { localStorage.setItem(KEY, JSON.stringify({ now, id, from, kept })); } catch { } }
addEventListener('pagehide', flush); addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
let pushing = false;
async function push() {
  if (!col || pushing) return; pushing = true;
  try { for (const k of Object.values(kept)) if (k.t > (cloud[k.id] ?? 0)) { const t = k.t; await col.doc(k.id).set(k.del ? { t, del: true } : { t, json: JSON.stringify(k.recipe) }); cloud[k.id] = t; } } catch (e) { console.warn('save', e?.code); } pushing = false;
}
async function connect() {
  try {
    const [db, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]), me = await user?.id(); if (!db || !me) return;
    const c = db.collection('data/users/' + me);
    c.onSnapshot(q => {
      let changed = false;
      for (const d of q.docs) { const v = d.data(); cloud[d.id] = Math.max(cloud[d.id] || 0, v.t || 0); if (kept[d.id]?.t >= v.t) continue; try { kept[d.id] = v.del ? { id: d.id, t: v.t, del: true } : { id: d.id, t: v.t, recipe: Workshop.clean(JSON.parse(v.json)) }; changed = true; } catch { } }
      if (!q.metadata.fromCache) { col = c; push(); } if (changed) { if (kept[id]?.del) id = ''; store(); paintStarts(); }
    }, e => { console.warn('db', e?.code); col = null; });
  } catch (e) { console.warn('db', e); }
}

/* ---------- changing the sound, with undo ---------- */
const get = p => { const [i, k] = p.split('.'); return k ? now.layers[i][k] : now[i]; }, put = (p, v) => { const [i, k] = p.split('.'); if (k) now.layers[i][k] = v; else now[i] = v; };
const snap = () => JSON.stringify({ now, id, from });
const mark = () => { past.push(snap()); if (past.length > 100) past.shift(); future = []; };
function change(fn, say) { settle(); mark(); fn(); paint(); make(); hear(); store(); if (say) hint(say); }
function travel(a, b) { settle(); if (!a.length) return; b.push(snap()); ({ now, id, from } = JSON.parse(a.pop())); if (!kept[id] || kept[id].del) id = ''; paint(); make(); hear(); store(); }
function open(recipe, k, f) { settle(); mark(); now = Workshop.clean(recipe); id = k; from = f; cur = 0; said = 'Turn a knob by moving up or down. It is explained here.'; paint(); make(); hear(); store(); }

/* ---------- playing ---------- */
const RATE = 32000; let ctx, out, voice, buf, dur = 1, looping = false, loopT, begun = 0, played = 1;
function audio() {
  if (!ctx) { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { } ctx = new AudioContext(); out = new DynamicsCompressorNode(ctx, { threshold: -6, ratio: 8, attack: .002, release: .1 }); out.connect(ctx.destination); }
  if (ctx.state !== 'running') ctx.resume();
}
const toBuf = f => { const b = new AudioBuffer({ length: f.length, sampleRate: RATE, numberOfChannels: 1 }); b.copyToChannel(f, 0); return b; };
function sound(b, rate = 1, alone = true) {
  audio(); const t = ctx.currentTime; if (alone && voice) { voice.g.gain.setTargetAtTime(0, t, .006); voice.s.stop(t + .05); }
  const s = new AudioBufferSourceNode(ctx, { buffer: b, playbackRate: rate }), g = new GainNode(ctx, { gain: 1.1 }); s.connect(g).connect(out); s.start(t); const v = { s, g }; if (alone) voice = v; s.onended = () => { g.disconnect(); if (voice === v) voice = null; }; begun = performance.now(); played = rate; requestAnimationFrame(run); return v;
}
let woken = false; // browsers stay silent until the first tap
addEventListener('pointerdown', () => { woken = true; }, true); addEventListener('keydown', () => { woken = true; }, true);
function hear() { if (!woken || looping) return; sound(buf); }
function loop() { clearTimeout(loopT); if (!looping) { if (voice) { voice.g.gain.setTargetAtTime(0, ctx.currentTime, .03); voice.s.stop(ctx.currentTime + .2); } return; } sound(buf); loopT = setTimeout(loop, clamp(dur * 1000, 550, 3000)); }
function run() { const t = (performance.now() - begun) / 1000 * played, h = $('#head'); if (t > dur) { h.style.opacity = 0; return; } h.style.opacity = .8; h.style.left = t / span * $('#pic canvas').clientWidth + 'px'; clearTimeout(run.t); run.t = setTimeout(() => requestAnimationFrame(run), 16); }

/* ---------- making the samples and the picture ---------- */
let span = 1, due = false, cost = 0, last = 0;
function make() {
  due = false; const t = performance.now(), m = Workshop.mix(now, RATE, true); buf = toBuf(m.out); dur = m.out.length / RATE; draw(m); last = performance.now(); cost = last - t;
}
function soon() { if (due) return; due = true; setTimeout(() => requestAnimationFrame(() => { if (due) make(); }), Math.max(0, cost * 1.5 - (performance.now() - last))); } // while a knob turns, never spend all the time on this
const N = 1024, HANN = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N)), REV = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let k = 0; k < 10; k++) r |= (i >> k & 1) << (9 - k); return r; }), COS = Float32Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), SIN = Float32Array.from({ length: N / 2 }, (_, i) => Math.sin(2 * Math.PI * i / N)), re = new Float32Array(N), im = new Float32Array(N);
/* how strong each height is around one moment */
function heights(d, mid, rows, to) {
  let any = 0; for (let i = 0; i < N; i++) { const v = (d[mid - N / 2 + i] || 0) * HANN[i]; any += v * v; re[REV[i]] = v; } if (any < 1e-6) return to.fill(0); im.fill(0);
  for (let s = 2; s <= N; s *= 2) { const h = s / 2, q = N / s; for (let i = 0; i < N; i += s) for (let k = 0; k < h; k++) { const c = COS[k * q], z = SIN[k * q], a = i + k, b = a + h, x = re[b] * c + im[b] * z, y = im[b] * c - re[b] * z; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
  for (let j = 0; j < to.length; j++) { const a = rows[j], b = rows[j + 1]; let p = 0; if (b - a < 1.5) { const k = Math.floor((a + b) / 2), f = (a + b) / 2 - k; p = Math.hypot(re[k], im[k]) * (1 - f) + Math.hypot(re[k + 1], im[k + 1]) * f; } else for (let k = Math.round(a); k < b; k++) p = Math.max(p, Math.hypot(re[k], im[k])); to[j] = p / N * 4; }
}
function draw({ out: all, each }) {
  const c = $('#pic canvas'), w = c.clientWidth, h = c.clientHeight, q = Math.min(2, devicePixelRatio || 1), x = c.getContext('2d'); if (!w) return; if (c.width !== Math.round(w * q) || c.height !== Math.round(h * q)) { c.width = w * q; c.height = h * q; }
  x.setTransform(q, 0, 0, q, 0, 0); x.clearRect(0, 0, w, h); span = [.25, .5, 1, 2, 3, 4, 6].find(s => s >= dur) || 6; $('#end').textContent = span + (span === 1 ? ' second' : ' seconds');
  const J = Math.floor(h / 7), I = Math.floor(w / 6), rows = Array.from({ length: J + 1 }, (_, j) => 40 * 350 ** (j / J) / RATE * N), sum = new Float32Array(J), parts = each.map(() => new Float32Array(J)), cw = w / I, ch = h / J;
  for (let i = 0; i < I; i++) {
    const m = Math.round((i + .5) / I * span * RATE); if (m > all.length) break; heights(all, m, rows, sum); each.forEach((e, k) => heights(e, m, rows, parts[k]));
    for (let j = 0; j < J; j++) { const v = clamp(1 + 20 * Math.log10(sum[j] + 1e-7) / 54); if (v < .06) continue; let k = 0; for (let p = 1; p < parts.length; p++) if (parts[p][j] > parts[k][j]) k = p; x.fillStyle = parts[k]?.[j] > sum[j] * .12 ? COL[k] : '#fff1e2'; const a = v * (cw - 1), b = v * (ch - 1); x.fillRect((i + .5) * cw - a / 2, h - (j + .5) * ch - b / 2, a, b); }
  }
}

/* ---------- the screen ---------- */
const ms = s => s < .9995 ? Math.round(s * 1000) + ' ms' : s.toFixed(1) + ' s', pct = v => Math.round(v * 100) + '%';
const FMT = { pitch: v => v > 0 ? '+' + v : v < 0 ? '−' + -v : '0', bend: v => Math.abs(v) < .005 ? 'Off' : (v > 0 ? 'Falls ' : 'Rises ') + Math.round(Math.abs(v) * 36), tone: v => Math.abs(v - .5) < .005 ? 'Open' : v < .5 ? 'Dark ' + Math.round((.5 - v) * 200) : 'Thin ' + Math.round((v - .5) * 200), a: v => ms(Workshop.attack(v)), len: v => ms(Workshop.length(v)) };
const kind = p => p.split('.').pop(), norm = (p, v) => ({ pitch: (v + 24) / 48, bend: (v + 1) / 2 })[kind(p)] ?? v, back = (p, n) => ({ pitch: Math.round(n * 48 - 24), bend: Math.round(n * 200 - 100) / 100 })[kind(p)] ?? Math.round(n * 1000) / 1000;
const text = p => (FMT[kind(p)] || pct)(get(p)), MIDDLE = ['pitch', 'bend', 'tone'], ALLK = Object.fromEntries([...GROUPS.flatMap(g => g[1]), ...WHOLE].map(k => [k[0], k]));
const ring = (p, n) => { const z = MIDDLE.includes(kind(p)) ? .5 : 0; return [Math.min(n, z), Math.max(n, z)]; };
function knob(p) { const [, label] = ALLK[kind(p)], n = norm(p, get(p)), [a, b] = ring(p, n); return `<label class="sl" data-path="${p}" style="--n:${n};--lo:${a};--up:${b}"><i><b></b></i><span>${label}</span><output>${text(p)}</output><input id="k-${p.replace('.', '-')}" type="range" min="0" max="1" step="${kind(p) === 'pitch' ? 1 / 48 : .01}" value="${n}" aria-valuetext="${text(p)}"></label>`; }
let said = 'Turn a knob by moving up or down. It is explained here.';
function paintStarts() {
  const mine = Object.values(kept).filter(k => !k.del).sort((a, b) => a.t0 - b.t0 || a.t - b.t);
  $('#starts').innerHTML = STARTS.map(s => `<button data-act="start" data-v="${s.name}" aria-pressed="${!id && from === s.name}">${s.name}</button>`).join('') + mine.map(k => `<button class="own" data-act="mine" data-v="${esc(k.id)}" aria-pressed="${id === k.id}">${esc(k.recipe.name)}</button>`).join('') + '<button data-act="surprise">Surprise me</button>';
  $('#del').hidden = !id;
}
function paint() {
  paintStarts(); const l = now.layers[cur] || now.layers[cur = 0], S = !id && STARTS.find(s => s.name === from);
  $('#layers').innerHTML = now.layers.map((q, i) => `<div class="lay${i === cur ? ' cur' : ''}${q.on ? '' : ' off'}" style="--k:${COL[i]}"><button data-act="layer" data-v="${i}" aria-pressed="${i === cur}">${SRC[q.src][0]}</button><button class="sw" data-act="on" data-v="${i}" aria-label="Turn layer ${i + 1} ${q.on ? 'off' : 'on'}">${q.on ? 'On' : 'Off'}</button></div>`).join('');
  const P = $('#panel'); P.style.setProperty('--k', COL[cur]); P.className = l.on ? '' : 'off';
  P.innerHTML = `<div class="srcs">${Object.entries(SRC).map(([k, s]) => `<button data-act="src" data-v="${k}" aria-pressed="${l.src === k}"><svg viewBox="0 0 34 16" aria-hidden="true"><path d="${s[2]}"/></svg>${s[0]}</button>`).join('')}</div><div class="dim"><div class="sls">${GROUPS.flatMap(g => g[1]).map(k => knob(cur + '.' + k[0])).join('')}</div></div><div class="row"><button data-act="only">Hear only this layer</button><p id="hint" role="status">${esc(said)}</p></div>`;
  $('#whole').innerHTML = WHOLE.map(k => knob(k[0])).join('');
  $('#story').innerHTML = S ? `<h2>Why it sounds like ${S.name === 'Empty' ? 'this' : (/^[aeiou]/i.test(S.name) ? 'an ' : S.name === 'Sea' ? 'the ' : 'a ') + S.name.toLowerCase()}</h2><p>${S.about}</p><div class="try">${S.tries.map((t, i) => `<div><button data-act="try" data-v="${i}">${t[0]}</button><span>${t[2]}</span></div>`).join('')}</div>` : `<h2>Your own sound</h2><p>Turn off one layer at a time and listen to what goes missing. If you miss nothing, leave it off. Simple sounds are easier to use in a song.</p>`;
  if (document.activeElement !== $('#name')) $('#name').value = now.name; tools();
}
function tools() { $('#undo').disabled = !past.length; $('#redo').disabled = !future.length; $('#before').disabled = !past.length; }
function hint(m) { said = m; $('#hint').textContent = m; }
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

/* ---------- knobs: the same feel as in Pocket studio, as tuned by hand on an iPad ----------
   Up and down only. A slow hand moves them finely, a fast one far. They follow like something with weight. */
const KNOB = { travel: 480, slow: .2, fast: 1.3, full: .9, spring: 27.6 };
let g = null; // the knob in your hand
function setK(el, n) { const p = el.dataset.path, v = back(p, clamp(n)); if (v === get(p)) return; put(p, v); const m = norm(p, v), [a, b] = ring(p, m), i = el.querySelector('input'); el.style.setProperty('--n', m); el.style.setProperty('--lo', a); el.style.setProperty('--up', b); el.querySelector('output').textContent = text(p); i.value = m; i.setAttribute('aria-valuetext', text(p)); fade(el); soon(); }
function glide(t) {
  if (!g) return; const dt = Math.min(.04, g.last ? (t - g.last) / 1000 : .016), w = KNOB.spring; g.last = t;
  if (calm.matches) { g.n = g.to; g.v = 0; } else for (let k = 0; k < 4; k++) { g.v += (w * w * (g.to - g.n) - 2 * w * g.v) * dt / 4; g.n += g.v * dt / 4; }
  if (Math.abs(g.to - g.n) < .0015 && Math.abs(g.v) < .02) { g.n = g.to; if (!g.held) return settle(); } setK(g.el, g.n); requestAnimationFrame(glide);
}
function settle() { const q = g; g = null; if (!q) return; $('#fader')?.remove(); q.el.classList.remove('held'); if (!q.moved) return; setK(q.el, q.to); if (snap() === past.at(-1)) past.pop(); tools(); if (due) make(); hear(); store(); }
function fader(el) { const f = document.createElement('div'); f.id = 'fader'; f.innerHTML = '<i></i><b></b><output></output>'; document.body.append(f); const q = el.querySelector('i').getBoundingClientRect(), right = q.right + 92 < innerWidth; f.style.left = (right ? q.right + 18 : Math.max(8, q.left - 82)) + 'px'; f.style.top = clamp(q.top + q.height / 2 - 120, 50, Math.max(50, innerHeight - 250)) + 'px'; fade(el); }
function fade(el) { const f = $('#fader'); if (!f || g?.el !== el) return; f.style.setProperty('--n', el.style.getPropertyValue('--n')); f.lastChild.textContent = el.querySelector('output').textContent; }
document.addEventListener('pointerdown', e => {
  const key = e.target.closest('#keys button'); if (key) { e.preventDefault(); return hit(+key.dataset.v); }
  const i = e.target.closest('.sl i'); if (!i || e.button || g?.held) return; settle(); const el = i.parentElement, p = el.dataset.path, n = norm(p, get(p)); e.preventDefault(); i.setPointerCapture(e.pointerId);
  g = { el, id: e.pointerId, held: true, y: e.clientY, t: e.timeStamp, sp: 0, raw: n, to: n, n, v: 0 }; hint(ALLK[kind(p)][2]); if (e.pointerType !== 'mouse') fader(el);
});
document.addEventListener('pointermove', e => {
  if (!g?.held || g.id !== e.pointerId) return; const d = g.y - e.clientY, dt = Math.max(1, e.timeStamp - g.t); if (!d) return; g.y = e.clientY; g.t = e.timeStamp; g.sp += (Math.abs(d) / dt - g.sp) * Math.min(1, dt / 40);
  if (!g.moved) { g.moved = true; mark(); g.el.classList.add('held'); requestAnimationFrame(glide); }
  g.raw = clamp(g.raw + d / KNOB.travel * (KNOB.slow + (KNOB.fast - KNOB.slow) * Math.min(1, g.sp / KNOB.full))); g.to = MIDDLE.includes(kind(g.el.dataset.path)) && Math.abs(g.raw - .5) < .008 ? .5 : g.raw; // a small notch at the middle
});
for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, e => { if (g?.held && g.id === e.pointerId) { g.held = false; if (!g.moved) settle(); else $('#fader')?.remove(); } });
document.addEventListener('dblclick', e => { const el = e.target.closest('.sl'), p = el?.dataset.path; if (p && MIDDLE.includes(kind(p))) { settle(); mark(); setK(el, .5); make(); hear(); tools(); store(); } });
let turnedAt = 0, turned = null;
$('.right').addEventListener('input', e => { const el = e.target.closest('.sl'); if (!el) return; const t = performance.now(); if (turned !== el || t - turnedAt > 900) mark(); turned = el; turnedAt = t; setK(el, +e.target.value); hint(ALLK[kind(el.dataset.path)][2]); tools(); store(); clearTimeout(turned.t); turned.t = setTimeout(() => { if (due) make(); hear(); }, 180); });

/* ---------- playing it like an instrument ---------- */
$('#keys').innerHTML = NOTES.map((n, i) => `<button data-v="${i}" aria-label="Note ${i + 1}">${i + 1}</button>`).join('');
function hit(i) { woken = true; const b = $$('#keys button')[i]; if (due) make(); sound(buf, 2 ** (NOTES[i] / 12), false); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 140); }
$('#keys').addEventListener('click', e => { if (!e.detail && e.target.dataset.v) hit(+e.target.dataset.v); }); // from a keyboard or a screen reader
document.addEventListener('keydown', e => {
  if (e.target.id === 'name') { if (e.key === 'Enter') ACT.keep(); return; } if ($('#dlg').open) return;
  if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) { e.preventDefault(); return e.key.toLowerCase() === 'y' || e.shiftKey ? ACT.redo() : ACT.undo(); }
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; if (/^[1-8]$/.test(e.key)) hit(+e.key - 1); else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); ACT.play(); }
});

/* ---------- keeping and sending ---------- */
const free = n => { const has = new Set(Object.values(kept).filter(k => !k.del).map(k => k.recipe.name).concat(STARTS.map(s => s.name))); if (!has.has(n)) return n; let i = 2; const b = n.slice(0, 20).replace(/ \d+$/, ''); while (has.has(b + ' ' + i)) i++; return b + ' ' + i; };
function keep() { // the same name means the same sound. A new name makes a new one
  settle(); const name = $('#name').value.trim().slice(0, 24) || 'Sound', same = id && kept[id]?.recipe.name === name; if (!same) id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  now.name = same ? name : free(name); $('#name').blur(); const t = Date.now(); kept[id] = { id, t, t0: kept[id]?.t0 || t, recipe: JSON.parse(JSON.stringify(now)) }; $('#name').value = now.name; flush(); push(); paint(); return same;
}
function wav() {
  const R = 44100, f = Workshop.render(now, R), u = new Uint8Array(44 + f.length * 2), v = new DataView(u.buffer), w = (o, s) => [...s].forEach((c, i) => { u[o + i] = c.charCodeAt(0); });
  w(0, 'RIFF'); v.setUint32(4, 36 + f.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, R, true); v.setUint32(28, R * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, f.length * 2, true); f.forEach((s, i) => v.setInt16(44 + i * 2, clamp(s, -1, 1) * 32767, true)); return new Blob([u], { type: 'audio/wav' });
}
async function saveWav() {
  const filename = (now.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'sound') + '.wav', data = wav(), say = m => { const e = $('#saymsg'); if (e) e.textContent = m; };
  if (!window.claude?.use) { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); return; }
  const d = await window.claude.use('downloads'); if (!d) return say('Files cannot be saved in this view. Open the workshop in a browser.');
  try { await d.save({ filename, data }); say('Saved.'); } catch (e) { say(e?.code === 'declined' ? 'Not saved. Press the button to try again.' : 'That did not save. Try again, or open the workshop in a browser.'); }
}
/* When Pocket studio opens this page inside itself, sounds go straight over as a small message.
   The studio passes { from: 'pocket-studio', target: 'the kick', kind: 'drum' or 'note' }, plus { id, recipe } to change a sound that it already has. It answers with { got: id } */
let host = null, loaded = '', sent = '', sentT;
const message = () => ({ type: 'workshop-sound', v: 1, id, name: now.name, recipe: Workshop.clean(now) });
function met(v) {
  if (v?.from !== 'pocket-studio') return; $('#send').textContent = v.target ? `Use it for ${String(v.target).slice(0, 24)}` : 'Send to studio';
  if (sent && v.got === sent) { clearTimeout(sentT); sent = ''; toast('It is in the studio'); }
  const k = String(v.id ?? '').slice(0, 40); if (!v.recipe || !k || k === loaded) return; loaded = k; const c = Workshop.clean(v.recipe); if (!c.layers.length) return;
  if (!kept[k] || kept[k].del) { const t = Date.now(); kept[k] = { id: k, t, t0: t, recipe: c }; push(); } open(c, k, '');
}
async function meet() { try { const e = await window.claude?.use?.('embed'); if (!e) return; const see = v => { if (v?.from === 'pocket-studio') host = e; met(v); }; see(e.input?.()); e.onInput?.(see); } catch (e) { console.warn('embed', e); } }
function send() {
  if (!host) return sendDialog(); sent = id; clearTimeout(sentT); sentT = setTimeout(() => { sent = ''; sendDialog(); }, 6000);
  try { host.emit(message()); toast('Sending it over'); } catch (e) { console.warn(e); clearTimeout(sentT); sendDialog(); }
}
function sendDialog() {
  const link = `<a href="${STUDIO}" target="_blank" rel="noopener">Pocket studio</a>`;
  $('#dlg').innerHTML = `<h2>Take it to the studio</h2><p>${esc(now.name)} is kept here. To use it in a song:</p><ol><li>Press Copy for the studio.</li><li>Open ${link} and go to a drum, the bass, the chords or a melody.</li><li>Press Use your own sound, and paste into the field Paste a sound from the workshop.</li></ol><div class="row"><button data-act="copy">Copy for the studio</button><button data-act="wav">Save as a file</button><button data-act="close">Close</button></div><p style="margin:12px 0 0">Or start in the studio: Make one in the workshop, in that same window, opens this page there and sends sounds straight in.</p><p id="saymsg" role="status" style="margin:10px 0 0"></p>`; if (!$('#dlg').open) $('#dlg').showModal();
}

const ACT = {
  undo() { travel(past, future); }, redo() { travel(future, past); },
  play() { if (looping) { ACT.loop(); return; } if (due) make(); sound(buf); }, loop() { looping = !looping; $('#loop').setAttribute('aria-pressed', looping); loop(); },
  before() { const p = past.at(-1); if (p) { if (looping) ACT.loop(); const f = Workshop.mix(JSON.parse(p).now, RATE); sound(toBuf(f)); } },
  start(v) { open(start(v), '', v); }, mine(v) { const k = kept[v]; if (k && !k.del) open(k.recipe, v, ''); },
  layer(v) { settle(); cur = +v; paint(); }, on(v) { change(() => { now.layers[v].on = !now.layers[v].on; cur = +v; }); },
  src(v) { change(() => { now.layers[cur].src = v; now.layers[cur].on = true; }, SRC[v][1]); },
  only() { settle(); if (looping) ACT.loop(); sound(toBuf(Workshop.mix({ ...now, layers: now.layers.map((l, i) => ({ ...l, on: i === cur })) }, RATE))); },
  try(v) { const S = STARTS.find(s => s.name === from), t = S.tries[v], name = now.name; change(() => { now = start(from); now.name = name; for (const p in t[1]) put(p, t[1][p]); cur = Math.min(2, parseInt(Object.keys(t[1])[0]) || 0); }, t[2] + ' Undo takes it back.'); },
  surprise() { change(() => { const on = now.layers.flatMap((l, i) => l.on ? [i] : []), ks = ['pitch', 'bend', 'thick', 'tone', 'pluck', 'a', 'len', 'level']; for (let k = 0; k < 3; k++) { const i = on[Math.random() * on.length | 0] ?? 0, key = ks[Math.random() * ks.length | 0], p = i + '.' + key, n = clamp(norm(p, get(p)) + (Math.random() - .5) * .7, key === 'level' ? .35 : key === 'len' ? .1 : 0, key === 'a' ? .6 : 1); put(p, key === 'pitch' ? [-24, -12, -5, 0, 7, 12, 19, 24][Math.random() * 8 | 0] : back(p, n)); if (!k) cur = i; } const w = WHOLE[Math.random() * 4 | 0][0]; put(w, back(w, Math.random() * .7)); if (Math.random() < .35) now.layers[cur].src = Workshop.SOURCES[Math.random() * 6 | 0]; }, 'A few knobs jumped by chance. Press it again to go further, or Undo to go back.'); },
  keep() { const same = keep(); toast(same ? `${now.name} is updated` : `${now.name} is kept, and is in the row at the top`); }, send() { keep(); send(); }, wav: saveWav, async copy() { try { await navigator.clipboard.writeText(JSON.stringify(message())); $('#saymsg').textContent = 'Copied. Now paste it in the studio.'; } catch { $('#saymsg').textContent = 'Copying did not work here. Save it as a file instead.'; } }, close() { $('#dlg').close(); },
  del(_, b) { if (b.dataset.sure !== id) { b.dataset.sure = id; b.textContent = 'Really delete?'; setTimeout(() => { b.textContent = 'Delete'; delete b.dataset.sure; }, 3000); return; } kept[id] = { id, t: Date.now(), del: true }; id = ''; b.textContent = 'Delete'; delete b.dataset.sure; flush(); push(); paint(); toast('Deleted'); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act]?.(b.dataset.v, b); });
$('#name').addEventListener('input', e => { now.name = e.target.value.slice(0, 24); store(); });
load(); paint(); make(); const ro = new ResizeObserver(() => { if (!g) make(); }); ro.observe($('#pic')); connect(); meet();
}
