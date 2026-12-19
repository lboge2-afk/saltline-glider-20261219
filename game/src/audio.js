// WebAudio vario tone + wind rush, generated, no assets.
export function makeAudio() {
  let ctx = null, osc = null, gain = null, wind = null, windGain = null;
  function start() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      osc = ctx.createOscillator(); gain = ctx.createGain();
      osc.type = 'sine'; gain.gain.value = 0;
      osc.connect(gain).connect(ctx.destination); osc.start();
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
      const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 700;
      windGain = ctx.createGain(); windGain.gain.value = 0.015;
      wind.connect(filter).connect(windGain).connect(ctx.destination); wind.start();
    } catch { ctx = null; }
  }
  addEventListener('pointerdown', start, { once: true });
  addEventListener('keydown', start, { once: true });
  return {
    update(g) {
      if (!ctx) return;
      const lift = g.vario;
      osc.frequency.value = 520 + Math.max(-2, lift) * 130;
      gain.gain.value = lift > 0.25 ? 0.045 : lift < -2.2 ? 0.02 : 0.006;
      windGain.gain.value = 0.008 + g.speed / 2600;
    },
  };
}
