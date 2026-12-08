// מנוע צלילים פשוט ב-Web Audio API (עובד ללא קבצים חיצוניים)

const SoundFX = {
  ctx: null,
  muted: false,

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },

  tone(freq, duration = 0.12, type = "sine", volume = 0.12, slideTo = null) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  },

  teleport() {
    this.tone(240, 0.55, "sawtooth", 0.09, 1200);
    setTimeout(() => this.tone(600, 0.45, "sine", 0.12, 1600), 140);
  },

  siren() {
    this.tone(620, 0.25, "sawtooth", 0.09, 920);
    setTimeout(() => this.tone(920, 0.25, "sawtooth", 0.09, 620), 260);
    setTimeout(() => this.tone(620, 0.25, "sawtooth", 0.09, 920), 520);
  },

  emp() {
    this.tone(950, 0.45, "sine", 0.14, 120);
    setTimeout(() => this.tone(420, 0.3, "triangle", 0.12, 80), 90);
  },

  coin() {
    this.tone(880, 0.08, "triangle", 0.12);
    setTimeout(() => this.tone(1320, 0.16, "triangle", 0.12), 70);
  },

  hit() {
    this.tone(170, 0.12, "square", 0.12, 60);
  },

  crit() {
    this.tone(320, 0.09, "sawtooth", 0.14, 90);
    setTimeout(() => this.tone(540, 0.15, "square", 0.12, 180), 65);
  },

  win() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, 0.18, "triangle", 0.12), i * 100);
    });
  },

  lose() {
    const notes = [392, 330, 262];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, 0.2, "sawtooth", 0.08), i * 130);
    });
  },

  click() {
    this.tone(520, 0.05, "sine", 0.07);
  },

  danceNote(index) {
    const scale = [440, 523, 587, 659];
    this.tone(scale[index % scale.length], 0.12, "triangle", 0.13);
  },

  wrong() {
    this.tone(190, 0.18, "sawtooth", 0.1, 130);
  }
};
