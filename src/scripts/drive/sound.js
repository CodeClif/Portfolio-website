// All sound is made on the phone, so there is nothing to download.
export function createSound() {
  let ctx, out, engine, engineGain, muted = false;
  const tone = (type, from, to, length, volume, delay = 0) => {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + length);
  };
  return {
    wake() {
      if (!ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        ctx = new Audio();
        out = ctx.createGain(); out.connect(ctx.destination); out.gain.value = muted ? 0 : 1;
        engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 55;
        const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 340;
        engineGain = ctx.createGain(); engineGain.gain.value = 0;
        engine.connect(filter).connect(engineGain).connect(out);
        engine.start();
      }
      ctx.resume();
    },
    drive(speed) {
      if (!ctx) return;
      engine.frequency.setTargetAtTime(48 + speed * 5, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(speed > 0.5 ? 0.07 : 0.02, ctx.currentTime, 0.15);
    },
    horn() { for (const delay of [0, 0.2]) { tone('square', 415, 410, 0.15, 0.09, delay); tone('square', 330, 326, 0.15, 0.09, delay); } },
    bump(force) { tone('triangle', 150, 45, 0.18, Math.min(0.3, force / 50)); },
    found() { [523, 659, 784].forEach((f, i) => tone('sine', f, f, 0.25, 0.14, i * 0.09)); },
    splash() { tone('sawtooth', 600, 60, 0.5, 0.1); },
    off() { tone('sawtooth', 220, 30, 0.9, 0.16); },
    mute(on) { muted = on; if (out) out.gain.value = on ? 0 : 1; }
  };
}
