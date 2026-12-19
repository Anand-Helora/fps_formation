// Spectres, bonus et particules.
import * as THREE from 'three';
import { SPECTRES, ORDRE, JOUEUR, HAUTEUR_YEUX } from './config.js';

// Le sol est à y = 0 et les yeux du joueur à HAUTEUR_YEUX (y monte avec le joueur en suivi des déplacements).
export const SOL = 0;
// Position du joueur (celle de la caméra), mise à jour à chaque image par main.js.
export const joueur = new THREE.Vector3(0, HAUTEUR_YEUX, 0);

// ---------- Shader : retire le fond vert en direct et gère éclairs, fondu, dissolution ----------
const VERT = /* glsl */`
uniform float uSecousse;
uniform float uOndule;
uniform float uTemps;
varying vec2 vUv;
varying float vMondeY;
void main() {
  vUv = uv;
  vec3 p = position;
  float tete = smoothstep(0.6, 0.78, uv.y);
  p.x += uSecousse * tete;
  p.x += sin(uTemps * 2.3 + uv.y * 6.0) * uOndule * uv.y;
  vec4 m = modelMatrix * vec4(p, 1.0);
  vMondeY = m.y;
  gl_Position = projectionMatrix * viewMatrix * m;
}`;

const FRAG = /* glsl */`
uniform sampler2D map;
uniform float uCle;
uniform float uDesat;
uniform float uFlash;
uniform float uOpacite;
uniform float uDissolve;
uniform float uTemps;
uniform float uSol;
uniform vec3 uTeinte;
varying vec2 vUv;
varying float vMondeY;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bruit(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  if (vMondeY < uSol) discard;
  vec4 c = texture2D(map, vUv);
  float a = c.a;
  if (uCle > 0.5) {
    float m = max(c.r, c.b);
    float k = c.g - m;
    a *= 1.0 - smoothstep(0.0706, 0.2353, k);
    if (k > 0.0706) c.g = m; else if (k > 0.0) c.g -= k * 0.7;
  }
  float l = dot(c.rgb, vec3(0.3, 0.59, 0.11));
  c.rgb = mix(c.rgb, vec3(l), uDesat);
  c.rgb *= uTeinte;
  c.rgb = mix(c.rgb, vec3(1.0, 0.96, 0.92), uFlash);
  a *= smoothstep(0.0, 0.025, vUv.y) * smoothstep(0.0, 0.02, vUv.x) * smoothstep(1.0, 0.98, vUv.x) * smoothstep(1.0, 0.975, vUv.y);
  if (uDissolve > 0.0) {
    float n = bruit(vUv * 18.0 + uTemps * 0.3);
    float t = uDissolve * 1.15;
    if (n < t) discard;
    float bord = smoothstep(t, t + 0.08, n);
    c.rgb = mix(vec3(0.55, 0.9, 1.0) * 2.0, c.rgb, bord);
  }
  a *= uOpacite;
  if (a < 0.03) discard;
  gl_FragColor = vec4(c.rgb, a);
}`;

// ---------- Médias : une réserve de vidéos par spectre, réutilisées d'une apparition à l'autre ----------
const reserves = {};
const images = {};
const geometries = {};

function creerVideo(src) {
  const v = document.createElement('video');
  v.src = src;
  v.muted = true;
  v.defaultMuted = true;
  v.loop = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.setAttribute('muted', '');
  v.setAttribute('playsinline', '');
  v.setAttribute('webkit-playsinline', '');
  const tex = new THREE.VideoTexture(v);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  v._tex = tex;
  return v;
}

function attendre(el, evenement, delai) {
  return new Promise(res => {
    let fini = false;
    const ok = () => { if (!fini) { fini = true; res(); } };
    el.addEventListener(evenement, ok, { once: true });
    el.addEventListener('error', ok, { once: true });
    setTimeout(ok, delai);
  });
}

export async function prechargerMedias(progression) {
  let n = 0;
  await Promise.all(ORDRE.map(async type => {
    const def = SPECTRES[type];
    if (def.image) {
      const img = new Image();
      img.src = def.fichier;
      await attendre(img, 'load', 10000);
      const tex = new THREE.Texture(img);
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      images[type] = { img, tex };
    } else {
      const v = creerVideo(def.fichier);
      (reserves[type] ||= []).push(v);
      v.load();
      await attendre(v, 'loadeddata', 10000);
    }
    progression?.(++n, ORDRE.length);
  }));
}

function prendreVideo(type) {
  const r = (reserves[type] ||= []);
  const v = r.pop() || creerVideo(SPECTRES[type].fichier);
  const lancer = () => {
    try { if (v.duration) v.currentTime = Math.random() * v.duration * 0.8; } catch (e) { /* rien */ }
  };
  if (v.readyState >= 1) lancer(); else v.addEventListener('loadedmetadata', lancer, { once: true });
  v.play().catch(() => {});
  return v;
}

function rendreVideo(type, v) {
  v.pause();
  (reserves[type] ||= []).push(v);
}

function geometrie(type, aspect) {
  if (!geometries[type]) {
    const h = SPECTRES[type].hauteur;
    geometries[type] = new THREE.PlaneGeometry(h * aspect, h, 1, 24);
  }
  return geometries[type];
}

// ---------- Test de tir au pixel près : on ne touche que le corps, pas le vide autour ----------
const tampon = document.createElement('canvas');
tampon.width = 76;
tampon.height = 104;
const tctx = tampon.getContext('2d', { willReadFrequently: true });

function ellipse(uv) {
  const x = (uv.x - 0.5) / 0.32, y = (uv.y - 0.5) / 0.45;
  return x * x + y * y < 1;
}

// Image réduite du spectre (76 × 104), lue une seule fois par tir et réutilisée pour tous les rayons.
function masque(s, cache) {
  if (cache && cache.has(s)) return cache.get(s);
  let d = null;
  const m = s.media;
  const pret = s.def.image ? (m.complete && m.naturalWidth) : m.readyState >= 2;
  if (pret) {
    try {
      tctx.clearRect(0, 0, 76, 104);
      tctx.drawImage(m, 0, 0, 76, 104);
      d = tctx.getImageData(0, 0, 76, 104).data;
    } catch (e) { d = null; }
  }
  if (cache) cache.set(s, d);
  return d;
}

// Le point visé (uv sur l'image du spectre) tombe-t-il sur son corps, et non sur le vide autour ?
export function estOpaque(s, uv, cache) {
  if (!uv) return true;
  const d = masque(s, cache);
  if (!d) return ellipse(uv);
  const x = Math.round(uv.x * 75), y = Math.round((1 - uv.y) * 103);
  for (let j = Math.max(0, y - 2); j <= Math.min(103, y + 2); j++) {
    for (let i = Math.max(0, x - 2); i <= Math.min(75, x + 2); i++) {
      const k = (j * 76 + i) * 4;
      let a = d[k + 3] / 255;
      if (!s.def.image) {
        const g = d[k + 1] - Math.max(d[k], d[k + 2]);
        a *= g > 60 ? 0 : (g > 18 ? (60 - g) / 42 : 1);
      }
      if (a > 0.5) return true;
    }
  }
  return false;
}

// ---------- Spectre ----------
// Chaque spectre a une position fixe dans la pièce (x, z). À chaque image, on recalcule sa distance (r)
// et sa direction (ang) par rapport au joueur : si le joueur se déplace, le spectre reste où il est,
// puis reprend sa marche vers la nouvelle position du joueur.
export class Spectre {
  constructor(scene, type, opts = {}) {
    this.scene = scene;
    this.type = type;
    this.def = SPECTRES[type];
    this.leurre = !!opts.leurre;
    this.pv = this.leurre ? 1 : this.def.pv;
    this.etat = 'approche';
    this.t = 0;
    this.cycle = Math.random();
    this.sens = Math.random() < 0.5 ? -1 : 1;
    this.chuchote = 1.5 + Math.random() * 2;
    this.poussee = 0;
    this.etourdi = 0;

    let tex, aspect;
    if (this.def.image) {
      const im = images[type];
      this.media = im.img;
      tex = im.tex;
      aspect = (im.img.naturalWidth || 3) / (im.img.naturalHeight || 4);
    } else {
      this.media = prendreVideo(type);
      tex = this.media._tex;
      aspect = 456 / 624;
    }
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: tex },
        uCle: { value: this.def.image ? 0 : 1 },
        uDesat: { value: this.def.desat || 0 },
        uFlash: { value: 0 },
        uOpacite: { value: 0 },
        uDissolve: { value: 0 },
        uTemps: { value: Math.random() * 100 },
        uSecousse: { value: 0 },
        uOndule: { value: this.def.image ? 0.03 : 0 },
        uSol: { value: SOL - 0.02 },
        uTeinte: { value: new THREE.Vector3(1, 1, 1) }
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false
    });
    this.mesh = new THREE.Mesh(geometrie(type, aspect), this.mat);
    this.mesh.userData.spectre = this;
    scene.add(this.mesh);

    this.h = this.def.hauteur;
    this.yBase = SOL + this.h / 2;
    this.y = this.yBase;
    this.r = opts.r ?? 12 + Math.random() * 4;
    this.ang = opts.ang ?? Math.random() * Math.PI * 2;
    if (this.def.comportement === 'sol') {
      this.r = opts.r ?? 8 + Math.random() * 3;
      this.y = SOL - this.h / 2;
    } else if (this.def.comportement === 'statue') {
      this.r = opts.r ?? 6 + Math.random() * 2;
      this.y = SOL + 3.0 + this.h / 2;
    }
    this.placer();
  }

  // Distance et direction par rapport au joueur, à partir de la position dans la pièce.
  situer() {
    const dx = this.x - joueur.x, dz = this.z - joueur.z;
    this.r = Math.hypot(dx, dz);
    this.ang = Math.atan2(dx, -dz);
  }

  // Position dans la pièce à partir de la distance et de la direction.
  placer() {
    this.x = joueur.x + Math.sin(this.ang) * this.r;
    this.z = joueur.z - Math.cos(this.ang) * this.r;
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.lookAt(joueur.x, this.y + (joueur.y - this.y) * 0.55, joueur.z);
  }

  // Renvoie 'touche' quand il frappe le joueur, 'fini' quand il peut être retiré.
  update(dt, ctx) {
    this.t += dt;
    const u = this.mat.uniforms;
    u.uTemps.value += dt;
    u.uFlash.value = Math.max(0, u.uFlash.value - dt * 6);
    this.situer();

    if (this.etat === 'mort') {
      this.mort += dt;
      u.uDissolve.value = Math.min(1, this.mort / 0.6);
      this.r += dt * 0.6;
      this.placer();
      return this.mort > 0.65 ? 'fini' : null;
    }
    if (this.etat === 'attaque') {
      this.attaque += dt;
      const k = Math.min(1, this.attaque / 0.3);
      this.r = Math.max(0.6, this.rAttaque - 0.6 * k * k);
      u.uTeinte.value.set(1, 1, 1);
      this.placer();
      if (this.attaque >= 0.3 && !this.aFrappe) { this.aFrappe = true; return 'touche'; }
      return null;
    }

    u.uOpacite.value = Math.min(1, u.uOpacite.value + dt * 1.2);

    // Repoussé par la mêlée : il recule, puis reste étourdi un instant.
    if (this.poussee > 0) {
      const d = Math.min(this.poussee, dt * 14);
      this.r += d;
      this.poussee -= d;
    }
    if (this.etourdi > 0) {
      this.etourdi -= dt;
      u.uSecousse.value = Math.random() < 0.4 ? (Math.random() - 0.5) * 0.12 : u.uSecousse.value * 0.7;
      this.placer();
      return null;
    }

    const v = this.def.vitesse * (ctx.multVitesse || 1);
    switch (this.def.comportement) {
      case 'saccade': {
        this.cycle += dt;
        const p = this.cycle % 1.65;
        if (p < 1.1) { this.r -= v * 1.35 * dt; u.uSecousse.value *= 0.8; }
        else if (Math.random() < 0.3) u.uSecousse.value = (Math.random() - 0.5) * 0.1;
        break;
      }
      case 'sol':
        this.r -= v * dt;
        if (this.y < this.yBase) this.y = Math.min(this.yBase, this.y + dt * 0.6);
        break;
      case 'bonds': {
        this.cycle += dt;
        const p = this.cycle % 0.8;
        if (p < 0.45) {
          this.r -= v * 1.8 * dt;
          this.y = this.yBase + 0.35 * Math.sin(Math.PI * p / 0.45);
        } else this.y = this.yBase;
        break;
      }
      case 'statue': {
        if (ctx.estVu(this.mesh.position, 0.9)) {
          if (!this.media.paused) this.media.pause();
        } else {
          if (this.media.paused) this.media.play().catch(() => {});
          this.r -= v * dt;
          this.y += (this.yBase - this.y) * Math.min(1, dt * 0.9);
        }
        break;
      }
      case 'spirale': {
        const w = Math.min(1.2, v / Math.max(this.r, 1) * 0.9);
        this.ang += w * dt * this.sens;
        this.r -= v * 0.5 * dt;
        this.chuchote -= dt;
        if (this.chuchote <= 0) {
          this.chuchote = 3 + Math.random() * 3;
          ctx.audio?.murmure(ctx.pan(this.mesh.position));
        }
        break;
      }
      default:
        this.r -= v * dt;
    }
    this.placer();
    const proche = THREE.MathUtils.clamp(1 - (this.r - 2) / 12, 0, 1);
    const t = 0.55 + 0.45 * proche;
    u.uTeinte.value.set(t, t, t);

    if (this.r <= JOUEUR.porteeAttaque) {
      this.etat = 'attaque';
      this.rAttaque = this.r;
      this.attaque = 0;
      if (!this.def.image && this.media.paused) this.media.play().catch(() => {});
    }
    return null;
  }

  // Un tir l'atteint. Renvoie true s'il est détruit.
  toucher() {
    this.mat.uniforms.uFlash.value = 1;
    this.pv -= 1;
    if (this.etat === 'approche') this.poussee += 0.35;
    if (this.pv <= 0) { this.mourir(); return true; }
    return false;
  }

  // Coup de mêlée : recul et étourdissement. Interrompt une attaque en cours.
  repousser(distance, duree) {
    if (this.etat === 'mort') return;
    if (this.etat === 'attaque') { this.etat = 'approche'; this.aFrappe = false; }
    this.poussee = Math.max(this.poussee, distance);
    this.etourdi = Math.max(this.etourdi, duree);
    this.mat.uniforms.uFlash.value = 0.6;
  }

  mourir() {
    if (this.etat === 'mort') return;
    this.etat = 'mort';
    this.mort = 0;
  }

  pause(p) {
    if (this.def.image) return;
    if (p) this.media.pause();
    else if (!(this.def.comportement === 'statue' && this.etat === 'approche')) this.media.play().catch(() => {});
  }

  detruire() {
    this.scene.remove(this.mesh);
    this.mat.dispose();
    if (!this.def.image) rendreVideo(this.type, this.media);
  }
}

// ---------- Bonus qui tombent ----------
const texBonus = {};
function textureBonus(type) {
  if (texBonus[type]) return texBonus[type];
  const c = document.createElement('canvas');
  c.width = 160; c.height = 200;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(80, 80, 6, 80, 80, 78);
  g.addColorStop(0, 'rgba(124,242,154,0.95)');
  g.addColorStop(0.45, 'rgba(124,242,154,0.35)');
  g.addColorStop(1, 'rgba(124,242,154,0)');
  x.fillStyle = g;
  x.beginPath(); x.arc(80, 80, 78, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#eafff0'; x.lineWidth = 6; x.lineJoin = 'round';
  x.beginPath(); x.arc(80, 80, 34, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#0d2a18';
  if (type === 'vie') {
    x.fillStyle = '#eafff0';
    x.fillRect(72, 60, 16, 40); x.fillRect(60, 72, 40, 16);
  } else {
    x.beginPath();
    x.moveTo(80, 56); x.lineTo(102, 64); x.lineTo(100, 86); x.quadraticCurveTo(96, 100, 80, 106);
    x.quadraticCurveTo(64, 100, 60, 86); x.lineTo(58, 64); x.closePath();
    x.fillStyle = '#eafff0'; x.fill();
  }
  x.font = '700 26px Oxanium, system-ui, sans-serif';
  x.textAlign = 'center';
  x.fillStyle = 'rgba(10,14,22,0.75)';
  x.fillRect(22, 160, 116, 34);
  x.fillStyle = '#7CF29A';
  x.fillText(type === 'vie' ? '+ Vie' : '+ Bouclier', 80, 186);
  const t = new THREE.CanvasTexture(c);
  texBonus[type] = t;
  return t;
}

export class Bonus {
  constructor(scene, type, pos) {
    this.scene = scene;
    this.type = type;
    this.etat = 'libre';
    this.vie = 16;
    this.temps = 0;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: textureBonus(type), transparent: true, depthWrite: false }));
    this.sprite.scale.set(0.55, 0.69, 1);
    this.sprite.position.copy(pos);
    scene.add(this.sprite);
  }

  update(dt, cible) {
    this.temps += dt;
    const p = this.sprite.position;
    if (this.etat === 'tire') {
      this.t += dt;
      const k = Math.min(1, this.t / 0.45);
      p.lerpVectors(this.depart, cible, k * k);
      this.sprite.material.opacity = 1;
      return k >= 1 ? 'pris' : null;
    }
    this.vie -= dt;
    if (p.y > SOL + 0.4) p.y -= 0.32 * dt;
    this.sprite.material.opacity = this.vie < 3 ? (Math.sin(this.temps * 14) > 0 ? 1 : 0.35) : 1;
    this.sprite.material.rotation = Math.sin(this.temps * 2) * 0.08;
    return this.vie <= 0 ? 'perdu' : null;
  }

  tirer() {
    this.etat = 'tire';
    this.t = 0;
    this.depart = this.sprite.position.clone();
  }

  detruire() {
    this.scene.remove(this.sprite);
    this.sprite.material.dispose();
  }
}

// ---------- Particules (éclats de lumière à l'impact et à la mort) ----------
export class Particules {
  constructor(scene, max = 700) {
    this.max = max;
    this.i = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.base = new Float32Array(max * 3);
    this.vie = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('color', this.aCol);
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    const d = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    d.addColorStop(0, 'rgba(255,255,255,1)');
    d.addColorStop(0.35, 'rgba(255,255,255,0.6)');
    d.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = d;
    x.fillRect(0, 0, 32, 32);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.06, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  eclat(p, n, couleur) {
    const c = new THREE.Color(couleur);
    for (let k = 0; k < n; k++) {
      const i = this.i;
      this.i = (this.i + 1) % this.max;
      this.pos.set([p.x + (Math.random() - 0.5) * 0.4, p.y + (Math.random() - 0.5) * 0.7, p.z + (Math.random() - 0.5) * 0.4], i * 3);
      const a = Math.random() * Math.PI * 2, s = 0.4 + Math.random() * 1.6;
      this.vel.set([Math.cos(a) * s, 0.3 + Math.random() * 1.4, Math.sin(a) * s], i * 3);
      this.base.set([c.r, c.g, c.b], i * 3);
      this.vie[i] = 0.6 + Math.random() * 0.6;
    }
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const j = i * 3;
      if (this.vie[i] <= 0) { this.col[j] = this.col[j + 1] = this.col[j + 2] = 0; continue; }
      this.vie[i] -= dt;
      const k = Math.max(0, Math.min(1, this.vie[i] / 0.6));
      for (let d = 0; d < 3; d++) {
        this.pos[j + d] += this.vel[j + d] * dt;
        this.vel[j + d] *= 1 - dt * 1.5;
        this.col[j + d] = this.base[j + d] * k;
      }
    }
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
  }
}
