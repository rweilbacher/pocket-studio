/* Sound workshop: the sounds you start from, and the words. A `try` is one change to a starting sound: [button, change, what to listen for].
   In a change, '0.bend' means the bend of the first layer, and 'room' is a knob for the whole sound. */
const L = (src, o) => ({ on: true, src, level: .7, pitch: 0, bend: 0, thick: 0, tone: .5, pluck: 0, a: 0, len: .5, ...o });
const OFF = (src, o) => L(src, { on: false, ...o });
const STARTS = [
  { name: 'Kick', note: 36, layers: [L('sine', { level: 1, pitch: -4, bend: .6, len: .56 }), L('noise', { level: .35, pitch: 24, tone: .62, len: .04 }), OFF('triangle', { len: .4 })], dirt: .15,
    about: 'A kick is a plain, low tone that starts high and falls very fast. Your ear hears the fall as a thump. The second layer is a tiny click, so that you can hear it on small speakers.',
    tries: [['Take away the fall', { '0.bend': 0 }, 'The thump is gone. Only a low hum is left.'], ['Make it long', { '0.len': .8 }, 'Now it booms, like the kicks in hip-hop.'], ['Fall much further', { '0.bend': 1, '0.len': .66 }, 'It turns into a laser. Same idea, bigger number.']] },
  { name: 'Snare', note: 48, layers: [L('triangle', { level: .8, pitch: 6, bend: .2, len: .34 }), L('noise', { level: .8, pitch: 24, tone: .75, len: .44 }), OFF('noise', { tone: .9, len: .2 })], dirt: .2,
    about: 'A snare is two things at once: a short drum tone and a burst of noise, which is the rattle of the wires under a real drum.',
    tries: [['Only the drum', { '1.on': false }, 'Without the noise it is a small tom.'], ['Only the wires', { '0.on': false }, 'Without the tone it is nearly a clap.'], ['Put it in a hall', { room: .7 }, 'The big snare of the eighties.']] },
  { name: 'Hat', note: 60, layers: [L('noise', { level: .8, pitch: 24, tone: .95, len: .12 }), L('square', { level: .5, pitch: 23, thick: 1, tone: .97, len: .1 }), OFF('noise')],
    about: 'A hi-hat is noise with everything low taken out. The square layer adds a bit of metal.',
    tries: [['Open it', { '0.len': .5, '1.len': .42 }, 'Only the length changed. That is all an open hat is.'], ['Let the low part in', { '0.tone': .5 }, 'Now it is a burst of static, not a cymbal.']] },
  { name: 'Zap', note: 60, layers: [L('square', { level: .8, pitch: 0, bend: 1, len: .5 }), OFF('noise', { pitch: 12, len: .35 }), OFF('sine')], crunch: .25,
    about: 'The fall of the kick again, but slower and from much higher up. Old video games were built on this one trick.',
    tries: [['Turn it upside down', { '0.bend': -.7 }, 'It rises instead of falling: a jump, not a shot.'], ['Break it', { crunch: .8 }, 'Crunch throws away detail, like a very old computer.'], ['Add an explosion', { '1.on': true, '1.len': .7, '1.tone': .32 }, 'Dark noise underneath makes it land.']] },
  { name: 'Bass', note: 36, layers: [L('saw', { level: .8, thick: .3, tone: .42, pluck: .6, len: .74 }), L('sine', { level: .75, len: .74 }), OFF('square', { pitch: 12, level: .4 })], dirt: .3,
    about: 'The saw is the growl you notice, and the sine is the weight you feel. The growl gets darker as each note goes on, which makes it bouncy.',
    tries: [['Lose the weight', { '1.on': false }, 'Easy to miss on a phone, obvious on headphones.'], ['Stop the darkening', { '0.pluck': 0 }, 'It buzzes evenly now, more like an engine.'], ['Turn up the dirt', { dirt: .8 }, 'It gets louder in feeling, even at the same volume.']] },
  { name: 'Pluck', note: 60, layers: [L('saw', { level: .8, thick: .35, tone: .47, pluck: .75, len: .62 }), L('square', { level: .35, pitch: 12, tone: .4, pluck: .6, len: .5 }), OFF('sine')], room: .3,
    about: 'A plucked string is brightest at the very start and gets darker as it fades. The Pluck knob does exactly that.',
    tries: [['No pluck', { '0.pluck': 0, '1.pluck': 0 }, 'It is suddenly an organ that fades out.'], ['Come in slowly', { '0.a': .5, '1.a': .5 }, 'Without a sharp start, nobody hears a string.']] },
  { name: 'Bell', note: 60, layers: [L('bell', { level: .8, len: .88 }), L('sine', { level: .4, pitch: 24, len: .6 }), OFF('triangle')], room: .4,
    about: 'One wave shakes another very fast, and the result rings like metal. The high sine on top is the glint of the hammer.',
    tries: [['Shorten it', { '0.len': .45, '1.len': .3 }, 'A bell you stop with your hand becomes a wood block.'], ['Bend it a little', { wobble: .5 }, 'Now it is a music box with a tired spring.'], ['Two octaves down', { '0.pitch': -24, '1.pitch': 0 }, 'A gong.']] },
  { name: 'Flute', note: 60, layers: [L('triangle', { level: .8, tone: .4, a: .22, len: .85 }), L('noise', { level: .42, pitch: 12, tone: .7, a: .12, len: .7 }), OFF('sine', { pitch: 12 })], wobble: .32, room: .35,
    about: 'A soft wave, a little breath, and a gentle wobble. The breath is so quiet that you only notice it when it is gone.',
    tries: [['Hold the breath', { '1.on': false }, 'It turns from a player into a machine.'], ['Hold it still', { wobble: 0 }, 'The wobble was the hand of the player.']] },
  { name: 'Pad', note: 60, layers: [L('saw', { level: .7, thick: .7, tone: .32, a: .6, len: .97 }), L('triangle', { level: .6, pitch: -12, a: .5, len: .97 }), OFF('noise', { level: .3, tone: .6, a: .7, len: .95 })], room: .65,
    about: 'Three slightly different copies of a saw, slowly fading in. Together they sound like many players, because no two agree on the exact note.',
    tries: [['One player', { '0.thick': 0 }, 'Thin and still. The disagreement was the warmth.'], ['Start at once', { '0.a': 0, '1.a': 0 }, 'The same sound becomes an organ stab.'], ['Open the curtains', { '0.tone': .47 }, 'Brighter, and closer to you.']] },
  { name: 'Sea', note: 60, layers: [L('noise', { level: .8, pitch: 24, tone: .33, a: .85, len: .97 }), L('noise', { level: .3, pitch: 24, tone: .75, a: .95, len: .85 }), OFF('sine')], room: .5,
    about: 'Only noise, no notes at all. The dark layer is the water and the bright one is the foam, arriving a little later.',
    tries: [['Take away the foam', { '1.on': false }, 'The wave moves further out.'], ['Lower the noise', { '0.pitch': -18, '1.pitch': -18 }, 'Slow noise crumbles. Good for fire or footsteps.']] },
  { name: 'Empty', note: 60, layers: [L('sine', { len: .7 }), OFF('triangle'), OFF('noise')],
    about: 'One plain tone and nothing else. Change its wave, then add a second layer and see how far you get.', tries: [['Swap the wave for a saw', { '0.src': 'saw' }, 'Look at the picture: a saw is a whole ladder of tones.'], ['Add an octave', { '1.on': true, '1.pitch': 12 }, 'Two tones that far apart melt into one.']] }
];
/* key: [label, what it does]. The order here is the order on screen */
const SRC = { sine: ['Sine', 'Sine is one pure tone, soft and round. Good for weight.', 'M1 8C6-3 12-3 17 8S28 19 33 8'], triangle: ['Triangle', 'Triangle is a sine with a little edge, like a flute.', 'M1 8L9 2 25 14 33 8'], saw: ['Saw', 'Saw has every overtone in it, so it buzzes. It gives the Tone knob the most to work with.', 'M1 14L16 2V14L32 2V14'], square: ['Square', 'Square has every second overtone, so it sounds hollow, like an old game.', 'M1 14V2H12V14H23V2H33V14'], bell: ['Bell', 'Bell is one wave shaking another. It rings like metal or glass.', 'M1 8C3 0 5 0 7 8S10 14 12 8 14 4 17 8 20 11 22 8 25 6 33 8'], noise: ['Noise', 'Noise is every tone at once: wind, breath, cymbals. Its pitch sets how fine or coarse the grains are.', 'M1 8L4 3 6 13 9 5 12 10 14 1 17 12 20 6 22 14 25 4 28 11 30 5 33 9'] };
const GROUPS = [
  ['Pitch', [['pitch', 'Pitch', 'Pitch moves this layer up or down in half steps. 12 is one octave. Try 7 against another layer for a hollow, strong sound.'], ['bend', 'Bend', 'Bend starts the layer above its note and lets it fall. To the left it starts below and climbs.'], ['thick', 'Thick', 'Thick adds two copies that are slightly out of tune, so it sounds like a group.']]],
  ['Colour', [['tone', 'Tone', 'Tone in the middle changes nothing. To the left it takes away the high part and gets darker. To the right it takes away the low part and gets thinner.'], ['pluck', 'Pluck', 'Pluck makes the layer start bright and get darker quickly, like a string.']]],
  ['Shape', [['a', 'Fade in', 'Fade in is how long the layer takes to arrive. At zero it hits you, higher up it creeps in.'], ['len', 'Length', 'Length is how long the layer takes to die away.'], ['level', 'Loudness', 'Loudness is how much of this layer is in the sound.']]]
];
const WHOLE = [['dirt', 'Dirt', 'Dirt pushes the sound too hard, so it gets rough and dense, like a loud old amplifier.'], ['crunch', 'Crunch', 'Crunch throws away detail, like a cheap toy or a very old computer.'], ['wobble', 'Wobble', 'Wobble moves the pitch up and down, like a singer holding a note.'], ['room', 'Room', 'Room puts the sound in a hall. More room means a bigger hall and a longer tail.']];
