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

  // Tir laser : un « piou » qui descend très vite, avec une résonance métallique.
  tir() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sortie = this._gain(0);
    this._env(sortie.gain, t, 0.42, 0.003, 0.24);
    // Résonance métallique : un écho très court qui se renvoie sur lui-même.
    const echo = this.ctx.createDelay(0.05);
    echo.delayTime.value = 0.0085;
    const retour = this.ctx.createGain();
    retour.gain.value = 0.55;
    echo.connect(retour);
    retour.connect(echo);
    echo.connect(sortie);
    const entree = this._filtre('bandpass', 1900, 0.7, sortie);
    entree.connect(echo);
    const d = 0.2 + Math.random() * 0.03;
    const f0 = 2600 + Math.random() * 400;
    this._osc('sawtooth', f0, t, d + 0.05, entree).frequency.exponentialRampToValueAtTime(170, t + d);
    const g2 = this._gain(0.5, entree);
    this._osc('square', f0 * 0.71, t, d + 0.05, g2).frequency.exponentialRampToValueAtTime(120, t + d * 0.9);
    const g3 = this._gain(0); this._env(g3.gain, t, 0.25, 0.001, 0.03);
    this._bruit(t, 0.04, this._filtre('highpass', 3000, 0.7, g3));
  }

  // Début de recharge : déclic puis bourdonnement qui monte.
  recharge(duree) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = this._gain(0); this._env(g.gain, t, 0.3, 0.001, 0.05);
    this._bruit(t, 0.06, this._filtre('bandpass', 2500, 3, g));
    const g2 = this._gain(0);
    g2.gain.setValueAtTime(0.0001, t + 0.08);
    g2.gain.exponentialRampToValueAtTime(0.09, t + 0.25);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    this._osc('triangle', 260, t + 0.08, duree, g2).frequency.exponentialRampToValueAtTime(1300, t + duree);
  }

  // Fin de recharge : double déclic.
  rechargeFin() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [0, 0.07].forEach((d, i) => {
      const g = this._gain(0); this._env(g.gain, t + d, i ? 0.35 : 0.25, 0.001, 0.05);
      this._bruit(t + d, 0.07, this._filtre('bandpass', i ? 1600 : 2800, 3, g));
    });
  }

  // Coup de mêlée : souffle et choc sourd.
  melee() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = this._gain(0); this._env(g.gain, t, 0.5, 0.02, 0.25);
    const f = this._filtre('bandpass', 400, 1.2, g);
    f.frequency.exponentialRampToValueAtTime(2200, t + 0.22);
    this._bruit(t, 0.3, f);
    const g2 = this._gain(0); this._env(g2.gain, t + 0.05, 0.8, 0.005, 0.3);
    this._osc('sine', 95, t + 0.05, 0.35, g2).frequency.exponentialRampToValueAtTime(38, t + 0.32);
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
