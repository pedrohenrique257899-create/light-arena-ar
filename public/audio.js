// Todos os sons são sintetizados no próprio aparelho (nenhum arquivo externo).
import { settings } from './settings.js';
let ctx, master, noise;

export function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  applyVolume();
}
export function applyVolume() { if (master) master.gain.value = settings.mute ? 0 : settings.volume; }

function burst(delay, dur, freq, gain, type = 'lowpass') {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource(); src.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.25), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random() * 0.5, dur);
}
function tone(delay, dur, from, to, gain, type = 'sine') {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur);
}
const click = (d, f = 2500) => burst(d, 0.04, f, 0.5, 'bandpass');

export const sfx = {
  shot(weapon, far = false) {
    const v = far ? 0.35 : 1;
    const [dur, freq, low] = { pistol: [0.18, 4200, 170], rifle: [0.14, 5200, 140], shotgun: [0.4, 2600, 100], sniper: [0.55, 3400, 85] }[weapon];
    burst(0, dur, freq, 0.9 * v);
    tone(0, dur * 0.8, low, 40, 0.8 * v, 'triangle');
    if (weapon === 'sniper') burst(0.12, 0.5, 900, 0.25 * v);
  },
  reload(ms) { const s = ms / 1000; click(s * 0.15, 1800); click(s * 0.55, 1200); click(s * 0.82, 3000); click(s * 0.88, 2200); },
  cycle() { click(0.25, 1500); click(0.42, 2600); },
  swap() { click(0, 1400); click(0.2, 2400); },
  empty() { click(0, 3500); },
  hit(head) { tone(0, 0.07, head ? 1900 : 1200, head ? 1900 : 1200, 0.25, 'square'); },
  hurt() { tone(0, 0.25, 220, 70, 0.6, 'sawtooth'); burst(0, 0.15, 700, 0.5); },
  ui() { tone(0, 0.05, 700, 900, 0.12); },
  beep(final) { tone(0, final ? 0.4 : 0.12, final ? 1000 : 600, final ? 1000 : 600, 0.3, 'square'); },
  result(win) { (win ? [392, 523, 659, 784] : [392, 330, 262, 196]).forEach((f, i) => tone(i * 0.16, 0.4, f, f, 0.3, 'triangle')); },
};
