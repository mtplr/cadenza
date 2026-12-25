// Sounds: recorded ticks (see vendor/LICENSES.md), synthesized bell and winding ratchet.

export const SLICE = 0.18; // seconds of each tick in ticks.wav; even slices are "tic", odd are "tac"
export const SLICES = 16;
export const TICKS_URL = "vendor/sounds/ticks.wav";

// each finish colors the sound a little differently
export const TIMBRES = {
  nero: { rate: 1, type: "peaking", frequency: 2600, gain: 0 },
  mogano: { rate: 0.94, type: "lowshelf", frequency: 700, gain: 4 },
  noce: { rate: 0.9, type: "peaking", frequency: 950, gain: 5 },
  avorio: { rate: 1.07, type: "highshelf", frequency: 3200, gain: 4 },
};

/** One tick at `time`. `count` picks tic or tac. */
export function playTick(context, destination, buffer, time, count, finish) {
  const timbre = TIMBRES[finish] ?? TIMBRES.nero;
  const side = count % 2;
  const variant = side + 2 * Math.floor((Math.random() * SLICES) / 2);
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  source.playbackRate.value = timbre.rate * (1 + (Math.random() - 0.5) * 0.008);
  filter.type = timbre.type;
  filter.frequency.value = timbre.frequency;
  filter.gain.value = timbre.gain;
  gain.gain.value = 0.94 + Math.random() * 0.1;
  source.connect(filter).connect(gain).connect(destination);
  source.start(time, variant * SLICE, SLICE);
}

/** Small metronome bell: inharmonic partials with their own decay. */
export function playBell(context, destination, time) {
  const partials = [[2093, 0.32, 0.9], [4186 * 1.19, 0.12, 0.35], [2093 * 2.76, 0.1, 0.25], [2101, 0.14, 0.7], [2093 * 5.4, 0.04, 0.1]];
  for (const [frequency, level, decay] of partials) {
    if (frequency >= context.sampleRate / 2) continue;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + decay);
    oscillator.connect(gain).connect(destination);
    oscillator.start(time);
    oscillator.stop(time + decay + 0.02);
  }
}

let noise = null;
/** One tooth of the winding ratchet. */
export function playRatchet(context, destination, time) {
  if (!noise || noise.sampleRate !== context.sampleRate) {
    noise = context.createBuffer(1, Math.round(context.sampleRate * 0.03), context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length / 9));
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = noise;
  filter.type = "bandpass";
  filter.frequency.value = 2400 + Math.random() * 600;
  filter.Q.value = 3;
  gain.gain.value = 0.7;
  source.connect(filter).connect(gain).connect(destination);
  source.start(time);
}
