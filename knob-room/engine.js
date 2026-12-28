/* Pocket studio: sound engine and music theory.
   Everything here works on any AudioContext, live or offline (the MP3 export uses the same code). */
const TRACKS = ['drums', 'bass', 'chords', 'lead'];
const SYNTHS = ['bass', 'chords', 'lead'];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* ---------- theory ---------- */
const TONICS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const SCALES = {
  minor: { name: 'Minor', mood: 'moody', s: [0, 2, 3, 5, 7, 8, 10] },
  major: { name: 'Major', mood: 'bright', s: [0, 2, 4, 5, 7, 9, 11] },
  dorian: { name: 'Dorian', mood: 'cool, soulful', s: [0, 2, 3, 5, 7, 9, 10] },
  mixolydian: { name: 'Mixolydian', mood: 'loose, bluesy', s: [0, 2, 4, 5, 7, 9, 10] },
  phrygian: { name: 'Phrygian', mood: 'dark, tense', s: [0, 1, 3, 5, 7, 8, 10] }
};
const LETTERS = 'CDEFGAB', LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const scaleOf = song => (SCALES[song.scale] || SCALES.minor).s;
const semis = (song, deg) => { const s = scaleOf(song), o = Math.floor(deg / 7); return s[deg - o * 7] + o * 12; };
function noteName(song, deg) {
  const d = ((deg % 7) + 7) % 7, li = (LETTERS.indexOf(TONICS[song.key][0]) + d) % 7;
  let diff = (((song.key + scaleOf(song)[d]) % 12) - LETTER_PC[li] + 18) % 12 - 6;
  return LETTERS[li] + (diff > 0 ? '♯'.repeat(diff) : '♭'.repeat(-diff));
}
/* chord numbers: 1 to 7 = built on that note of the scale, 0 = keep holding, 9 = silence */
function chordInfo(song, n, color = 3) {
  const r = n - 1, iv = k => semis(song, r + k) - semis(song, r);
  const t = iv(2), f = iv(4), s = iv(6), n9 = iv(8);
  const q = f === 6 ? 'dim' : t === 3 ? 'm' : '';
  let name = noteName(song, r), ivs = [0, t, f];
  const nine = color >= 9 && n9 === 14; // a flat ninth sounds sour, so leave it out
  if (color >= 7) { ivs.push(s); if (nine) ivs.push(14); }
  if (color < 7) name += q;
  else if (q === 'dim') name += 'm7♭5';
  else name += (q === 'm' ? 'm' : s === 11 ? 'maj' : '') + (nine ? '9' : '7');
  const R = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][r];
  return { name, roman: (t === 3 ? R.toLowerCase() : R) + (q === 'dim' ? '°' : ''), root: semis(song, r), ivs, degs: [r, r + 2, r + 4].map(x => x % 7) };
}
/* Every chord is folded into the same octave and a bit, so neighbours share notes and glide */
function chordMidi(song, n, color) {
  const c = chordInfo(song, n, color), lo = 54, set = c.ivs.map(i => lo + (((song.key + c.root + i - lo) % 12) + 12) % 12);
  return [...new Set(set)].sort((a, b) => a - b);
}
function chordAt(sec, bar, step) {
  const sl = sec.chords.slots; let i = (bar % 4) * 2 + (step >= 8 ? 1 : 0);
  for (; i >= 0; i--) if (sl[i]) return { n: sl[i] === 9 ? 0 : sl[i], at: i };
  return { n: 0, at: 0 };
}
function melodicMidi(song, tr, deg, sec, bar, step) {
  if (tr === 'bass') {
    if (sec.bass.follow) { const c = chordAt(sec, bar, step).n; if (c) deg += c > 4 ? c - 8 : c - 1; }
    let m = 36 + (song.key > 7 ? song.key - 12 : song.key) + semis(song, deg);
    return m < 28 ? m + 12 : m;
  }
  return 60 + (song.key > 7 ? song.key - 12 : song.key) + semis(song, deg);
}
const mtof = m => 440 * 2 ** ((m - 69) / 12);

/* ---------- parameter curves ---------- */
const cutHz = v => 60 * 2 ** (v * 7.6);
const atk = v => .002 + v * v * 1.6, dcy = v => .04 + v * v * 2.4, rel = v => .02 + v * v * 3;
const lfoHz = v => .1 * 2 ** (v * 6.6);

/* ---------- drums ---------- */
const DRUMS = ['Kick', 'Snare', 'Clap', 'Hat', 'Open hat', 'Rim'];
const KITS = {
  punch: { name: 'Punch', about: 'tight and clubby, after the Roland TR-909', kick: [170, 50, .035, .32, .5], snare: [200, .11, .17, 1800], hat: [7500, .045, .32], clap: 1300, grit: .25 },
  deep: { name: 'Deep', about: 'long and round, after the Roland TR-808', kick: [110, 43, .05, .75, .15], snare: [175, .16, .14, 1200], hat: [8200, .035, .4], clap: 1050, grit: .12 },
  dusty: { name: 'Dusty', about: 'soft and worn, like a sampled old record', kick: [135, 55, .045, .24, .3], snare: [185, .1, .2, 900], hat: [5200, .04, .22], clap: 900, grit: .5 }
};

/* ---------- buffers shared by every rig ---------- */
const bufCache = new Map();
function buffers(ctx) {
  const sr = ctx.sampleRate; if (bufCache.has(sr)) return bufCache.get(sr);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  const mk = (ch, sec) => new AudioBuffer({ numberOfChannels: ch, length: Math.ceil(sec * sr), sampleRate: sr });
  const noise = mk(1, 2), n = noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = rnd();
  const metal = mk(1, 1), m = metal.getChannelData(0), fs = [205.3, 304.4, 369.6, 522.7, 540, 800];
  for (let i = 0; i < m.length; i++) { let v = 0; for (const f of fs) v += ((i * f * 1.9 / sr) % 1) < .5 ? 1 : -1; m[i] = v / 6 * .7 + rnd() * .45; }
  // reverb: a decaying cloud of noise that also gets darker as it fades, like a real room
  const ir = mk(2, 2.6);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let lp = 0, hp = 0, pre = Math.floor(.014 * sr);
    for (let i = pre; i < d.length; i++) {
      const t = (i - pre) / sr, a = .06 + .5 * Math.exp(-t * 2.6); lp += a * (rnd() - lp); hp += .02 * (lp - hp);
      d[i] = (lp - hp) * Math.exp(-t * 2.5) * Math.min(1, t / .006) * (1 + t);
    }
    let e = 0; for (const v of d) e += v * v; const g = 1 / Math.sqrt(e); for (let i = 0; i < d.length; i++) d[i] *= g;
  }
  const curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) curve[i] = Math.tanh((i / 1024 - 1) * 4);
  const soft = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x); soft[i] = Math.sign(x) * (a < .6 ? a : .6 + .36 * Math.tanh((a - .6) / .36)); }
  const out = { noise, metal, ir, curve, soft }; bufCache.set(sr, out); return out;
}

/* ---------- rig: the mixing desk that everything plays through ---------- */
function makeRig(ctx, song, analyse) {
  const B = buffers(ctx), g = (v = 1) => new GainNode(ctx, { gain: v }), rig = { ctx, B, tr: {}, live: new Set(), last: {} };
  const sum = g(.8), comp = new DynamicsCompressorNode(ctx, { threshold: -16, ratio: 2.5, attack: .012, release: .18, knee: 12 });
  const half = g(.5), clip = new WaveShaperNode(ctx, { curve: B.soft, oversample: '2x' });
  rig.out = g(1); sum.connect(comp).connect(half).connect(clip).connect(rig.out).connect(ctx.destination);
  // reverb
  const revIn = g(1), rhp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 220 }), conv = new ConvolverNode(ctx, { buffer: B.ir, disableNormalization: true });
  revIn.connect(rhp).connect(conv).connect(sum);
  // echo that bounces left and right, timed to the tempo
  const dIn = g(1), dl = new DelayNode(ctx, { maxDelayTime: 2 }), dr = new DelayNode(ctx, { maxDelayTime: 2 }), fb = g(.42), tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3200 }), dhp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 250 });
  const pl = new StereoPannerNode(ctx, { pan: -.7 }), pr = new StereoPannerNode(ctx, { pan: .7 });
  dIn.connect(dhp).connect(tone).connect(dl); dl.connect(pl).connect(sum); dl.connect(dr); dr.connect(pr).connect(sum); dr.connect(fb).connect(tone);
  const dw = g(.25); dl.connect(dw).connect(revIn);
  rig.dl = dl; rig.dr = dr;
  for (const t of TRACKS) {
    const s = rig.tr[t] = { in: g(1), dry: g(1), pre: g(1), wet: g(0), sh: new WaveShaperNode(ctx, { curve: B.curve, oversample: '2x' }), low: new BiquadFilterNode(ctx, { type: 'highpass', frequency: 20, Q: 0 }), duck: g(1), vol: g(0), pan: new StereoPannerNode(ctx), echo: g(0), room: g(0) };
    s.in.connect(s.dry).connect(s.low); s.in.connect(s.pre).connect(s.sh).connect(s.wet).connect(s.low);
    s.low.connect(s.duck);
    if (t !== 'drums') {
      s.cho = g(0); const cd = [.011, .017].map((d, i) => { const n = new DelayNode(ctx, { delayTime: d, maxDelayTime: .05 }), l = new OscillatorNode(ctx, { frequency: .55 + i * .27 }), a = g(.0026), p = new StereoPannerNode(ctx, { pan: i ? .8 : -.8 }); l.connect(a).connect(n.delayTime); l.start(); s.cho.connect(n).connect(p).connect(s.duck); return n; });
      s.low.connect(s.cho);
      s.lfo = new OscillatorNode(ctx, { frequency: 1 }); s.lfoAmt = g(0); s.lfo.connect(s.lfoAmt); s.lfo.start();
    }
    s.duck.connect(s.vol).connect(s.pan).connect(sum);
    if (t === 'drums') { s.fx = g(1); s.fx.connect(s.vol2 = g(0)); s.vol2.connect(s.echo); s.vol2.connect(s.room); } else { s.vol.connect(s.echo); s.vol.connect(s.room); }
    s.echo.connect(dIn); s.room.connect(revIn);
    if (analyse) { s.an = new AnalyserNode(ctx, { fftSize: 512 }); s.vol.connect(s.an); }
  }
  if (analyse) { rig.an = new AnalyserNode(ctx, { fftSize: 2048, smoothingTimeConstant: .5 }); rig.out.connect(rig.an); }
  setRig(rig, song, true); return rig;
}
function setRig(rig, song, now) {
  // only touch what really changed: every edit comes through here, most of them while music is playing
  const t = rig.ctx.currentTime, sent = rig.sent ??= new Map(), set = (p, v) => { if (sent.get(p) === v) return; sent.set(p, v); now ? (p.value = v) : p.setTargetAtTime(v, t, .015); };
  const solo = TRACKS.some(k => song.mix[k].solo), e = 60 / song.bpm * .75;
  set(rig.dl.delayTime, Math.min(1.9, e)); set(rig.dr.delayTime, Math.min(1.9, e));
  for (const k of TRACKS) {
    const s = rig.tr[k], m = song.mix[k], snd = song.sound[k], on = !m.mute && (!solo || m.solo), v = on ? m.vol * m.vol * 1.5 : 0;
    set(s.vol.gain, v); if (s.vol2) set(s.vol2.gain, v); set(s.pan.pan, m.pan * 2 - 1);
    set(s.low.frequency, m.low < .01 ? 10 : 30 * 2 ** (m.low * 5)); set(s.echo.gain, m.echo * m.echo * .9); set(s.room.gain, m.room * m.room * 1.3);
    const d = k === 'drums' ? (KITS[snd.kit] || KITS.punch).grit * .8 : snd.drive || 0; set(s.dry.gain, 1 - d * .85); set(s.pre.gain, .25 + d * 1.6); set(s.wet.gain, d ? d * .55 : 0);
    if (s.lfo) { set(s.lfo.frequency, lfoHz(snd.rate)); set(s.lfoAmt.gain, snd.lfo * snd.lfo * 3600); set(s.cho.gain, snd.chorus * .75); }
  }
  if (!now) for (const v of rig.live) { // notes already sounding: shift the filter as a whole, so that its own movement carries on
    const p = song.sound[v.tr], c = clamp(cutHz(p.cut) * v.track, 40, 16000);
    if (c !== v.cut) { v.cut = c; for (const f of v.f) f.detune.setTargetAtTime(1200 * Math.log2(c / v.base), t, .03); } if (p.res !== v.res) { v.res = p.res; v.f[1].Q.setTargetAtTime(p.res * 20, t, .03); }
  }
}

/* ---------- one synth note ---------- */
function playNote(rig, song, tr, midi, t, dur, vel = 1) {
  const { ctx } = rig, p = song.sound[tr], s = rig.tr[tr], f = mtof(midi), A = Math.min(atk(p.a), Math.max(.02, 4)), D = dcy(p.d) / 3, S = p.s, R = rel(p.r), hold = Math.max(dur, .03), end = t + hold, stop = end + R * 1.4 + .05;
  const f1 = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 0 }), f2 = new BiquadFilterNode(ctx, { type: 'lowpass', Q: p.res * 20 }), amp = new GainNode(ctx, { gain: 0 }), nodes = [];
  const track = (f / 220) ** .35, base = clamp(cutHz(p.cut) * track, 40, 16000), peak = clamp(base * 2 ** (p.env * 5), 40, 17000);
  for (const q of [f1, f2]) { q.frequency.setValueAtTime(peak, t); q.frequency.setTargetAtTime(base, t + Math.min(A, .3), dcy(p.fd) / 3); }
  // slide from the previous note when they touch
  const prev = rig.last[tr], slide = p.glide > .02 && prev && prev.end >= t - .03 && prev.t < t ? mtof(prev.midi) / f : 0;
  if (tr !== 'chords') rig.last[tr] = { midi, end, t };
  const mix = new GainNode(ctx, { gain: 1 - p.res * .35 });
  const osc = (type, mul, cents, gain, pan) => {
    const o = new OscillatorNode(ctx, { type, frequency: f * mul, detune: cents }), a = new GainNode(ctx, { gain });
    if (slide) { o.frequency.setValueAtTime(f * mul * slide, t); o.frequency.exponentialRampToValueAtTime(f * mul, t + .02 + p.glide * .25); }
    o.connect(a); if (pan) a.connect(new StereoPannerNode(ctx, { pan })).connect(mix); else a.connect(mix);
    o.start(t); o.stop(stop); nodes.push(o); return o;
  };
  const det = p.detune, sp = det > .02;
  if (p.wave === 'bell') { // FM: one sine shaking another makes bells and electric pianos
    for (const k of sp ? [-1, 1] : [0]) {
      const c = osc('sine', 1, k * det * 12, sp ? .42 : .6, k * .5), add = (ratio, idx, dec) => {
        const m = new OscillatorNode(ctx, { frequency: f * ratio }), i = new GainNode(ctx); i.gain.setValueAtTime(f * ratio * idx * vel, t); i.gain.setTargetAtTime(f * ratio * idx * .12, t, dec);
        m.connect(i).connect(c.frequency); m.start(t); m.stop(stop); nodes.push(m);
      };
      add(1, .9, .35); if (f < 1400) add(7, .22, .06);
    }
  } else {
    const lv = { sine: .62, triangle: .62, sawtooth: .34, square: .27 }[p.wave];
    if (sp) { osc(p.wave, 1, -det * 24, lv * .72, -.6 * det - .15); osc(p.wave, 1, det * 24, lv * .72, .6 * det + .15); if (det > .5) osc(p.wave, 1, 0, lv * .5); }
    else osc(p.wave, 1, 0, lv);
  }
  if (p.sub > .01) osc('sine', .5, 0, p.sub * .6);
  mix.connect(f1).connect(f2).connect(amp).connect(s.in);
  if (p.lfo > .01) { s.lfoAmt.connect(f1.detune); s.lfoAmt.connect(f2.detune); }
  const v = vel * { bass: .75, chords: .34, lead: .55 }[tr] * (p.gain ?? 1), G = amp.gain, top = Math.min(A, hold);
  G.setValueAtTime(0, t); G.linearRampToValueAtTime(v * top / A, t + top);
  if (hold > A) { G.setTargetAtTime(v * S, t + A, D); }
  const at = hold > A ? v * (S + (1 - S) * Math.exp(-(hold - A) / D)) : v * top / A;
  G.setValueAtTime(Math.max(at, 0), end); G.setTargetAtTime(0, end, R / 3.5); G.linearRampToValueAtTime(0, stop);
  const live = { tr, f: [f1, f2], track, base, cut: base, res: p.res }; rig.live.add(live);
  nodes[0].onended = () => { rig.live.delete(live); if (p.lfo > .01 || s.lfoAmt) try { s.lfoAmt.disconnect(f1.detune); s.lfoAmt.disconnect(f2.detune); } catch { } amp.disconnect(); };
}

/* ---------- one drum hit ---------- */
function playDrum(rig, song, row, t, vel = 1) {
  const { ctx, B } = rig, s = rig.tr.drums, D = song.sound.drums, k = KITS[D.kit] || KITS.punch;
  const tune = 2 ** ((D.tune[row] - .5) * 1.6), len = 4 ** ((D.decay[row] - .5) * 1.6), lev = D.level[row] ** 1.5 * 2.1 * vel;
  const out = new GainNode(ctx, { gain: lev }); out.connect(s.in); if (row) out.connect(s.fx);
  let lastSrc;
  const env = (g, peak, dec, at = t) => { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + .001); g.gain.setTargetAtTime(0, at + .001, dec / 4); };
  const noise = (buf, type, freq, Q, peak, dec, at = t) => {
    const n = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true }), f = new BiquadFilterNode(ctx, { type, frequency: Math.min(freq, 16000), Q }), g = new GainNode(ctx, { gain: 0 });
    env(g, peak, dec, at); n.connect(f).connect(g).connect(out); n.start(at, (at * 7.31) % .9); n.stop(at + dec * 2 + .02); lastSrc = n; return g;
  };
  const tone = (type, from, to, sweep, peak, dec) => {
    const o = new OscillatorNode(ctx, { type }), g = new GainNode(ctx, { gain: 0 }); o.frequency.setValueAtTime(from, t); o.frequency.setTargetAtTime(to, t, sweep / 2);
    env(g, peak, dec); o.connect(g).connect(out); o.start(t); o.stop(t + dec * 2 + .02); lastSrc = o;
  };
  if (row === 0) {
    const [a, b, sw, d, click] = k.kick; tone('sine', a * tune * 1.6, b * tune, sw, .95, d * len * 1.5); tone('triangle', a * tune, b * tune, sw, .22 + k.grit * .3, d * len * .6);
    noise(B.noise, 'bandpass', 2600, .7, click * .5, .014);
    for (const x of SYNTHS) { const p = song.mix[x].pump; if (p > .01) { const g = rig.tr[x].duck.gain; g.setTargetAtTime(1 - p * .92, t, .006); g.setTargetAtTime(1, t + .05 + p * .05, 60 / song.bpm * .16); } }
  } else if (row === 1) {
    const [f, d1, d2, hp] = k.snare; tone('triangle', f * tune * 1.5, f * tune, .02, .5, d1 * len * 1.4); tone('triangle', f * 2.7 * tune, f * 1.78 * tune, .02, .24, d1 * len);
    noise(B.noise, 'highpass', hp * tune, .5, .42, d2 * len * 1.3);
  } else if (row === 2) {
    for (const [i, o] of [0, .011, .023].entries()) noise(B.noise, 'bandpass', k.clap * tune, 1.3, 1.7 + i * .2, .012, t + o); noise(B.noise, 'bandpass', k.clap * tune * 1.1, 1, 1.7, .16 * len, t + .034);
  } else if (row === 3 || row === 4) {
    if (rig.open) { const g = rig.open.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, .008); rig.open = null; }
    const [f, c, o] = k.hat, g = noise(B.metal, 'highpass', f * tune, .8, row === 3 ? 1.4 : 1, (row === 3 ? c : o) * len * 1.5); if (row === 4) rig.open = g;
  } else { tone('triangle', 1750 * tune, 1700 * tune, .01, .4, .03 * len); tone('sine', 520 * tune, 480 * tune, .01, .5, .04 * len); noise(B.noise, 'bandpass', 3000 * tune, 2, .25, .012); }
  lastSrc.onended = () => out.disconnect();
}

/* ---------- what the chord track plays on one step ----------
   Returns [{ m: midi note, len: length in steps, v: loudness }]. `loop` is [first bar, last bar] when only part of the section goes round, otherwise nothing. */
function chordEvents(song, sec, bar, step, loop) {
  const ch = sec.chords, c = chordAt(sec, bar, step); if (!c.n) return [];
  const notes = chordMidi(song, c.n, ch.color), pos = bar * 16 + step - c.at * 8, r = ch.rhythm, hit = (len, v = 1) => notes.map(m => ({ m, len, v }));
  if (r === 'hold') {
    if (pos && !(loop && bar === loop[0] && step === 0)) return []; // a chord held over from before the loop has to be struck again where the loop starts
    let e = c.at + 1; while (e < 8 && !ch.slots[e]) e++; const left = e * 8 - (bar * 16 + step); return hit((loop ? Math.min(left, (loop[1] + 1 - bar) * 16 - step) : left) * .97);
  }
  if (r === 'pulse') return step % 4 ? [] : hit(3.2, step % 8 ? .8 : 1);
  if (r === 'offbeat') return step % 4 === 2 ? hit(1.7) : [];
  if (r === 'stab') { const L = { 0: 2, 3: 2, 6: 2, 10: 2, 13: 1 }[step]; return L ? hit(L * .8, step ? .85 : 1) : []; }
  const seq = [...notes, notes[0] + 12, notes[1] + 12], z = seq.length * 2 - 2, k = pos % z; return [{ m: seq[k < seq.length ? k : z - k], len: .9, v: step % 4 ? .95 : 1.25 }];
}

/* ---------- one sixteenth of the song ---------- */
const HIT = { 1: .82, 2: .36, 3: .7 };
function playStep(rig, song, id, bar, step, t, off = [], loop = null) {
  const sec = song.secs[id], st = 15 / song.bpm, late = i => i % 2 ? song.swing * st * .5 : 0, at = t + late(step);
  if (!off.includes('drums')) {
    const d = sec.drums, i = (bar % d.len) * 16 + step;
    d.rows.forEach((r, row) => {
      const h = r[i]; if (!h || h === '.') return;
      const human = row === 0 ? 1 : .9 + ((bar * 16 + step) * 37 % 11) / 55, v = HIT[h] * human;
      playDrum(rig, song, row, at, v); if (h === '3') playDrum(rig, song, row, at + st / 2, v * .75);
    });
  }
  for (const tr of ['bass', 'lead']) if (!off.includes(tr)) {
    const p = sec[tr], i = (bar % p.len) * 16 + step;
    for (const [s, l, d] of p.notes) if (s === i) playNote(rig, song, tr, melodicMidi(song, tr, d, sec, bar, step), at, (loop ? Math.min(l, (loop[1] + 1 - bar) * 16 - step) : l) * st * .96, step % 4 ? .84 : 1);
  }
  if (!off.includes('chords')) chordEvents(song, sec, bar, step, loop).forEach((e, i) => playNote(rig, song, 'chords', e.m, at + i * .006, e.len * st, e.v));
}

/* ---------- turning a song into a file ---------- */
const songBars = song => song.order.length * 4;
async function renderSong(song, sr = 44100, only, progress) {
  const st = 15 / song.bpm, tail = 3, bars = songBars(song), len = bars * 16 * st + tail, ctx = new OfflineAudioContext(2, Math.ceil(len * sr), sr), rig = makeRig(ctx, song);
  const doBar = b => { const o = song.order[b >> 2]; for (let s = 0; s < 16; s++) playStep(rig, song, o.s, b % 4, s, .05 + (b * 16 + s) * st, only ? TRACKS.filter(x => x !== only) : o.off); };
  doBar(0);
  // pause at every bar and add only the next one, so that a phone never holds the whole song's notes at once
  for (let b = 1; b < bars; b++) {
    if (ctx.suspend) ctx.suspend(b * 16 * st).then(() => { doBar(b); progress?.(b / bars); ctx.resume(); });
    else doBar(b);
  }
  rig.out.gain.setValueAtTime(1, len - 1); rig.out.gain.linearRampToValueAtTime(0, len - .02);
  return ctx.startRendering();
}
