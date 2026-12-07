// Kapadokya Balon Avcısı - Web Audio API sentezleyici ses motoru
// Gerçek ses dosyası yok; tüm efektler ve müzik osilatörlerle üretilir.
const SoundEngine = (() => {
  let ctx = null;
  let muted = false;
  let musicNodes = [];
  let musicTimer = null;
  let musicStep = 0;

  function getCtx() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function env(gainNode, t0, attack, hold, release, peak) {
    gainNode.gain.setValueAtTime(0, t0);
    gainNode.gain.linearRampToValueAtTime(peak, t0 + attack);
    gainNode.gain.setValueAtTime(peak, t0 + attack + hold);
    gainNode.gain.linearRampToValueAtTime(0, t0 + attack + hold + release);
  }

  function burnerWhoosh() {
    if (muted) return;
    const c = getCtx();
    const t0 = c.currentTime;
    const noise = c.createBufferSource();
    const bufSize = c.sampleRate * 0.4;
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
    noise.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, t0);
    filter.frequency.linearRampToValueAtTime(300, t0 + 0.4);
    filter.Q.value = 0.8;
    const gain = c.createGain();
    env(gain, t0, 0.02, 0.1, 0.28, 0.35);
    noise.connect(filter); filter.connect(gain); gain.connect(c.destination);
    noise.start(t0); noise.stop(t0 + 0.42);
  }

  function coinChime() {
    if (muted) return;
    const c = getCtx();
    const t0 = c.currentTime;
    [880, 1318, 1760].forEach((f, i) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      env(gain, t0 + i * 0.05, 0.01, 0.05, 0.18, 0.22);
      osc.connect(gain); gain.connect(c.destination);
      osc.start(t0 + i * 0.05); osc.stop(t0 + i * 0.05 + 0.3);
    });
  }

  function shieldSound() {
    if (muted) return;
    const c = getCtx();
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, t0);
    osc.frequency.exponentialRampToValueAtTime(1200, t0 + 0.3);
    env(gain, t0, 0.02, 0.1, 0.25, 0.3);
    osc.connect(gain); gain.connect(c.destination);
    osc.start(t0); osc.stop(t0 + 0.4);
  }

  function collisionSound() {
    if (muted) return;
    const c = getCtx();
    const t0 = c.currentTime;
    const noise = c.createBufferSource();
    const bufSize = c.sampleRate * 0.3;
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1);
    noise.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, t0);
    filter.frequency.exponentialRampToValueAtTime(80, t0 + 0.3);
    const gain = c.createGain();
    env(gain, t0, 0.005, 0.05, 0.25, 0.5);
    noise.connect(filter); filter.connect(gain); gain.connect(c.destination);
    noise.start(t0); noise.stop(t0 + 0.32);

    const osc = c.createOscillator();
    const g2 = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, t0);
    osc.frequency.exponentialRampToValueAtTime(40, t0 + 0.3);
    env(g2, t0, 0.005, 0.05, 0.25, 0.3);
    osc.connect(g2); g2.connect(c.destination);
    osc.start(t0); osc.stop(t0 + 0.32);
  }

  function gameOverSound() {
    if (muted) return;
    const c = getCtx();
    const t0 = c.currentTime;
    [440, 370, 294, 220].forEach((f, i) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      env(gain, t0 + i * 0.15, 0.01, 0.1, 0.2, 0.25);
      osc.connect(gain); gain.connect(c.destination);
      osc.start(t0 + i * 0.15); osc.stop(t0 + i * 0.15 + 0.3);
    });
  }

  // Anadolu/Kapadokya esintili pentatonik döngü müziği
  const scale = [293.66, 329.63, 349.23, 392.00, 440.00, 493.88, 523.25]; // D dorian-ish
  function playMelodyStep() {
    if (muted) return;
    const c = getCtx();
    const t0 = c.currentTime;
    const note = scale[Math.floor(Math.random() * scale.length)] / 2;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = note;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1200;
    env(gain, t0, 0.05, 0.25, 0.6, 0.06);
    osc.connect(filter); filter.connect(gain); gain.connect(c.destination);
    osc.start(t0); osc.stop(t0 + 0.9);

    // drone pad every 4 steps
    if (musicStep % 4 === 0) {
      const drone = c.createOscillator();
      const dgain = c.createGain();
      drone.type = 'triangle';
      drone.frequency.value = 73.42; // low D
      env(dgain, t0, 0.3, 1.2, 1.5, 0.05);
      drone.connect(dgain); dgain.connect(c.destination);
      drone.start(t0); drone.stop(t0 + 3);
    }
    musicStep++;
  }

  function startMusic() {
    stopMusic();
    musicStep = 0;
    musicTimer = setInterval(playMelodyStep, 850);
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  function vibrate(pattern) {
    if (navigator.vibrate) navigator.vibrate(pattern);
  }

  function setMuted(m) { muted = m; if (m) stopMusic(); }
  function isMuted() { return muted; }

  return {
    burnerWhoosh, coinChime, shieldSound, collisionSound, gameOverSound,
    startMusic, stopMusic, vibrate, setMuted, isMuted, unlock: getCtx
  };
})();
