/* Pocket studio: sounds, starter songs, ideas and lessons. Plain data, easy to add to. */

/* ---------- synth sounds ---------- */
const P0 = { wave: 'sawtooth', detune: 0, sub: 0, drive: 0, cut: .6, res: .1, env: 0, fd: .3, a: 0, d: .4, s: .7, r: .15, lfo: 0, rate: .3, glide: 0, chorus: 0, gain: 1 };
const mk = (name, about, p, fx = {}) => ({ name, about, p: { ...P0, ...p }, fx });
const PRESETS = {
  bass: [
    mk('Round', 'Two detuned squares behind a closed filter, in the spirit of a Minimoog', { wave: 'square', detune: .22, sub: .55, drive: .15, cut: .28, res: .18, env: .34, fd: .28, s: .9, r: .12 }),
    mk('Acid', 'The squelch: high resonance and a fast filter sweep, after the TB-303', { gain: 1.6, sub: .1, drive: .5, cut: .28, res: .72, env: .5, fd: .3, d: .5, s: .5, r: .08, glide: .3 }),
    mk('Reese', 'Two saws drifting against each other, growling and wide', { detune: .7, sub: .5, drive: .3, cut: .4, res: .08, s: 1, r: .16, lfo: .12, rate: .2 }),
    mk('Deep sub', 'Nearly a pure sine. You feel it more than hear it, so use headphones', { wave: 'triangle', sub: .5, drive: .35, cut: .36, s: .9, r: .15 }),
    mk('Finger', 'Short and woody, close to a plucked bass guitar', { gain: 1.15, wave: 'triangle', sub: .25, drive: .3, cut: .34, res: .14, env: .42, fd: .18, d: .45, s: .25, r: .12 })
  ],
  chords: [
    mk('Warm pad', 'Slow attack and a soft filter. The classic eighties blanket', { gain: 1.15, detune: .4, cut: .44, res: .06, env: .2, fd: .8, a: .42, d: .7, s: .9, r: .5, chorus: .5, lfo: .1, rate: .1 }, { room: .5, echo: .15 }),
    mk('Electric keys', 'Bell-like FM tone, a cousin of the Rhodes and the DX7', { wave: 'bell', detune: .3, cut: .66, d: .75, s: .25, r: .3, chorus: .45 }, { room: .35, echo: .1 }),
    mk('Stab', 'Short and bright, made for house rhythms', { gain: 2.8, detune: .45, sub: .15, drive: .15, cut: .42, res: .2, env: .45, fd: .3, d: .42, s: .15, r: .22, chorus: .2 }, { room: .4, echo: .35 }),
    mk('Strings', 'Two saws and a chorus, like an old string machine', { detune: .3, cut: .68, res: 0, a: .3, d: .6, s: .95, r: .45, chorus: .9 }, { room: .5, echo: 0 }),
    mk('Glass', 'Plucky and clear. Try it with the Arp rhythm', { gain: 1.15, wave: 'triangle', detune: .15, cut: .5, res: .15, env: .5, fd: .32, d: .42, s: .1, r: .35, chorus: .3 }, { room: .5, echo: .5 })
  ],
  lead: [
    mk('Soft lead', 'A gentle square that sings, with a little slide between notes', { gain: 1.4, wave: 'square', detune: .15, cut: .48, res: .15, env: .15, a: .1, d: .5, s: .7, r: .25, glide: .22, chorus: .2 }, { room: .4, echo: .45 }),
    mk('Music box', 'Small FM bells that leave a trail of echo', { gain: 1.25, wave: 'bell', cut: .8, d: .55, s: 0, r: .45 }, { room: .5, echo: .5 }),
    mk('Pluck', 'Zero attack, short decay. The filter closes with the note', { gain: 2.8, detune: .3, cut: .4, res: .25, env: .5, fd: .25, d: .38, s: .05, r: .25 }, { room: .35, echo: .55 }),
    mk('Whistle', 'Almost a sine, with a slow slide. Lonely, in a good way', { gain: 0.6, wave: 'sine', sub: 0, cut: .75, a: .14, s: .9, r: .35, glide: .4, chorus: .35 }, { room: .6, echo: .5 }),
    mk('Chip', 'A raw square wave, straight from an old games console', { gain: 1.3, wave: 'square', cut: .85, d: .35, s: .4, r: .05 }, { room: .1, echo: .3 })
  ]
};
const preset = (tr, i) => ({ ...PRESETS[tr][i].p, preset: PRESETS[tr][i].name });

/* ---------- song building blocks ---------- */
const E16 = '................';
const emptySec = () => ({ drums: { len: 1, rows: Array(6).fill(E16) }, bass: { len: 1, follow: true, notes: [] }, chords: { slots: [0, 0, 0, 0, 0, 0, 0, 0], rhythm: 'hold', color: 3 }, lead: { len: 4, notes: [] } });
const kit = (k, level = {}) => ({ kit: k, tune: Array(6).fill(.5), decay: Array(6).fill(.5), level: Array(6).fill(.7).map((v, i) => level[i] ?? v) });
const ch = (vol, o = {}) => ({ vol, pan: .5, low: 0, echo: 0, room: 0, pump: 0, mute: false, solo: false, ...o });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function blankSong(name = 'My first song') {
  return {
    v: 1, id: uid(), name, t: 0, bpm: 112, swing: 0, key: 9, scale: 'minor',
    secs: { A: emptySec(), B: emptySec(), C: emptySec(), D: emptySec() }, order: [{ s: 'A', off: [] }],
    sound: { drums: kit('punch', { 3: .55, 4: .55 }), bass: preset('bass', 0), chords: preset('chords', 1), lead: preset('lead', 2) },
    mix: { drums: ch(.72), bass: ch(.68), chords: ch(.64), lead: ch(.6, { echo: .3, room: .2 }) }, lesson: null
  };
}
const D = (len, ...rows) => ({ len, rows: Array.from({ length: 6 }, (_, i) => rows[i] || E16.repeat(len)) });
const sec = (drums, bass, chords, lead) => ({ drums, bass, chords, lead });
const all = [], no = (...x) => TRACKS.filter(t => x.includes(t)), only = (...x) => TRACKS.filter(t => !x.includes(t));

const STARTERS = [
  { name: 'Night bus', about: 'Slow, dusty and swung, with electric keys', make() {
    const s = blankSong('Night bus'); Object.assign(s, { bpm: 82, swing: .42, key: 2, scale: 'minor' });
    s.sound = { drums: kit('dusty', { 0: .74, 1: .62, 3: .5, 5: .4 }), bass: preset('bass', 4), chords: preset('chords', 1), lead: preset('lead', 0) };
    s.mix = { drums: ch(.74, { room: .16 }), bass: ch(.65), chords: ch(.68, { low: .3, room: .35, echo: .12, pump: .22 }), lead: ch(.52, { low: .35, room: .42, echo: .42, pan: .56 }) };
    const beat = D(2, '1.....1...1.....1.....1..11.....', '....1.......1..2....1..2....1...', '', '1.2.1.2.1.2.1.221.2.1.2.1.2.1.2.', '..............................1.', '..........2...............2...2.');
    s.secs.A = sec(beat, { len: 1, follow: true, notes: [[0, 4, 0], [6, 2, 0], [8, 2, 4], [10, 3, 0], [14, 2, 2]] },
      { slots: [4, 0, 7, 0, 3, 0, 6, 0], rhythm: 'hold', color: 9 },
      { len: 4, notes: [[2, 2, 4], [4, 2, 6], [6, 6, 7], [18, 2, 7], [20, 2, 6], [22, 6, 3], [34, 2, 4], [36, 2, 6], [38, 7, 8], [50, 2, 9], [52, 2, 8], [54, 3, 7], [58, 2, 6], [60, 4, 4]] });
    s.secs.B = sec(D(1, '1.........1.....', '....1.......1...', '', '1.2.1.2.1.2.1.2.', '', '...2..2....2..2.'), { len: 1, follow: true, notes: [[0, 7, 0], [10, 2, 0], [12, 4, 4]] },
      { slots: [6, 0, 5, 0, 1, 0, 1, 0], rhythm: 'hold', color: 9 },
      { len: 4, notes: [[0, 6, 11], [8, 2, 9], [10, 6, 7], [16, 6, 8], [24, 2, 6], [26, 6, 4], [34, 2, 3], [36, 4, 4], [44, 4, 2], [48, 10, 0]] });
    s.order = [{ s: 'A', off: only('chords') }, { s: 'A', off: no('lead') }, { s: 'A', off: all }, { s: 'A', off: all }, { s: 'B', off: all }, { s: 'B', off: no('bass') }, { s: 'A', off: no('drums') }, { s: 'A', off: all }, { s: 'A', off: only('chords', 'lead') }];
    return s;
  } },
  { name: 'Glasshouse', about: 'House at 122, with stabs that duck under the kick', make() {
    const s = blankSong('Glasshouse'); Object.assign(s, { bpm: 122, swing: .16, key: 9, scale: 'minor' });
    s.sound = { drums: kit('punch', { 0: .78, 2: .55, 3: .44, 4: .5, 5: .4 }), bass: preset('bass', 0), chords: preset('chords', 2), lead: preset('lead', 2) };
    s.mix = { drums: ch(.74, { room: .14 }), bass: ch(.68, { pump: .5 }), chords: ch(.62, { low: .42, room: .38, echo: .34, pump: .65 }), lead: ch(.52, { low: .4, room: .32, echo: .55, pump: .35, pan: .42 }) };
    s.secs.A = sec(D(2, '1...1...1...1...1...1...1...1..2', '', '....1.......1.......1.......1.2.', '2.2.2.2.2.2.2.222.2.2.2.2.2.2222', '..1...1...1...1...1...1...1...1.', '...2..2....2.......2..2....2..2.'),
      { len: 1, follow: true, notes: [[2, 2, 0], [6, 2, 0], [10, 2, 0], [13, 1, 4], [14, 2, 7]] },
      { slots: [6, 0, 7, 0, 1, 0, 3, 0], rhythm: 'stab', color: 7 },
      { len: 2, notes: [[0, 2, 7], [3, 2, 4], [6, 2, 6], [10, 2, 4], [16, 2, 7], [19, 2, 8], [22, 2, 9], [26, 2, 8], [30, 2, 4]] });
    s.secs.B = sec(D(1, '', '', '....1.......1...', '2.2.2.2.2.2.2.2.', '', '...2..2....2..2.'), { len: 1, follow: true, notes: [[0, 14, 0]] },
      { slots: [6, 0, 0, 0, 7, 0, 5, 0], rhythm: 'arp', color: 7 }, { len: 4, notes: [[0, 8, 7], [8, 8, 9], [20, 4, 8], [24, 8, 7], [32, 8, 6], [40, 8, 8], [48, 14, 4]] });
    s.order = [{ s: 'A', off: only('drums') }, { s: 'A', off: no('chords', 'lead') }, { s: 'A', off: no('lead') }, { s: 'A', off: all }, { s: 'B', off: no('drums') }, { s: 'B', off: all }, { s: 'A', off: all }, { s: 'A', off: all }, { s: 'A', off: no('bass', 'lead') }, { s: 'A', off: only('drums') }];
    return s;
  } },
  { name: 'Slow comet', about: 'Night-drive synths, big snare, running arpeggio', make() {
    const s = blankSong('Slow comet'); Object.assign(s, { bpm: 94, swing: 0, key: 4, scale: 'minor' });
    s.sound = { drums: kit('deep', { 0: .74, 1: .7, 2: .5, 3: .45 }), bass: preset('bass', 2), chords: preset('chords', 4), lead: preset('lead', 3) };
    s.mix = { drums: ch(.74, { room: .34 }), bass: ch(.6, { pump: .4 }), chords: ch(.7, { low: .3, room: .45, echo: .45, pump: .3 }), lead: ch(.5, { low: .35, room: .55, echo: .48 }) };
    s.secs.A = sec(D(2, '1.......1.......1.....1.1.......', '....1.......1.......1.......1..2', '....2.......2.......2.......2...', '1.2.1.2.1.2.1.2.1.2.1.2.1.2.1222'), { len: 1, follow: true, notes: [0, 2, 4, 6, 8, 10, 12, 14].map((x, i) => [x, 2, i === 7 ? 4 : 0]) },
      { slots: [1, 0, 6, 0, 3, 0, 7, 0], rhythm: 'arp', color: 3 },
      { len: 4, notes: [[0, 6, 4], [6, 2, 6], [8, 8, 7], [16, 8, 4], [24, 4, 2], [28, 4, 3], [32, 6, 4], [38, 2, 6], [40, 8, 9], [48, 8, 8], [56, 4, 6], [60, 4, 3]] });
    s.secs.B = sec(D(1, '1...............', '........1.......', '', '1.2.2.2.1.2.2.2.'), { len: 1, follow: true, notes: [[0, 16, 0]] },
      { slots: [6, 0, 7, 0, 1, 0, 1, 0], rhythm: 'arp', color: 9 }, { len: 4, notes: [[0, 12, 9], [12, 4, 8], [16, 12, 8], [28, 4, 6], [32, 14, 7], [48, 12, 4]] });
    s.order = [{ s: 'A', off: only('chords') }, { s: 'A', off: no('drums', 'lead') }, { s: 'A', off: no('lead') }, { s: 'A', off: all }, { s: 'B', off: all }, { s: 'A', off: all }, { s: 'A', off: no('drums', 'bass') }];
    return s;
  } }
];

/* ---------- ideas: hand-made patterns to start from ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
const IDEAS = {
  drums: () => { const b = pick([
    ['1...1...1...1...', '', '....1.......1...', '2.2.2.2.2.2.2.2.', '..1...1...1...1.', ''],
    ['1.....1...1.....', '....1.......1...', '', '1.2.1.2.1.2.1.2.', '', '..........2.....'],
    ['1..1..1...1.....', '....1.......1...', '', '1212121212121232', '', ''],
    ['1..1..1.1..1..1.', '', '....1.......1...', '..1...1...1...1.', '', '...2..2....2..2.'],
    ['1.........1.....', '........1.......', '', '1.1.1.131.1.1331', '', '......2.......2.'],
    ['1.1.......11....', '....1..2.2..1...', '', '1.1.1.1.1.1.1.1.', '......1.........', '']]);
    const rows = [...b]; if (Math.random() < .5) rows[3] = [...rows[3]].map((c, i) => c === '.' && i % 2 && Math.random() < .25 ? '2' : c).join('');
    return { len: 1, rows: rows.map(r => r || E16) }; },
  bass: () => ({ len: 1, follow: true, notes: pick([
    [[0, 4, 0], [6, 2, 0], [10, 2, 0], [14, 2, 4]], [[2, 2, 0], [6, 2, 0], [10, 2, 0], [14, 2, 7]], [[0, 2, 0], [3, 2, 0], [6, 2, 7], [10, 2, 0], [12, 2, 4]],
    [[0, 14, 0]], [[0, 2, 0], [2, 2, 0], [4, 2, 0], [6, 2, 0], [8, 2, 0], [10, 2, 0], [12, 2, 0], [14, 2, 4]], [[0, 3, 0], [4, 1, 7], [7, 2, 0], [10, 2, 6], [12, 3, 4]], [[0, 6, 0], [8, 2, 2], [10, 5, 4]]]).map(n => [...n]) }),
  chords: song => { const maj = ['major', 'mixolydian'].includes(song.scale);
    return { slots: [...pick(maj ? [[1, 0, 5, 0, 6, 0, 4, 0], [1, 0, 6, 0, 4, 0, 5, 0], [4, 0, 1, 0, 5, 0, 6, 0], [1, 0, 4, 0, 1, 0, 5, 0], [6, 0, 4, 0, 1, 0, 5, 0]] : [[1, 0, 6, 0, 3, 0, 7, 0], [1, 0, 7, 0, 6, 0, 7, 0], [6, 0, 7, 0, 1, 0, 1, 0], [1, 0, 4, 0, 6, 0, 5, 0], [4, 0, 7, 0, 3, 0, 6, 0], [1, 0, 0, 0, 6, 0, 7, 0]])], rhythm: pick(['hold', 'pulse', 'offbeat', 'stab', 'arp']), color: pick([3, 7, 7, 9]) }; },
  // a short rhythm that repeats, chord notes on the strong beats, neighbours in between, and a rest to breathe
  lead: (song, sec) => { const rh = pick([[0, 3, 6], [0, 2, 4, 8], [2, 4, 6, 10], [0, 6, 8], [0, 3, 6, 10, 12], [4, 6, 8]]), notes = []; let cur = pick([4, 6, 7]);
    for (let b = 0; b < 4; b++) { const r = b === 3 ? rh.slice(0, 2) : rh; r.forEach((s, i) => { const c = chordAt(sec, b, s).n, tones = c ? chordInfo(song, c).degs : [0, 2, 4];
      if (s % 4 === 0 || i === r.length - 1) { let best = cur, bd = 99; for (let d = 2; d < 13; d++) { const q = Math.abs(d - cur) + Math.random() * 2.5; if (tones.includes(d % 7) && q < bd) { bd = q; best = d; } } cur = best; } else cur = clamp(cur + pick([-1, 1, 1, 2, -2]), 1, 13);
      notes.push([b * 16 + s, Math.min((r[i + 1] ?? 16) - s, i === r.length - 1 ? 6 : 3), cur]); }); }
    return { len: 4, notes }; }
};

/* ---------- plain words for real terms ---------- */
const HINTS = {
  wave: 'The raw tone. Saw is bright and buzzy, square is hollow, triangle and sine are soft, FM sounds like bells and electric piano.',
  detune: 'Plays copies of the tone slightly out of tune with each other. That is what makes a synth sound wide and fat.',
  sub: 'Adds a pure tone one octave below. It gives weight.', drive: 'Pushes the sound until it distorts. A little is warmth, a lot is grit.',
  cut: 'The filter removes everything above this point. Low is dark and muffled, high is bright. If you learn one knob, learn this one.',
  res: 'Boosts the sound right at the cutoff. High values whistle and squelch.', env: 'How far the filter opens at the start of each note before it closes again. This is the pluck.',
  fd: 'How long the filter takes to close again.', a: 'How long a note takes to reach full volume. Short for plucks, long for pads.', d: 'How long it takes to fall from the peak to the sustain level.',
  s: 'The level a note stays at while it is held.', r: 'How long the note rings after it ends.', lfo: 'A slow wave that moves the cutoff up and down by itself. LFO means low-frequency oscillator.', rate: 'How fast that slow wave moves.',
  glide: 'Slides the pitch between notes that touch.', chorus: 'Adds wobbling copies left and right. It turns a thin sound into a wide one.',
  echo: 'Sends the sound into an echo that follows your tempo. Also called delay.', room: 'Places the sound in a space. Also called reverb.',
  vol: 'How loud this track is. Balancing these four faders is most of mixing.', pan: 'Where the track sits between left and right. Keep kick and bass in the middle.',
  low: 'Removes the low end. Use it on chords and melody, so that the kick and bass have the bottom to themselves.', pump: 'Dips this track each time the kick hits, so the kick has room. Known as sidechain compression.',
  tune: 'The pitch of this drum.', decay: 'How long this drum rings.', level: 'How loud this drum is.'
};

/* ---------- lessons: build a whole song, one small move at a time ----------
   t: the move, b: why, hear: short examples to listen to (they never touch the song), more: experiments that show up once the move is made, ok: is it made? */
/* The checks are generous on purpose: any honest try in the right place counts, whatever notes it uses */
const A = s => s.secs.A, count = r => r.replace(/\./g, '').length, filled = x => x.chords.slots.filter(n => n >= 1 && n <= 7).length;
const used = s => s.drums.rows.some(r => /[123]/.test(r)) || s.bass.notes.length > 0 || s.lead.notes.length > 0 || filled(s) > 0;
const has = (x, ...rows) => x.bass.notes.some(n => rows.includes(n[2]));
const bars = s => [0, 1, 2, 3].map(b => A(s).lead.notes.filter(n => n[0] >> 4 === b).map(n => [n[0] % 16, n[1], n[2]]).sort((x, y) => x[0] - y[0] || x[2] - y[2]));
const moved = (s, tr, k) => Math.abs(s.sound[tr][k] - (PRESETS[tr].find(q => q.name === s.sound[tr].preset) || PRESETS[tr][0]).p[k]) >= .08;
const LESSONS = [
  { name: 'A beat', tab: 'drums', steps: [
    { t: 'Put a kick on 1, 5, 9 and 13', b: 'The row is one bar, cut into sixteen steps. A kick every four steps is the heartbeat of house, techno and disco. Press play first. You hear nothing yet, because the grid is empty. Then tap the squares, and each one sounds when the light reaches it.', more: ["Take the kick on 13 away. Does it still make you nod?", "Move the kick on 9 one step later. Is that a mistake, or a groove?"], ok: s => count(A(s).drums.rows[0]) > 2 },
    { t: 'Add a clap on 5 and 13', b: 'Count along: one, two, three, four. Each count lasts four steps, so 5 and 13 are counts two and four. Hitting those is called the backbeat. The kick makes a statement and the clap answers it, which is why crowds clap there.', more: ["Move both claps to 1 and 9, on top of the kicks. What happens to the energy?", "Put them back, then try the Snare row in the same places."], ok: s => count(A(s).drums.rows[1] + A(s).drums.rows[2]) > 1 },
    { t: 'Put an open hat on 3, 7, 11 and 15', b: 'These steps fall halfway between the counts, on the "and" when you say one and two and. They are called offbeats. A sound in that gap leaves you waiting for the next kick, and the kick lands harder for it. That push and pull is what people mean by bounce.', more: ["Slide all four hats one step to the right. Then try one step to the left. Which spot bounces most?", "Tap the name Open hat and drag its Decay from short to long."], ok: s => count(A(s).drums.rows[3] + A(s).drums.rows[4]) > 2 },
    { t: 'Switch to Soft and add a few quiet hits', b: 'Try them on the Hat row, or put one just before a clap on the Snare row. Quiet hits between the loud ones are called ghost notes. They make a pattern feel played and not typed.', more: ["Make every hat Loud, then mix loud and soft again. Which one sounds like a person?", "Put a Double hit just before a clap."], ok: s => A(s).drums.rows.join('').split('2').length > 3 },
    { t: 'Open Tempo and give the beat some swing', b: 'Swing plays every second step a little late. Try somewhere around 20% first, and listen to the soft hats. It is the button at the bottom that shows the tempo.', more: ["Drag Swing slowly from 0 to 100% while it plays. Where does it loosen up, and where does it fall over?", "Keep the swing and try 80 bpm, then 125."], ok: s => s.swing > .05 }] },
  { name: 'Chords', tab: 'chords', steps: [
    { t: 'Put chord 1 in the first bar', b: 'Tap the first box, then tap chord 1 below. It is built on the home note of your key, so it feels like being at home. Tap the others too, and hear how each one leans.', more: ["Put chord 5 in bar 3. Do you hear it wanting to go home to 1?", "Open Tempo and switch the scale from Minor to Major. What changes in the mood?"], ok: s => filled(A(s)) > 0 },
    { t: 'Choose your own chords for the four bars', b: 'A row of chords is called a progression, and there is no right answer. Every chord here belongs to your key, so go by ear. You can repeat one, or leave a box empty to hold the chord before it. Some to steal from: 1 6 3 7, or 1 4 1 5, or 6 7 1 1.', more: ["Swap two chords. Which order makes you want to hear the loop again?", "Fill the second half of a bar too, so that the chords move faster there."], ok: s => new Set(A(s).chords.slots.filter(n => n >= 1 && n <= 7)).size > 1 },
    { t: 'Change the rhythm to something other than Hold', b: 'The same four chords become a different song. Offbeat and Stabs lock into your beat. Arp plays the notes one at a time.', more: ["Go through all five rhythms. Which one leaves room for your beat, and which one fights it?", "Change the tempo by 20 and listen again. A rhythm that dragged may start to dance."], ok: s => A(s).chords.rhythm !== 'hold' },
    { t: 'Make the chords richer with 7ths', b: 'A plain chord is three notes. Add a fourth and it turns from a campfire into a late-night bar.', more: ["Close your eyes and switch between Plain, 7ths and 9ths. Can you tell them apart by ear?", "Pick another sound below. Rich chords suit some sounds better than others."], ok: s => A(s).chords.color >= 7 }] },
  { name: 'A bassline', tab: 'bass', steps: [
    { t: 'Put one long note on row 1', b: 'Left to right is time, and up is higher. Row 1 is the bottom row. Tap its first square, hold, and drag right to make the note longer. Now press play. Row 1 is called the root: it is the note your chord is named after, so it always sounds right. The letter next to the 1 tells you which note that is.', more: ["Make the note very short, then as long as the bar. Which one carries the song, and which one pokes at it?", "Mute the Chords in Mix for a moment. How much do you miss the bass when you mute that instead?"], ok: s => A(s).bass.notes.length > 0 },
    { t: 'Switch Follow chords off, and listen', b: 'Watch the letter next to row 1 while the loop plays. It changes with every chord, and your note changes with it. That is Follow chords: you draw one bar, and the studio moves it to fit each chord. Switch it off, and the bass plays the same note all the time, whatever the chords do.', more: ["Listen to all four bars with it off. On which chord does the bass sound wrong, and on which does it fit by luck?", "Switch it back on. Can you hear the bass and the chords move together?"], ok: s => !A(s).bass.follow },
    { t: 'Make a rhythm with short notes', b: 'Stay on row 1 and place three or more short notes, with gaps between them. Keeping one pitch lets you hear the rhythm by itself, and rhythm is most of what makes a bassline good. Tap a note to remove it. Right-click a long note to cut out one step.', more: ["Stretch one note until it touches the next. Does the groove get heavier, or lazier?", "Set Loop bars to 2 and change something in bar 2. Now your pattern takes two bars to come round."], ok: s => A(s).bass.notes.length > 2 },
    { t: 'Let the kick and the bass take turns', b: 'The orange marks above the grid show where your kick drum hits. Kick and bass are both very low sounds. When they start at the same moment they blur into one thump, and you hear neither clearly. Try placing your notes between the marks: kick, bass, kick, bass.', hear: [['Together', { n: [[0, 2, 0], [4, 2, 0], [8, 2, 0], [12, 2, 0]], k: '1...1...1...1...' }], ['Taking turns', { n: [[2, 2, 0], [6, 2, 0], [10, 2, 0], [14, 2, 0]], k: '1...1...1...1...' }]], more: ["Now put every note right under an orange mark. Is it stronger, or can you no longer tell the two apart?", "Go back to taking turns, then let just one note land with a kick. Plenty of good basslines do both."], ok: s => { const n = A(s).bass.notes, k = A(s).drums; return n.length > 1 && n.filter(x => k.rows[0][x[0] % (k.len * 16)] === '.').length >= n.length / 2; } },
    { t: 'Move a note or two off row 1', b: 'The lighter rows are the other notes of the chord you hear, so they blend in. Row 8 is the same note as row 1, only higher: look, it has the same letter. The dark rows stick out more. A note that sticks out makes you wait for the next one, which can be just right at the end of a bar.', hear: [['End on row 8', { n: [[0, 2, 0], [4, 2, 0], [8, 2, 0], [12, 4, 7]] }], ['End on row 7', { n: [[0, 2, 0], [4, 2, 0], [8, 2, 0], [12, 4, 6]] }]], more: ["Move only the last note of the bar. Try row 5, then 7, then 8. After which one do you most want the loop to start again?", "Switch the sound to Acid and play the same notes. Is it still the same bassline?"], ok: s => new Set(A(s).bass.notes.map(n => n[2])).size > 1 }] },
  { name: 'A melody', tab: 'lead', steps: [
    { t: 'Draw a few notes in the first bar', b: 'The lighter squares are notes of the chord in this bar. Each bar can have another chord, so the pattern of light and dark changes from bar to bar. Land on those when you want to sound settled, and use the others to pass between them. Hum something first, then find it.', more: ["Put a note on a dark square at step 1 or 9. Does it itch? Now move it one row up or down.", "Keep the rhythm and change every pitch. Then do the opposite. What makes it the same tune?"], ok: s => bars(s).some(b => b.length > 1) },
    { t: 'Leave a gap', b: 'Keep at least four steps in a row empty in that bar. A melody needs to breathe, and the silence is what makes people lean in.', more: ["How many notes can you remove before the tune is gone?", "Start the melody on step 3 and not on 1. What does the wait do?"], ok: s => bars(s).some(b => { const u = Array(16).fill(0); b.forEach(([a, l]) => u.fill(1, a, a + l)); return b.length > 1 && /0{4}/.test(u.join('')); }) },
    { t: 'Repeat it in another bar, with one change', b: 'Press Copy bar to next, then move the last note of the copy. Repeat, then surprise: most hooks work this way.', more: ["Change the first note and not the last. Which surprise works better?", "Leave bar 4 empty and listen to the loop come round."], ok: s => new Set(bars(s).filter(b => b.length).map(b => JSON.stringify(b))).size > 1 }] },
  { name: 'Shape the sound', tab: 'lead', at: 'sound', steps: [
    { t: 'Pull the Cutoff down', b: 'It is under Sound. Drag it slowly while the loop plays. The top of the sound disappears, as if someone closed a door. Cutoff is the most used knob in electronic music.', more: ["Move Cutoff slowly up and down for a few bars, as if the slider were the melody.", "Set Resonance to about 60% and do it again. What did you just add?"], ok: s => moved(s, 'lead', 'cut') },
    { t: 'Turn up the Envelope amount', b: 'Now the filter springs open at the start of each note and closes again. You just made a pluck.', more: ["Now raise Cutoff again. Why does the pluck fade away when the filter is already open?", "Press Show every control and change Envelope decay, from a click to a sigh."], ok: s => moved(s, 'lead', 'env') },
    { t: 'Slow down the Attack on Chords', b: 'Go to the Chords tab. A slow attack turns a hit into a swell. If your rhythm is Stabs, watch how they melt. Bring it back afterwards if you liked them sharp.', tab: 'chords', more: ["Set Attack to zero and Release high. Then swap them. Which one feels closer to you?", "How slow can the attack get before you lose the rhythm?"], ok: s => moved(s, 'chords', 'a') }] },
  { name: 'Mix it', tab: 'mix', steps: [
    { t: 'Raise the Low cut on Chords', b: 'Chords and bass fight for the same low notes, and the result is mud. Cut the bottom of the chords. Alone they sound thinner, but together everything gets clearer.', more: ["Press Solo on Chords and move Low cut. Turn Solo off again. Why does the thin version work in the mix?", "Push it to 100% and come back until the warmth returns. That edge is your setting."], ok: s => s.mix.chords.low > .12 },
    { t: 'Turn up the Pump on Chords', b: 'Each kick now pushes the chords down for a moment. It is the breathing you know from French house.', more: ["Go to 100%, then find the lowest value where you still feel it breathe.", "Give the bass some Pump as well. Does the kick get clearer?"], ok: s => s.mix.chords.pump > .12 },
    { t: 'Give the melody some Reverb, but keep the bass dry', b: 'Reverb moves things back in the room. A melody with space and a bass without it gives your song depth.', more: ["Drown the bass in Reverb for a few bars, then make it dry again. Where did the punch go?", "Trade the melody's Reverb for Echo. One is a room, the other is a rhythm."], ok: s => s.mix.lead.room > .24 && s.mix.bass.room < s.mix.lead.room }] },
  { name: 'Make it a song', tab: 'song', steps: [
    { t: 'Make a second section', b: 'On the Beat tab, press Copy A to, then pick B. Now change B: other chords, or no kick. A song is mostly the same thing coming back a little different.', tab: 'drums', more: ["Make B by only taking things away. Does it still feel like a new part?", "Then give B one thing that A never has."], ok: s => ['B', 'C', 'D'].some(k => used(s.secs[k]) && JSON.stringify(s.secs[k]) !== JSON.stringify(s.secs.A)) },
    { t: 'Lay out blocks from both sections', b: 'Each block is four bars. Tap a letter under the timeline to add one. Six to ten blocks make a short song.', more: ["Move the B block earlier, then later. When do you start to need a change?", "End on B, then end on A. Which one sounds finished?"], ok: s => s.order.length > 3 && new Set(s.order.map(b => b.s)).size > 1 },
    { t: 'Start small', b: 'Tap the coloured lanes to switch instruments off in the first block or two. Drums alone, then bass, then everything. Holding things back is what makes a drop feel like a drop.', more: ["Switch everything on in block 1 and listen from the top. What did you lose?", "Switch the beat off in the block just before everything comes back."], ok: s => s.order.length > 1 && s.order.some(b => b.off.length && b.off.length < 4) },
    { t: 'Switch play to Song and listen from the top', b: 'That is a finished arrangement, and you made it. Save it as an MP3 from the songs menu, or go back and make it stranger.', more: ["Listen once without touching anything, and notice the first moment you get bored. Change something there.", "Break one rule from these lessons on purpose, and keep it if you like it."], ok: () => window.heardSong }] },
  { name: 'More about bass', tab: 'bass', extra: true, steps: [
    { t: 'The same note, low and high', b: 'Row 1 and row 8 have the same letter, because they are the same note: once low, once high. It is like a deep voice and a child singing the same tune. The jump between them is called an octave. Listen first, then put one note on row 1 and one on row 8. To keep the bassline you have, press Copy A to, pick D, and practise there.', hear: [['Row 1, then row 8', { n: [[0, 6, 0], [8, 6, 7]] }], ['Row 1, then row 6', { n: [[0, 6, 0], [8, 6, 5]] }]], more: ["Jump back and forth between the two rows. You have just written a disco bassline.", "Which feels bigger to you: the low one or the high one?"], ok: (s, x) => has(x, 0) && has(x, 7) },
    { t: 'Notes that rest, and notes that lean', b: 'Some notes sound like the end of a sentence. Others sound like someone stopped talking in the middle of one. Play both examples and wait a moment after each. Musicians call the first kind settled, and say the second kind pulls. Now make your last note one that leans: row 2, 4, 6 or 7.', hear: [['Ends at rest, on row 1', { n: [[0, 2, 0], [4, 2, 2], [8, 2, 1], [12, 4, 0]] }], ['Left leaning, on row 2', { n: [[0, 2, 0], [4, 2, 2], [8, 2, 0], [12, 4, 1]] }]], more: ["Let it loop. Do you hear the lean being answered when the bar starts again on row 1?", "Now end on row 1 instead. Is it calmer, or a bit dull?"], ok: (s, x) => has(x, 1, 3, 5, 6) },
    { t: 'Go between row 1 and row 5', b: 'Row 5 also belongs to the chord, so it blends in, but it does not sound as final as row 1. That makes the two a good pair. One foot, then the other: a lot of country, reggae and rock bass is little more than this.', hear: [['Only row 1', { n: [[0, 3, 0], [4, 3, 0], [8, 3, 0], [12, 3, 0]] }], ['Row 1 and row 5', { n: [[0, 3, 0], [4, 3, 4], [8, 3, 0], [12, 3, 4]] }]], more: ["Start on 5 and go to 1, the other way round. What happens to the feeling of where the bar begins?", "Use 1, 5 and 8 together, in any order."], ok: (s, x) => has(x, 0) && has(x, 4) },
    { t: 'Same notes, different lengths', b: 'Both examples use the same notes at the same moments. The only difference is how long each note is held. In your own bar, make at least one note long, three squares or more, and at least one note a single square.', hear: [['Held', { n: [[0, 4, 0], [4, 4, 0], [8, 4, 4], [12, 4, 0]] }], ['Cut short', { n: [[0, 1, 0], [4, 1, 0], [8, 1, 4], [12, 1, 0]] }]], more: ["Make everything a single square. Then make everything touch. Which one would you dance to?", "Make only the last note long. What does it do to the start of the next bar?"], ok: (s, x) => x.bass.notes.some(n => n[1] > 2) && x.bass.notes.some(n => n[1] === 1) },
    { t: 'Take a run-up', b: 'Before a jump you take a few quick steps. A bass can do that too: two or three short notes at the end of the bar, each one row up or down from the last. They carry you into the next bar.', hear: [['No run-up', { n: [[0, 3, 0], [6, 2, 0], [16, 4, 0]] }], ['With a run-up', { n: [[0, 3, 0], [6, 2, 0], [12, 1, 4], [13, 1, 3], [14, 2, 1], [16, 4, 0]] }]], more: ["Run up from below, then run down from above. Which one gives you more of a push?", "Take the run-up out every second bar: set Loop bars to 2 and leave it only in bar 2."], ok: (s, x) => { const n = [...x.bass.notes].sort((a, b) => a[0] - b[0]); return n.some((a, i) => i && a[0] % 16 > 8 && a[0] - n[i - 1][0] < 4 && Math.abs(a[2] - n[i - 1][2]) > 0 && Math.abs(a[2] - n[i - 1][2]) < 3); } },
    { t: 'Write two bars of your own', b: 'Set Loop bars to 2. Let bar 1 ask a question and bar 2 answer it: nearly the same, with another ending. Use anything from this lesson, and stop when you catch yourself nodding.', more: ["Change the sound. A bassline that still works in every sound is a strong one.", "Take out one note at a time until it breaks, then put the last one back."], ok: (s, x) => { const b = [0, 1].map(k => JSON.stringify(x.bass.notes.filter(n => n[0] >> 4 === k).map(n => [n[0] % 16, n[1], n[2]]))); return x.bass.len > 1 && b.every(v => v !== '[]') && b[0] !== b[1]; } }] }
];
