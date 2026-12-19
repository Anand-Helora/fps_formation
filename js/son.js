// Sons du jeu, tous fabriqués en direct avec Web Audio (aucun fichier son).
export class Son {
  constructor() {
    this.ctx = null;
    this.coupe = false;
    this.amb = null;
  }

  // À appeler dans un clic : iOS n'autorise le son qu'après un geste.
  demarrer() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    if (!this.ctx) {
      this.ctx = new C();
      const comp = this.ctx.createDynamicsCompressor();
      comp.connect(this.ctx.destination);
      this.maitre = this.ctx.createGain();
      this.maitre.gain.value = this.coupe ? 0 : 0.8;
      this.maitre.connect(comp);
      const n = this.ctx.sampleRate;
      this.tampon = this.ctx.createBuffer(1, n, n);
      const d = this.tampon.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  couper(c) {
    this.coupe = c;
    if (this.maitre) this.maitre.gain.value = c ? 0 : 0.8;
  }

  _gain(v, dest) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    g.connect(dest || this.maitre);
    return g;
  }

  _env(param, t, pic, att, dec) {
    param.setValueAtTime(0.0001, t);
    param.exponentialRampToValueAtTime(pic, t + att);
    param.exponentialRampToValueAtTime(0.0001, t + att + dec);
  }

  _bruit(t, dur, dest) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.tampon;
    s.loop = true;
    s.connect(dest);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur);
    return s;
  }

  _osc(type, f, t, dur, dest) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.connect(dest);
    o.start(t);
    o.stop(t + dur);
    return o;
  }

  _filtre(type, f, q, dest) {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(dest);
    return b;
  }

  tir() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = this._gain(0); this._env(g.gain, t, 0.45, 0.004, 0.12);
    this._bruit(t, 0.16, this._filtre('bandpass', 2400, 0.8, g));
    const g2 = this._gain(0); this._env(g2.gain, t, 0.6, 0.003, 0.16);
    this._osc('sine', 160, t, 0.2, g2).frequency.exponentialRampToValueAtTime(45, t + 0.16);
    const g3 = this._gain(0); this._env(g3.gain, t, 0.1, 0.002, 0.08);
    this._osc('square', 1400, t, 0.1, g3).frequency.exponentialRampToValueAtTime(500, t + 0.08);
  }

  vide() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = this._gain(0); this._env(g.gain, t, 0.15, 0.002, 0.03);
    this._osc('square', 900, t, 0.05, g);
  }

  impact() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = this._gain(0); this._env(g.gain, t, 0.22, 0.005, 0.14);
    this._osc('sawtooth', 1100, t, 0.16, this._filtre('bandpass', 1500, 2, g)).frequency.exponentialRampToValueAtTime(260, t + 0.14);
  }

  mort() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = this._gain(0); this._env(g.gain, t, 0.35, 0.02, 0.6);
    const f = this._filtre('lowpass', 3000, 1, g);
    f.frequency.exponentialRampToValueAtTime(200, t + 0.6);
    this._bruit(t, 0.7, f);
    const g2 = this._gain(0); this._env(g2.gain, t, 0.22, 0.03, 0.65);
    const o = this._osc('triangle', 330, t, 0.75, g2);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.7);
  }

  degats(fort) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = this._gain(0); this._env(g.gain, t, 0.9, 0.005, 0.5);
    this._osc('sine', 70, t, 0.55, g).frequency.exponentialRampToValueAtTime(35, t + 0.5);
    const g2 = this._gain(0); this._env(g2.gain, t, 0.5, 0.005, 0.35);
    this._bruit(t, 0.4, this._filtre('lowpass', 600, 1, g2));
    if (fort) {
      const g3 = this._gain(0); this._env(g3.gain, t, 0.35, 0.01, 0.9);
      this._osc('sawtooth', 48, t, 1, this._filtre('lowpass', 400, 4, g3));
    }
  }

  grappin() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = this._gain(0); this._env(g.gain, t, 0.25, 0.005, 0.18);
    this._osc('triangle', 260, t, 0.2, g).frequency.exponentialRampToValueAtTime(1300, t + 0.18);
  }

  bonus() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [660, 990, 1320].forEach((f, i) => {
      const g = this._gain(0); this._env(g.gain, t + i * 0.08, 0.2, 0.01, 0.25);
      this._osc('sine', f, t + i * 0.08, 0.3, g);
    });
  }

  // Chuchotement placé à gauche ou à droite (pan entre -1 et 1).
  murmure(pan) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    let sortie = this.maitre;
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(this.maitre);
      sortie = p;
    }
    const g = this._gain(0, sortie);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.25);
    g.gain.linearRampToValueAtTime(0.35, t + 0.9);
    g.gain.linearRampToValueAtTime(0.0001, t + 1.4);
    const mod = this._gain(0.5, g);
    const lfo = this._osc('sine', 6.5, t, 1.5, this._gain(0.5, mod.gain));
    lfo.frequency.linearRampToValueAtTime(9, t + 1.4);
    const a = this._filtre('bandpass', 900, 5, mod);
    const b = this._filtre('bandpass', 2600, 6, mod);
    this._bruit(t, 1.5, a);
    this._bruit(t, 1.5, b);
  }

  battement(force) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [0, 0.2].forEach((d, i) => {
      const g = this._gain(0); this._env(g.gain, t + d, (i ? 0.6 : 1) * force, 0.01, 0.16);
      this._osc('sine', 55, t + d, 0.2, g);
    });
  }

  vague() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [110, 164.8, 220.4].forEach((f, i) => {
      const g = this._gain(0); this._env(g.gain, t, 0.25 / (i + 1), 0.02, 2.2);
      this._osc('sine', f, t, 2.4, g);
    });
  }

  ambiance(on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (on && !this.amb) {
      const g = this._gain(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.07, t + 2);
      const o1 = this.ctx.createOscillator(); o1.frequency.value = 55; o1.connect(g); o1.start();
      const o2 = this.ctx.createOscillator(); o2.frequency.value = 58.3; o2.connect(g); o2.start();
      const n = this.ctx.createBufferSource(); n.buffer = this.tampon; n.loop = true;
      n.connect(this._filtre('lowpass', 260, 1, this._gain(0.4, g))); n.start();
      this.amb = { g, sources: [o1, o2, n] };
    } else if (!on && this.amb) {
      const { g, sources } = this.amb;
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0, t, 0.3);
      sources.forEach(s => s.stop(t + 1.5));
      this.amb = null;
    }
  }
}
