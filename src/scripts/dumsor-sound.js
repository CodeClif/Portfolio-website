// Every sound is made here in code: night insects, then the street waking up.
export function createDumsorSound() {
  let ctx, noise, insects;
  const noiseBurst = (at, { freq, q = 1, gain, attack = 0.02, length, type = 'bandpass', slide }) => {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain();
    src.buffer = noise; src.loop = true;
    filter.type = type; filter.Q.value = q; filter.frequency.setValueAtTime(freq, at);
    if (slide) filter.frequency.linearRampToValueAtTime(slide, at + length);
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(gain, at + attack);
    amp.gain.exponentialRampToValueAtTime(0.001, at + length);
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start(at, Math.random()); src.stop(at + length);
  };
  const voice = (at, pitch) => {
    const osc = ctx.createOscillator(), mouth = ctx.createBiquadFilter(), amp = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(pitch, at);
    osc.frequency.linearRampToValueAtTime(pitch * 1.5, at + 0.35);
    osc.frequency.linearRampToValueAtTime(pitch * 1.2, at + 1.3);
    mouth.type = 'bandpass'; mouth.frequency.value = 750 + Math.random() * 500; mouth.Q.value = 3;
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(0.07, at + 0.15);
    amp.gain.exponentialRampToValueAtTime(0.001, at + 1.5);
    osc.connect(mouth).connect(amp).connect(ctx.destination);
    osc.start(at); osc.stop(at + 1.6);
  };
  return {
    start() {
      if (ctx) return ctx.resume();
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      ctx = new Audio();
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      insects = setInterval(() => {
        for (let i = 0; i < 3; i++) noiseBurst(ctx.currentTime + 0.05 + i * 0.07, { freq: 4600, q: 30, gain: 0.12, attack: 0.005, length: 0.05 });
      }, 900);
    },
    powerBack() {
      if (!ctx) return;
      clearInterval(insects);
      const now = ctx.currentTime;
      noiseBurst(now, { freq: 120, type: 'lowpass', gain: 0.5, length: 0.4 });          // the thump
      for (let i = 0; i < 14; i++) voice(now + 0.35 + Math.random() * 0.5, 170 + Math.random() * 260);
      noiseBurst(now + 0.4, { freq: 900, q: 0.5, gain: 0.25, attack: 0.5, length: 3.2, slide: 1500 }); // the roar
    }
  };
}
