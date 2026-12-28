/* Sound workshop: turns a recipe into sound. Plain arithmetic, no browser audio, so the same recipe always gives the same samples.
   Pocket studio carries a copy of this file, so that a sound can be sent over as a small recipe.

   Workshop.render(recipe, rate) -> Float32Array, mono, as loud as it can be without distorting. It sounds at the note `recipe.note` (a midi number).

   recipe = { v: 1, name, note, dirt, crunch, wobble, room, layers: [{ on, src, level, pitch, bend, thick, tone, pluck, a, len }] }
   Everything runs 0 to 1, except pitch (semitones, -24 to 24) and bend (-1 to 1). tone: .5 is untouched, lower is darker, higher is thinner. */
var Workshop = (() => {
  const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const SOURCES = ['sine', 'triangle', 'saw', 'square', 'bell', 'noise'];
  const attack = n => .001 + n * n * 1.2, length = n => .03 * 2 ** (n * 7.1), lowCut = n => 16000 * 2 ** (-(.5 - n) * 14.6), highCut = n => 40 * 2 ** ((n - .5) * 15.2);
  const num = (v, d, a = 0, b = 1) => clamp(Number.isFinite(+v) ? +v : d, a, b);
  /* a recipe can come from storage or from another page, so take nothing for granted */
  function clean(r) {
    r = r && typeof r === 'object' ? r : {};
    return { v: 1, name: String(r.name ?? 'Sound').slice(0, 24), note: Math.round(num(r.note, 60, 24, 84)), dirt: num(r.dirt, 0), crunch: num(r.crunch, 0), wobble: num(r.wobble, 0), room: num(r.room, 0),
      layers: (Array.isArray(r.layers) ? r.layers : []).slice(0, 3).map(l => ({ on: l?.on !== false, src: SOURCES.includes(l?.src) ? l.src : 'sine', level: num(l?.level, .7), pitch: Math.round(num(l?.pitch, 0, -24, 24)), bend: num(l?.bend, 0, -1, 1), thick: num(l?.thick, 0), tone: num(l?.tone, .5), pluck: num(l?.pluck, 0), a: num(l?.a, 0), len: num(l?.len, .5) })) };
  }
  /* rounds off the corner of a saw or square, which would otherwise whistle */
  const blep = (p, d) => p < d ? (p /= d, p + p - p * p - 1) : p > 1 - d ? (p = (p - 1) / d, p * p + p + p + 1) : 0;

  function layer(l, note, wobble, rate, out, seed) {
    const A = attack(l.a), L = length(l.len), n = Math.min(out.length, Math.ceil((A + L) * rate)), base = 440 * 2 ** ((note + l.pitch - 69) / 12);
    const voices = l.src === 'noise' || l.thick < .02 ? [0] : [-1, .07, 1], vg = voices.length > 1 ? .5 : 1, ph = voices.map((_, i) => i * .37 % 1), pm = voices.map(() => 0), det = voices.map(v => 2 ** (v * l.thick * l.thick * 45 / 1200));
    const bendT = .012 + .1 * L, pluckT = .02 + .14 * L, level = l.level ** 1.6 * { sine: .8, triangle: .8, saw: .5, square: .42, bell: .7, noise: .6 }[l.src], steep = 5 - 3.6 * l.len ** 2;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1; let held = 0, hp = 1, f = base;
    const useLow = l.tone < .495 || l.pluck > .01, useHigh = l.tone > .505, k = 1 / (.7 + l.pluck * 2.2), low = lowCut(Math.min(.5, l.tone));
    let c1 = 0, c2 = 0, g = 0, a1 = 0, h1 = 0, h2 = 0, hg = 0, ha = 0; if (useHigh) { hg = Math.tan(Math.PI * Math.min(highCut(l.tone), rate * .45) / rate); ha = 1 / (1 + hg * (hg + 1.3)); }
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      if (!(i & 15)) {
        f = base * 2 ** ((l.bend * 36 * Math.exp(-t / bendT) + Math.sin(TAU * 5.5 * t) * wobble * wobble * 4) / 12);
        if (useLow) { const fc = clamp(low * 2 ** (-5.5 * l.pluck * (1 - Math.exp(-t / pluckT))), 60, rate * .45); g = Math.tan(Math.PI * fc / rate); a1 = 1 / (1 + g * (g + k)); }
      }
      let s = 0;
      if (l.src === 'noise') { hp += Math.min(1, f * 64 / rate); if (hp >= 1) { hp -= 1; held = rnd(); } s = held; }
      else for (let v = 0; v < ph.length; v++) {
        const d = Math.min(.45, f * det[v] / rate), p = ph[v];
        if (l.src === 'sine') s += Math.sin(TAU * p); else if (l.src === 'triangle') s += 1 - 4 * Math.abs(p - .5);
        else if (l.src === 'saw') s += 2 * p - 1 - blep(p, d); else if (l.src === 'square') s += (p < .5 ? 1 : -1) + blep(p, d) - blep((p + .5) % 1, d);
        else { s += Math.sin(TAU * p + (2.2 * Math.exp(-t / (.05 + L * .16)) + .25) * Math.sin(TAU * pm[v])); pm[v] = (pm[v] + Math.min(.45, d * 3.5)) % 1; }
        ph[v] = (p + d) % 1;
      }
      if (useLow) { const x = s - c2, b = a1 * (c1 + g * x), y = c2 + g * b; c1 = 2 * b - c1; c2 = 2 * y - c2; s = y; }
      if (useHigh) { const x = s - h2, b = ha * (h1 + hg * x), y = h2 + hg * b; h1 = 2 * b - h1; h2 = 2 * y - h2; s = s - 1.3 * b - y; }
      const x = (t - A) / L, e = x < 0 ? t / A : Math.exp(-steep * x) * Math.min(1, (1 - x) * 6);
      out[i] = s * e * vg * level;
    }
  }

  /* The whole sound, before it is made as loud as possible. `parts` gives every layer by itself as well, for the picture */
  function mix(recipe, rate, parts) {
    const r = clean(recipe), on = r.layers.map(l => l.on && l.level > .005), dry = Math.max(.05, ...r.layers.map((l, i) => on[i] ? attack(l.a) + length(l.len) : 0));
    const n = Math.ceil(Math.min(6, dry + (r.room > .01 ? .25 + r.room * 1.3 : 0)) * rate), out = new Float32Array(n);
    const each = r.layers.map((l, i) => { const b = new Float32Array(n); if (on[i]) { layer(l, r.note, r.wobble, rate, b, 7 + i * 1000); for (let k = 0; k < n; k++) out[k] += b[k]; } return b; });
    if (r.dirt > .01) { const g = 1 + r.dirt * r.dirt * 24, m = 1 / Math.tanh(g * .7) * .7; for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * g) * m; }
    if (r.crunch > .01) { const step = 1 + r.crunch * r.crunch * rate / 1800, q = 2 ** (9 - r.crunch * 6.2); let c = step, h = 0; for (let i = 0; i < n; i++) { if ((c += 1) >= step) { c -= step; h = Math.round(out[i] * q) / q; } out[i] = h; } }
    if (r.room > .01) { // echoes of different lengths feeding themselves, then smeared: a small hall
      const wet = new Float32Array(n), T = .25 + r.room * 1.3;
      for (const s of [.0297, .0371, .0411, .0437]) { const d = Math.round(s * rate), fb = 10 ** (-3 * s / T), b = new Float32Array(d); let lp = 0; for (let i = 0, p = 0; i < n; i++) { const y = b[p]; lp += .45 * (y - lp); b[p] = out[i] + lp * fb; wet[i] += y * .25; if (++p === d) p = 0; } }
      for (const s of [.005, .0017]) { const d = Math.round(s * rate), b = new Float32Array(d); for (let i = 0, p = 0; i < n; i++) { const y = b[p], x = wet[i] + y * .7; b[p] = x; wet[i] = y - x * .7; if (++p === d) p = 0; } }
      for (let i = 0; i < n; i++) out[i] = out[i] * (1 - r.room * .35) + wet[i] * r.room * .9;
    }
    const z = Math.min(n, Math.round(rate * .012)); for (let i = 0; i < z; i++) out[n - 1 - i] *= i / z;
    let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v)); if (peak > .95) for (let i = 0; i < n; i++) out[i] *= .95 / peak;
    return parts ? { out, each } : out;
  }
  function render(recipe, rate = 32000) { const o = mix(recipe, rate); let p = 0; for (const v of o) p = Math.max(p, Math.abs(v)); if (p > .001) for (let i = 0; i < o.length; i++) o[i] *= .9 / p; return o; }
  return { render, mix, clean, attack, length, lowCut, highCut, SOURCES };
})();
