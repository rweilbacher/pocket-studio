# Synth recipes for a small beginner studio

One architecture covers all of it: 2 oscillators + sub + noise > low-pass filter > amp, with a filter envelope, an amp envelope and one LFO. Then drive, chorus, delay, reverb.
"Source" = given in the linked article. "Ours" = a suggested starting value, not from the source; tune by ear.

| Sound | Source says | Ours |
|---|---|---|
| Round mono bass | Saw 2 oct down; two squares 1 oct down, detuned about 10 cents opposite ways, a bit quieter. 24 dB low-pass at 120 Hz, resonance 25%, filter env depth 60%, decay 0.20 s, sustain 0. Amp sustain full. [MusicRadar](https://musicradar.com/how-to/minimoog-analogue-bass) | Amp release 0.1 s (source uses 1 s) |
| Acid bass | Saw full, sub at half. Resonance about 2 o'clock, large filter env amount, sustain 0, decay about a third, short releases, some glide, distortion after. [MusicRadar](https://musicradar.com/how-to/recreate-classic-acid-house-synth-riff-virtual-roland-sh-101) | Cutoff 300 Hz, decay 0.25 s, glide 60 ms |
| Warm 80s pad | Saw plus a square with variable pulse width, detuned 6 cents. 24 dB low-pass set low. Filter env attack 280 ms, decay 2.5 s, sustain 50%. Amp attack 300 ms, sustain full, release 730 ms. Reverb. [MusicRadar](https://www.musicradar.com/how-to/make-80s-synth-pad) | Cutoff 700 Hz, env depth about 1 octave |
| String machine | Two saws, second about 4 cents flat, slight LFO on the pitch of one, low-pass with no resonance, chorus on. [Sound On Sound](https://www.soundonsound.com/techniques/synthesizing-strings-pwm-string-sounds) | LFO 5 Hz, 4 cents; cutoff 2.5 kHz |
| Punchy 80s keys | Saw full plus saw an octave below at 75%. Cutoff 25%, env amount 60%, filter decay 60%, sustain 50%. Amp decay 60%, sustain 0, release 20%. Delay or reverb. [Attack](https://www.attackmagazine.com/technique/synth-secrets/versatile-80s-synth-keys/) | Amp decay 0.6 s |
| Pluck / arp | Any wave. Amp attack 0, short decay, some release; low-pass moved by a similarly shaped envelope. [MusicRadar](https://www.musicradar.com/news/15-essential-synth-patches) | Decay 0.2 s, release 0.15 s, dotted-eighth delay |
| Kick | 909 style: near-sine whose pitch falls after an instant attack, plus a short click and low-passed noise. [Sound On Sound](https://www.soundonsound.com/techniques/practical-bass-drum-synthesis) | 160 to 50 Hz in 60 ms, amp decay 0.35 s |
| Snare | Triangle with a slight pitch bend, plus a copy 12 semitones down, plus white noise, no sustain, light saturation. [MusicRadar](https://www.musicradar.com/news/15-essential-synth-patches) | Triangle at 330 Hz, tone decay 0.12 s, noise decay 0.18 s |
| Hi-hat | White noise through a high-pass or band-pass, attack/decay envelope; vary the decay for open and closed. [MusicRadar](https://www.musicradar.com/news/15-essential-synth-patches) | High-pass 7 kHz, closed 40 ms, open 300 ms |
