// Tirs laser façon blaster : un trait lumineux (cœur blanc, halo rouge) qui voyage jusqu'à la cible.
// Le trait est un ruban toujours tourné vers la caméra, pour rester net sous tous les angles.
import * as THREE from 'three';

const LONGUEUR = 2.2;     // m, longueur du trait
// Largeur du ruban proportionnelle à la distance à la caméra : le trait garde la même épaisseur à l'écran.
const LARGEUR_PAR_METRE = 0.022;
const LARGEUR_MIN = 0.022;

// Texture du trait : u le long du trait (0 = queue, 1 = tête), v en travers.
function textureTrait() {
  const L = 128, H = 32;
  const c = document.createElement('canvas');
  c.width = L; c.height = H;
  const x = c.getContext('2d');
  const img = x.createImageData(L, H);
  const lisse = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  for (let j = 0; j < H; j++) {
    const v = Math.abs((j + 0.5) / H - 0.5) * 2; // 0 au centre, 1 au bord
    const coeur = 1 - lisse(0.12, 0.34, v);
    const halo = Math.pow(1 - v, 2);
    for (let i = 0; i < L; i++) {
      const u = (i + 0.5) / L;
      const long = lisse(0, 0.35, u) * (1 - lisse(0.93, 1, u));
      const k = (j * L + i) * 4;
      img.data[k] = 255;
      img.data[k + 1] = Math.round(40 + 215 * coeur);
      img.data[k + 2] = Math.round(25 + 230 * coeur);
      img.data[k + 3] = Math.round(255 * Math.min(1, Math.max(coeur, halo * 0.85)) * long);
    }
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function textureLueur() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,190,170,0.9)');
  g.addColorStop(0.55, 'rgba(255,60,30,0.45)');
  g.addColorStop(1, 'rgba(255,40,20,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _m = new THREE.Vector3();
const _cote = new THREE.Vector3();

export class Lasers {
  constructor(scene, vitesse) {
    this.scene = scene;
    this.vitesse = vitesse;
    this.liste = [];
    this.eclairs = [];
    this.mat = new THREE.MeshBasicMaterial({
      map: textureTrait(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    this.texLueur = textureLueur();
    this.matTete = new THREE.SpriteMaterial({ map: this.texLueur, color: 0xff6a50, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  }

  // depart en coordonnées de la scène ; arrivee est un point, ou une fonction qui renvoie la position
  // actuelle de la cible (le trait la suit si elle bouge). surArrivee est appelé quand le trait touche.
  tirer(depart, arrivee, surArrivee) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(12);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
    geo.setIndex([0, 2, 1, 2, 3, 1]);
    const m = new THREE.Mesh(geo, this.mat);
    m.frustumCulled = false;
    m.renderOrder = 5;
    this.scene.add(m);
    const cible = typeof arrivee === 'function' ? arrivee : (() => arrivee);
    // Boule lumineuse à la tête du trait : elle garde la même taille à l'écran jusqu'à l'impact.
    const tete = new THREE.Sprite(this.matTete);
    tete.renderOrder = 6;
    this.scene.add(tete);
    this.liste.push({ m, tete, pos, depart: depart.clone(), cible, dir: new THREE.Vector3(), dist: 0, fait: 0, arrive: false, surArrivee });
    this.eclair(depart, 0.18, 0.08);
  }

  eclair(pos, taille, duree) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.texLueur, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    s.position.copy(pos);
    s.scale.setScalar(taille);
    s.renderOrder = 6;
    this.scene.add(s);
    this.eclairs.push({ s, t: 0, duree, taille });
  }

  update(dt, camera) {
    for (let i = this.liste.length - 1; i >= 0; i--) {
      const b = this.liste[i];
      if (!b.arrive) {
        b.dir.copy(b.cible()).sub(b.depart);
        b.dist = b.dir.length();
        b.dir.normalize();
      }
      b.fait += this.vitesse * dt;
      const tete = Math.min(b.fait, b.dist);
      const queue = Math.max(0, Math.min(b.dist, b.fait - LONGUEUR));
      _a.copy(b.depart).addScaledVector(b.dir, queue);
      _b.copy(b.depart).addScaledVector(b.dir, tete);
      // Le ruban s'élargit perpendiculairement au trait et au regard de la caméra.
      _m.copy(_a).add(_b).multiplyScalar(0.5);
      _cote.copy(camera.position).sub(_m).cross(b.dir).normalize();
      const la = Math.max(LARGEUR_MIN, _a.distanceTo(camera.position) * LARGEUR_PAR_METRE) / 2;
      const lb = Math.max(LARGEUR_MIN, _b.distanceTo(camera.position) * LARGEUR_PAR_METRE) / 2;
      const p = b.pos;
      p[0] = _a.x - _cote.x * la; p[1] = _a.y - _cote.y * la; p[2] = _a.z - _cote.z * la;
      p[3] = _a.x + _cote.x * la; p[4] = _a.y + _cote.y * la; p[5] = _a.z + _cote.z * la;
      p[6] = _b.x - _cote.x * lb; p[7] = _b.y - _cote.y * lb; p[8] = _b.z - _cote.z * lb;
      p[9] = _b.x + _cote.x * lb; p[10] = _b.y + _cote.y * lb; p[11] = _b.z + _cote.z * lb;
      b.m.geometry.attributes.position.needsUpdate = true;
      b.tete.visible = !b.arrive;
      b.tete.position.copy(_b);
      b.tete.scale.setScalar(Math.max(0.09, _b.distanceTo(camera.position) * 0.05));
      if (!b.arrive && b.fait >= b.dist) {
        b.arrive = true;
        b.surArrivee?.(b.depart.clone().addScaledVector(b.dir, b.dist));
      }
      if (queue >= b.dist) {
        this.scene.remove(b.m, b.tete);
        b.m.geometry.dispose();
        this.liste.splice(i, 1);
      }
    }
    for (let i = this.eclairs.length - 1; i >= 0; i--) {
      const e = this.eclairs[i];
      e.t += dt;
      const k = 1 - e.t / e.duree;
      if (k <= 0) {
        this.scene.remove(e.s);
        e.s.material.dispose();
        this.eclairs.splice(i, 1);
        continue;
      }
      e.s.material.opacity = k;
      e.s.scale.setScalar(e.taille * (1 + (1 - k) * 0.6));
    }
  }

  vider() {
    for (const b of this.liste) { this.scene.remove(b.m, b.tete); b.m.geometry.dispose(); }
    for (const e of this.eclairs) { this.scene.remove(e.s); e.s.material.dispose(); }
    this.liste.length = 0;
    this.eclairs.length = 0;
  }
}
