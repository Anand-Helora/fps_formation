// Visée : gyroscope du téléphone, ou glisser au doigt / à la souris et flèches du clavier.
import * as THREE from 'three';

const Z = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);
const Q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // regarder par l'arrière du téléphone
const euler = new THREE.Euler();
const q0 = new THREE.Quaternion();
const qy = new THREE.Quaternion();
const qd = new THREE.Quaternion();
const haut = new THREE.Vector3();
const droite = new THREE.Vector3();
const rad = THREE.MathUtils.degToRad;

function angleEcran() {
  if (screen.orientation && typeof screen.orientation.angle === 'number') return rad(screen.orientation.angle);
  if (typeof window.orientation === 'number') return rad(window.orientation);
  return 0;
}

export class Visee {
  constructor(camera, zone) {
    this.camera = camera;
    this.zone = zone;
    this.mode = 'glisser';
    this.lacet = 0;
    this.tangage = 0;
    this.cible = new THREE.Quaternion();
    this.lecture = null;
    this.decalage = 0;
    this.pret = false;
    this.gyroRecu = false;
    // Orientation réelle du téléphone, lue au gyroscope : 'portrait', 'gauche' (haut du téléphone à gauche)
    // ou 'droite'. Sert quand l'écran ne pivote pas tout seul (rotation verrouillée).
    this.tenue = 'portrait';
    // Angle d'écran imposé (90, -90 ou null). Laissé à null : la vue 3D suit l'écran réel,
    // seule l'interface pivote quand la rotation est verrouillée.
    this.angleForce = null;
    this.touches = new Set();
    this.surTape = null;
    this._pointeurs();
    addEventListener('keydown', e => this.touches.add(e.key.toLowerCase()));
    addEventListener('keyup', e => this.touches.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.touches.clear());
  }

  _pointeurs() {
    const z = this.zone;
    let actif = null;
    z.addEventListener('pointerdown', ev => {
      if (this.mode === 'gyro') { this.surTape?.(); return; }
      actif = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, t: performance.now() };
      try { z.setPointerCapture(ev.pointerId); } catch (e) { /* rien */ }
    });
    z.addEventListener('pointermove', ev => {
      if (!actif || ev.pointerId !== actif.id) return;
      const k = rad(this.camera.fov) / Math.max(1, innerHeight);
      this.lacet += (ev.clientX - actif.x) * k;
      this.tangage = THREE.MathUtils.clamp(this.tangage + (ev.clientY - actif.y) * k, -1.45, 1.45);
      actif.x = ev.clientX;
      actif.y = ev.clientY;
    });
    const fin = ev => {
      if (!actif || ev.pointerId !== actif.id) return;
      const d = Math.hypot(ev.clientX - actif.x0, ev.clientY - actif.y0);
      if (d < 8 && performance.now() - actif.t < 350) this.surTape?.();
      actif = null;
    };
    z.addEventListener('pointerup', fin);
    z.addEventListener('pointercancel', () => { actif = null; });
  }

  // À appeler directement dans un clic : iOS n'accorde le gyroscope qu'à ce moment-là.
  demanderGyro() {
    const D = window.DeviceOrientationEvent;
    const M = window.DeviceMotionEvent;
    let demande;
    try {
      demande = D && typeof D.requestPermission === 'function' ? D.requestPermission() : Promise.resolve('granted');
    } catch (e) {
      demande = Promise.resolve('denied');
    }
    // Le suivi des déplacements utilise aussi l'accéléromètre : même autorisation sur iPhone.
    try { if (M && typeof M.requestPermission === 'function') M.requestPermission().catch(() => {}); } catch (e) { /* rien */ }
    // Même si la réponse n'est pas « granted », on écoute : certains navigateurs envoient quand même les mesures.
    return Promise.resolve(demande).catch(() => 'denied').then(() => {
      return new Promise(res => {
        const h = e => {
          if (e.alpha == null && e.beta == null) return;
          this.lecture = e;
          if (!this.gyroRecu) { this.gyroRecu = true; res(true); }
        };
        addEventListener('deviceorientation', h);
        setTimeout(() => {
          if (!this.gyroRecu) { removeEventListener('deviceorientation', h); res(false); }
        }, 1500);
      });
    });
  }

  utiliserGyro() { this.mode = 'gyro'; this.pret = false; }

  // Le cap actuel devient « devant ».
  recentrer() {
    if (this.mode !== 'gyro') { this.lacet = 0; this.tangage = 0; return; }
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.cible);
    this.decalage -= Math.atan2(-f.x, -f.z);
    this.pret = false;
  }

  update(dt) {
    if (this.lecture) {
      const L = this.lecture;
      euler.set(rad(L.beta || 0), rad(L.alpha || 0), -rad(L.gamma || 0), 'YXZ');
      qd.setFromEuler(euler).multiply(Q1);
      // Quel bord du téléphone pointe vers le haut ? (avec une marge, pour ne pas basculer sans arrêt)
      haut.set(0, 1, 0).applyQuaternion(qd);
      droite.set(1, 0, 0).applyQuaternion(qd);
      if (droite.y > 0.6) this.tenue = 'gauche';
      else if (droite.y < -0.6) this.tenue = 'droite';
      else if (haut.y > 0.6) this.tenue = 'portrait';
    }
    if (this.mode === 'suivi') return; // le moteur de suivi place lui-même la caméra
    if (this.mode === 'gyro' && this.lecture) {
      const angle = this.angleForce != null ? rad(this.angleForce) : angleEcran();
      this.cible.copy(qd).multiply(q0.setFromAxisAngle(Z, -angle));
      this.cible.premultiply(qy.setFromAxisAngle(Y, this.decalage));
      if (!this.pret) { this.camera.quaternion.copy(this.cible); this.pret = true; }
      else this.camera.quaternion.slerp(this.cible, 1 - Math.pow(1e-8, dt));
      return;
    }
    const T = this.touches, v = 1.6 * dt;
    if (T.has('arrowleft') || T.has('q') || T.has('a')) this.lacet += v;
    if (T.has('arrowright') || T.has('d')) this.lacet -= v;
    if (T.has('arrowup') || T.has('z') || T.has('w')) this.tangage += v;
    if (T.has('arrowdown') || T.has('s')) this.tangage -= v;
    this.tangage = THREE.MathUtils.clamp(this.tangage, -1.45, 1.45);
    euler.set(this.tangage, this.lacet, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);
  }
}
