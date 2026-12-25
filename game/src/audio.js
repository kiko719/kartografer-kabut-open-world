// Tiny original WebAudio chimes: a plucked note per charted landmark,
// a soft splash for the skiff. Created lazily on the first key or click,
// so the page never makes sound uninvited.
let ctx = null;

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function pluck(freq, when, gain = 0.12) {
  const c = ensure(); if (!c) return;
  const osc = c.createOscillator(); const amp = c.createGain();
  osc.type = 'triangle'; osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, c.currentTime + when);
  amp.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + when + 0.9);
  osc.connect(amp).connect(c.destination);
  osc.start(c.currentTime + when); osc.stop(c.currentTime + when + 1);
}

/** Pentatonic stamp: higher with each landmark charted. */
export function chartChime(count) {
  const scale = [523.25, 587.33, 659.25, 783.99, 880.0];
  pluck(scale[Math.min(count - 1, 4)] || 523.25, 0);
  pluck((scale[Math.min(count - 1, 4)] || 523.25) * 2, 0.09, 0.05);
}

export function winFanfare() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => pluck(f, i * 0.16, 0.14));
}

export function splash() { pluck(196, 0, 0.07); pluck(147, 0.08, 0.05); }
