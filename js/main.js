// Chasse aux spectres : boucle de jeu.
import * as THREE from 'three';
import { SPECTRES, ORDRE, JOUEUR, MELEE, HAUTEUR_YEUX, composerVague } from './config.js';
import { Visee } from './visee.js';
import { Son } from './son.js';
import { Spectre, Bonus, Particules, prechargerMedias, estOpaque, SOL, joueur } from './spectre.js';
import { Lasers } from './laser.js';
import { suiviPossible, demarrerSuivi, arreterSuivi } from './suivi.js';

const $ = id => document.getElementById(id);
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const rad = THREE.MathUtils.degToRad;

// ---------- Rendu 3D ----------
// Sans suivi des déplacements, le jeu dessine lui-même la scène sur #scene, par-dessus la vidéo de
// la caméra. Avec le suivi, c'est le moteur 8th Wall qui dessine la caméra et la scène sur #xr :
// tout le contenu du jeu (groupe « contenu ») passe alors dans sa scène.
const renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const cameraJeu = new THREE.PerspectiveCamera(60, 1, 0.05, 120);
cameraJeu.position.set(0, HAUTEUR_YEUX, 0);
scene.add(cameraJeu);
let camera = cameraJeu;
const decor = creerDecor();
scene.add(decor);
const contenu = new THREE.Group();
scene.add(contenu);
const particules = new Particules(contenu);
const lasers = new Lasers(contenu, JOUEUR.vitesseLaser);

const fx = $('effets');
const fxc = fx.getContext('2d');
const radar = $('radar');
const rc = radar.getContext('2d');

const visee = new Visee(cameraJeu, $('zone'));
const son = new Son();
const raycaster = new THREE.Raycaster();
const CENTRE = new THREE.Vector2(0, 0);
const _v = new THREE.Vector3();
const _f = new THREE.Vector3();

// ---------- État ----------
let etat = 'accueil';
let modeCamera = false;
let suivi = null;          // { XR8, scene, camera, renderer } quand le suivi des déplacements tourne
let spectres = [];
let bonus = [];
let vague = null;
let aApparaitre = [];
let prochain = 0;
let finVague = -1;
let vie = 0, bouclier = 0, charges = 0, score = 0;
let attenteTir = 0, attenteGrappin = 0, attenteMelee = 0, rechargement = 0;
let tirEnfonce = false;
let secousse = 0, flashDegats = 0, battement = 0, recul = 0, marqueur = 0;
let corde = null;
const ondes = [];
let meilleur = lireRecord();
let verrouEcran = null;

function lireRecord() {
  try { return +(localStorage.getItem('spectres.record') || 0); } catch (e) { return 0; }
}
function ecrireRecord(v) {
  try { localStorage.setItem('spectres.record', String(v)); } catch (e) { /* rien */ }
}
window.claude?.hot?.snapshot?.(() => ({ meilleur }));
const reprise = d => { if (d && d.meilleur > meilleur) meilleur = d.meilleur; $('t-record').textContent = meilleur.toLocaleString('fr-FR'); };
if (window.claude?.hot?.ready) window.claude.hot.ready(reprise); else reprise(window.claude?.hot?.data);

// ---------- Décor de secours (quand la caméra n'est pas utilisée) ----------
function creerDecor() {
  const g = new THREE.Group();
  const ciel = new THREE.Mesh(
    new THREE.SphereGeometry(60, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP;
        void main(){
          float h = normalize(vP).y;
          vec3 haut = vec3(0.07, 0.08, 0.12), hor = vec3(0.17, 0.18, 0.24), bas = vec3(0.05, 0.045, 0.04);
          vec3 c = h > 0.0 ? mix(hor, haut, smoothstep(0.0, 0.55, h)) : mix(hor, bas, smoothstep(0.0, 0.12, -h));
          gl_FragColor = vec4(c, 1.0);
        }`
    })
  );
  ciel.renderOrder = -10;
  ciel.position.y = HAUTEUR_YEUX;
  g.add(ciel);
  const grille = new THREE.GridHelper(80, 80, 0x3a4256, 0x232838);
  grille.position.y = SOL;
  g.add(grille);
  const n = 500, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = 6 + Math.random() * 22, a = Math.random() * Math.PI * 2;
    p.set([Math.sin(a) * r, SOL + Math.random() * 6, Math.cos(a) * r], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x6d7a96, size: 0.06, transparent: true, opacity: 0.6, depthWrite: false })));
  return g;
}

// ---------- Disposition ----------
// La vue du monde suit toujours l'écran réel. Si l'écran reste en portrait (rotation verrouillée,
// ou appli qui ne pivote pas) alors que le téléphone est tenu en paysage, seule l'interface pivote
// d'un quart de tour pour rester lisible.
let angleForce = null;
let dispo = '';

function appliquerDisposition() {
  const ecranPortrait = innerHeight > innerWidth;
  let force = null;
  if (ecranPortrait && (visee.mode === 'gyro' || visee.mode === 'suivi')) {
    if (visee.tenue === 'gauche') force = 90;
    else if (visee.tenue === 'droite') force = -90;
  }
  const cle = `${innerWidth}x${innerHeight}:${force}:${!!suivi}`;
  if (cle === dispo) return;
  dispo = cle;
  angleForce = force;
  const b = document.body;
  b.classList.toggle('force-paysage', force != null);
  b.classList.toggle('portrait', ecranPortrait && force == null);
  if (force != null) {
    b.style.setProperty('--couche-l', innerHeight + 'px');
    b.style.setProperty('--couche-h', innerWidth + 'px');
    b.style.setProperty('--couche-rot', force + 'deg');
  }
  redimensionner();
}

// Dimensions de l'interface (pivotée ou non).
function largeurCouche() { return angleForce != null ? innerHeight : innerWidth; }
function hauteurCouche() { return angleForce != null ? innerWidth : innerHeight; }

// Point de l'écran réel -> point dans l'interface (pivotée ou non).
function versCouche(x, y) {
  if (angleForce == null) return { x, y };
  const W = innerWidth, H = innerHeight, Lc = innerHeight, Hc = innerWidth;
  if (angleForce === 90) return { x: Lc / 2 + (y - H / 2), y: Hc / 2 - (x - W / 2) };
  return { x: Lc / 2 - (y - H / 2), y: Hc / 2 + (x - W / 2) };
}

// Centre d'un bouton de l'interface, en coordonnées de l'écran réel (tient compte de la rotation).
function centreBouton(id) {
  const r = $(id).getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function redimensionner() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  cameraJeu.aspect = w / h;
  const long = modeCamera ? 65 : 80; // champ de vision sur le grand côté de l'écran
  cameraJeu.fov = w >= h
    ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(rad(long / 2)) / cameraJeu.aspect))
    : long;
  cameraJeu.updateProjectionMatrix();
  const d = Math.min(devicePixelRatio, 2);
  fx.width = Math.round(w * d);
  fx.height = Math.round(h * d);
  fxc.setTransform(d, 0, 0, d, 0, 0);
  if (suivi) {
    const xr = $('xr');
    xr.width = Math.round(w * d);
    xr.height = Math.round(h * d);
  }
}
addEventListener('resize', appliquerDisposition);
addEventListener('orientationchange', () => setTimeout(appliquerDisposition, 200));

// ---------- Outils de projection ----------
function versCamera(pos) { return _v.copy(pos).applyMatrix4(camera.matrixWorldInverse); }
function versEcran(pos) {
  const devant = versCamera(pos).z < 0;
  const p = pos.clone().project(camera);
  return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, devant, dedans: devant && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 };
}
function estVu(pos, f = 0.85) {
  if (versCamera(pos).z >= 0) return false;
  const p = pos.clone().project(camera);
  return Math.abs(p.x) < f && Math.abs(p.y) < f + 0.1;
}
function panDe(pos) {
  const c = versCamera(pos);
  return clamp(c.x / (c.length() || 1) * 1.4, -1, 1);
}
function capCamera() {
  camera.getWorldDirection(_f);
  return Math.atan2(_f.x, -_f.z);
}
// Point de l'écran réel -> point dans la scène, à « distance » mètres devant la caméra.
function versScene(x, y, distance) {
  raycaster.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  return raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, distance);
}

// ---------- Écrans ----------
function montrer(id) {
  for (const e of ['accueil', 'pause', 'fin']) $(e).hidden = e !== id;
  $('hud').hidden = !(etat === 'jeu' || etat === 'pause');
}

let annonceMinuteur = 0;
function annoncer(titre, texte) {
  const a = $('annonce');
  a.querySelector('strong').textContent = titre;
  a.querySelector('span').textContent = texte || '';
  a.hidden = false;
  a.classList.remove('visible');
  void a.offsetWidth;
  a.classList.add('visible');
  clearTimeout(annonceMinuteur);
  annonceMinuteur = setTimeout(() => { a.hidden = true; }, 3600);
}

function popupEcran(x, y, texte, classe = '') {
  const c = versCouche(x, y);
  const d = document.createElement('div');
  d.className = 'popup ' + classe;
  d.textContent = texte;
  d.style.left = c.x + 'px';
  d.style.top = c.y + 'px';
  $('popups').appendChild(d);
  setTimeout(() => d.remove(), 950);
}
function popup(pos, texte, classe = '') {
  const e = versEcran(pos);
  if (e.dedans) popupEcran(e.x, e.y, texte, classe);
}

// ---------- HUD ----------
const cache = {};
function ecrire(id, valeur, prop = 'textContent') {
  if (cache[id + prop] === valeur) return;
  cache[id + prop] = valeur;
  if (prop === 'width') $(id).style.width = valeur;
  else $(id)[prop] = valeur;
}
function majHud() {
  ecrire('j-vie', clamp(vie, 0, 100) + '%', 'width');
  ecrire('j-bouclier', clamp(bouclier / JOUEUR.bouclierMax * 100, 0, 100) + '%', 'width');
  ecrire('t-score', score.toLocaleString('fr-FR'));
  if (vague) {
    ecrire('t-vague', 'Vague ' + vague.n);
    const n = aApparaitre.length + spectres.filter(s => !s.leurre && s.etat !== 'mort').length;
    ecrire('t-restants', n > 1 ? n + ' spectres restants' : (n === 1 ? '1 spectre restant' : 'Vague terminée'));
  }
  ecrire('t-charges', rechargement > 0 ? 'Recharge…' : (charges ? `Laser ${charges} / ${JOUEUR.chargeur}` : 'Vide : recharge !'));
  const pts = $('points-charges');
  if (pts.childElementCount !== JOUEUR.chargeur) {
    pts.innerHTML = '';
    for (let i = 0; i < JOUEUR.chargeur; i++) pts.appendChild(document.createElement('span'));
  }
  [...pts.children].forEach((s, i) => s.classList.toggle('plein', i < charges));
  pts.parentElement.classList.toggle('vide', charges === 0);
  const rech = $('btn-recharge');
  rech.classList.toggle('appel', charges === 0 && rechargement <= 0);
  $('btn-grappin').classList.toggle('attente', attenteGrappin > 0 || !!corde);
  $('btn-melee').classList.toggle('attente', attenteMelee > 0);
}

// ---------- Partie ----------
function nettoyer() {
  spectres.forEach(s => s.detruire());
  spectres = [];
  bonus.forEach(b => b.detruire());
  bonus = [];
  lasers.vider();
  corde = null;
  ondes.length = 0;
}

function nouvellePartie() {
  nettoyer();
  vie = JOUEUR.vie;
  bouclier = JOUEUR.bouclier;
  charges = JOUEUR.chargeur;
  score = 0;
  attenteTir = 0; attenteGrappin = 0; attenteMelee = 0; rechargement = 0;
  secousse = 0; flashDegats = 0;
  if (!suivi) visee.recentrer();
  etat = 'jeu';
  montrer(null);
  son.ambiance(true);
  lancerVague(1);
  majHud();
  demanderVerrou();
}

function lancerVague(n) {
  vague = composerVague(n);
  vague.n = n;
  aApparaitre = [...vague.liste];
  prochain = 2.5;
  finVague = -1;
  const nouveau = ORDRE[n - 1];
  annoncer('Vague ' + n, nouveau ? `Nouveau : ${SPECTRES[nouveau].nom}. ${SPECTRES[nouveau].astuce}` : 'Ils sont plus nombreux et plus rapides.');
  son.vague();
  if (n > 1) lacherBonus();
}

function apparaitre(type) {
  const s = new Spectre(contenu, type);
  spectres.push(s);
  if (SPECTRES[type].comportement === 'illusions') {
    for (const d of [-0.5, 0.5]) {
      const l = new Spectre(contenu, type, { leurre: true, r: s.r, ang: s.ang + d });
      l.maitre = s;
      spectres.push(l);
    }
  }
  return s;
}

function lacherBonus(pos) {
  const type = vie < bouclier || Math.random() < 0.5 ? 'vie' : 'bouclier';
  let p;
  if (pos) {
    p = pos.clone();
  } else {
    const a = capCamera() + (Math.random() - 0.5) * 2.2, r = 3.5 + Math.random() * 2;
    p = new THREE.Vector3(joueur.x + Math.sin(a) * r, SOL + 2.5, joueur.z - Math.cos(a) * r);
  }
  bonus.push(new Bonus(contenu, type, p));
}

// ---------- Tir laser ----------
function tirer() {
  if (attenteTir > 0 || rechargement > 0) return;
  if (charges <= 0) { son.vide(); attenteTir = 0.3; majHud(); return; }
  attenteTir = JOUEUR.cadence;
  charges--;
  recul = 1;
  son.tir();

  // Positions à jour, exactement comme à l'écran (le joueur et les spectres ont pu bouger).
  camera.updateMatrixWorld();
  contenu.updateMatrixWorld(true);
  raycaster.setFromCamera(CENTRE, camera);
  const direction = raycaster.ray.direction.clone();
  const cibles = spectres.filter(s => s.etat !== 'mort').map(s => s.mesh);
  const lu = new Map(); // image de chaque spectre, lue une seule fois pour ce tir
  const viser = ndc => {
    raycaster.setFromCamera(ndc, camera);
    for (const h of raycaster.intersectObjects(cibles, false)) {
      if (h.point.y < SOL) continue;
      const s = h.object.userData.spectre;
      if (estOpaque(s, h.uv, lu)) return { s, point: h.point };
    }
    return null;
  };
  // Le centre du viseur d'abord, au pixel près sur le corps du spectre. S'il passe à côté, aide à la
  // visée : on essaie deux petits cercles autour du centre, à l'intérieur du viseur.
  let res = viser(CENTRE);
  for (const px of JOUEUR.aideVisee) {
    if (res) break;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      const r = viser(new THREE.Vector2(Math.cos(a) * px * 2 / innerWidth, Math.sin(a) * px * 2 / innerHeight));
      if (r && (!res || r.point.distanceTo(camera.position) < res.point.distanceTo(camera.position))) res = r;
    }
  }
  const touche = res ? res.s : null;
  const point = res ? res.point : null;
  // Le trait part du canon, du côté du bouton Tirer, et file vers la cible en la suivant si elle bouge.
  const b = centreBouton('btn-tir');
  const depart = versScene(lerp(innerWidth / 2, b.x, 0.9), lerp(innerHeight / 2, b.y, 0.9), 0.45);
  const local = touche ? touche.mesh.worldToLocal(point.clone()) : null; // point d'impact sur le spectre
  const loin = camera.position.clone().addScaledVector(direction, 40);
  const arrivee = touche ? () => touche.mesh.localToWorld(local.clone()) : loin;
  lasers.tirer(depart, arrivee, () => {
    if (!touche || touche.etat === 'mort') return;
    const ici = touche.mesh.localToWorld(local.clone());
    lasers.eclair(ici, 0.45, 0.12);
    particules.eclat(ici, 12, 0xff6a50);
    son.impact();
    marqueur = 1;
    if (touche.toucher()) tuer(touche, ici);
  });
  majHud();
}

function recharger() {
  if (rechargement > 0 || charges >= JOUEUR.chargeur) return;
  rechargement = JOUEUR.rechargement;
  tirEnfonce = false;
  son.recharge(JOUEUR.rechargement);
  majHud();
}

function tuer(s, point) {
  son.mort();
  particules.eclat(point, 50, 0xd8f3ff);
  if (s.leurre) { popup(point, 'Illusion !', 'illusion'); return; }
  const pts = Math.round(s.def.points * (1 + (vague.n - 1) * 0.15) / 10) * 10;
  score += pts;
  popup(point, '+' + pts);
  for (const o of spectres) {
    if (o.maitre === s && o.etat !== 'mort') { o.mourir(); particules.eclat(o.mesh.position, 30, 0xd8f3ff); }
  }
  if (Math.random() < (vie < 40 ? 0.3 : 0.15)) lacherBonus(s.mesh.position);
}

// ---------- Mêlée : repousse les spectres trop proches, devant soi ----------
function melee() {
  if (attenteMelee > 0) return;
  attenteMelee = MELEE.attente;
  son.melee();
  secousse = Math.max(secousse, 0.35);
  ondes.push({ t: 0 });
  camera.getWorldDirection(_f);
  const capRegard = Math.atan2(_f.x, -_f.z);
  let n = 0;
  for (const s of spectres) {
    if (s.etat === 'mort') continue;
    s.situer();
    if (s.r > MELEE.portee) continue;
    let ecart = Math.abs(s.ang - capRegard) % (Math.PI * 2);
    if (ecart > Math.PI) ecart = Math.PI * 2 - ecart;
    if (ecart > rad(MELEE.demiAngle)) continue;
    s.repousser(MELEE.recul, MELEE.etourdi);
    particules.eclat(s.mesh.position, 18, 0xffd36e);
    n++;
  }
  if (n) popupEcran(innerWidth / 2, innerHeight / 2 - 60, n > 1 ? `Repoussés ×${n}` : 'Repoussé !', 'melee');
  majHud();
}

function grappin() {
  if (attenteGrappin > 0 || corde) return;
  attenteGrappin = 1;
  son.grappin();
  camera.getWorldDirection(_f);
  let choix = null, meilleurAngle = rad(9);
  for (const b of bonus) {
    if (b.etat !== 'libre') continue;
    const a = b.sprite.position.clone().sub(camera.position).normalize().angleTo(_f);
    if (a < meilleurAngle) { meilleurAngle = a; choix = b; }
  }
  if (choix) choix.tirer();
  corde = { bonus: choix, t: 0 };
  majHud();
}

function prendreBonus(b) {
  if (b.type === 'vie') vie = Math.min(JOUEUR.vie, vie + JOUEUR.soinVie);
  else bouclier = Math.min(JOUEUR.bouclierMax, bouclier + JOUEUR.soinBouclier);
  son.bonus();
  popupEcran(innerWidth / 2, innerHeight / 2 + 50, b.type === 'vie' ? '+ Vie' : '+ Bouclier', 'bonus');
  majHud();
}

function subirDegats(s) {
  const d = s.leurre ? JOUEUR.degatsLeurre : s.def.degats;
  if (s.def.ignoreBouclier && !s.leurre) {
    vie -= d;
    bouclier = Math.max(0, bouclier - d);
  } else {
    const absorbe = Math.min(bouclier, d);
    bouclier -= absorbe;
    vie -= d - absorbe;
  }
  secousse = Math.min(1, 0.5 + d / 60);
  flashDegats = Math.min(1, 0.45 + d / 80);
  son.degats(d >= 40);
  majHud();
  if (vie <= 0) { vie = 0; finPartie(); }
}

function finPartie() {
  etat = 'fin';
  son.ambiance(false);
  tirEnfonce = false;
  spectres.forEach(s => s.pause(true));
  const record = score > meilleur;
  if (record) { meilleur = score; ecrireRecord(meilleur); }
  $('f-score').textContent = score.toLocaleString('fr-FR');
  $('f-vague').textContent = vague ? vague.n : 1;
  $('f-record').textContent = record ? 'Nouveau record !' : 'Record : ' + meilleur.toLocaleString('fr-FR');
  $('t-record').textContent = meilleur.toLocaleString('fr-FR');
  montrer('fin');
  libererVerrou();
}

function mettrePause(p) {
  if (p && etat === 'jeu') {
    etat = 'pause';
    tirEnfonce = false;
    spectres.forEach(s => s.pause(true));
    son.ambiance(false);
    $('t-infos').textContent = 'Mode : ' + (suivi
      ? 'réalité augmentée avec suivi des déplacements'
      : (modeCamera ? 'caméra' : 'sans caméra') + ', ' + (visee.mode === 'gyro' ? 'visée au gyroscope, sans suivi des déplacements' : 'visée au doigt'));
    montrer('pause');
  } else if (!p && etat === 'pause') {
    etat = 'jeu';
    spectres.forEach(s => s.pause(false));
    son.ambiance(true);
    montrer(null);
  }
}

// ---------- Mise à jour du jeu ----------
function maj(dt) {
  attenteTir -= dt;
  attenteGrappin -= dt;
  const meleePrete = attenteMelee > 0 && attenteMelee - dt <= 0;
  attenteMelee -= dt;
  if (meleePrete) majHud();
  if (rechargement > 0) {
    rechargement -= dt;
    $('btn-recharge').style.setProperty('--p', (1 - Math.max(0, rechargement) / JOUEUR.rechargement).toFixed(3));
    if (rechargement <= 0) {
      rechargement = 0;
      charges = JOUEUR.chargeur;
      $('btn-recharge').style.setProperty('--p', '0');
      son.rechargeFin();
      majHud();
    }
  }
  if (tirEnfonce) tirer();

  // Apparitions et fin de vague
  if (aApparaitre.length) {
    prochain -= dt;
    const vivants = spectres.filter(s => !s.leurre && s.etat !== 'mort').length;
    if (prochain <= 0 && vivants < vague.simultanes) {
      apparaitre(aApparaitre.shift());
      prochain = vague.intervalle * (0.7 + Math.random() * 0.6);
      majHud();
    }
  } else if (!spectres.some(s => !s.leurre)) {
    if (finVague < 0) {
      finVague = 0;
      spectres.forEach(s => s.mourir());
      const prime = 200 * vague.n;
      score += prime;
      annoncer('Vague ' + vague.n + ' terminée', '+' + prime.toLocaleString('fr-FR') + ' points');
      majHud();
    }
    finVague += dt;
    if (finVague > 3.4) lancerVague(vague.n + 1);
  }

  // Spectres
  const ctx = { estVu, audio: son, pan: panDe, multVitesse: vague.multVitesse };
  for (const s of [...spectres]) {
    const ev = s.update(dt, ctx);
    if (ev === 'touche') {
      subirDegats(s);
      s.mourir();
      if (etat !== 'jeu') return;
    } else if (ev === 'fini') {
      s.detruire();
      spectres.splice(spectres.indexOf(s), 1);
      majHud();
    }
  }

  // Le Messager : battements de cœur et assombrissement quand il approche
  let mess = 0, messPresent = false;
  for (const s of spectres) {
    if (s.type === 'messager' && !s.leurre && s.etat !== 'mort') {
      messPresent = true;
      mess = Math.max(mess, clamp(1 - (s.r - 1.5) / 7, 0, 1));
    }
  }
  $('ombre').style.opacity = (mess * 0.85).toFixed(3);
  if (messPresent) {
    battement -= dt;
    if (battement <= 0) { son.battement(0.3 + 0.7 * mess); battement = 1.1 - 0.55 * mess; }
  }

  // Bonus et grappin
  camera.getWorldDirection(_f);
  const cible = camera.position.clone().addScaledVector(_f, 0.6).add(new THREE.Vector3(0, -0.25, 0));
  for (const b of [...bonus]) {
    const ev = b.update(dt, cible);
    if (ev) {
      if (ev === 'pris') prendreBonus(b);
      if (corde && corde.bonus === b) corde = null;
      b.detruire();
      bonus.splice(bonus.indexOf(b), 1);
    }
  }
  if (corde) {
    corde.t += dt;
    if (!corde.bonus && corde.t > 0.32) corde = null;
    if (!corde) majHud();
  }
  if (attenteGrappin <= 0 && attenteGrappin + dt > 0 && !corde) majHud();
}

// ---------- Effets à l'écran (dessinés dans le repère de l'écran réel) ----------
function chevron(x, y, a, force, danger) {
  fxc.save();
  fxc.translate(x, y);
  fxc.rotate(-a);
  fxc.globalAlpha = 0.35 + 0.65 * force;
  fxc.fillStyle = danger ? '#FF5A5A' : '#FFA06B';
  fxc.shadowColor = fxc.fillStyle;
  fxc.shadowBlur = 10;
  const s = 10 + 10 * force;
  fxc.beginPath();
  fxc.moveTo(s, 0);
  fxc.lineTo(-s * 0.6, s * 0.75);
  fxc.lineTo(-s * 0.2, 0);
  fxc.lineTo(-s * 0.6, -s * 0.75);
  fxc.closePath();
  fxc.fill();
  fxc.restore();
}

function libelle(c) {
  const l = c.length() || 1;
  if (c.y / l > 0.55) return 'Au-dessus';
  if (c.y / l < -0.55) return 'En dessous';
  if (c.z > 0 && Math.abs(c.x) < c.z) return 'Derrière vous';
  return c.x < 0 ? 'À gauche' : 'À droite';
}

function dessinerEffets(dt) {
  const W = innerWidth, H = innerHeight;
  fxc.clearRect(0, 0, W, H);

  // Onde de choc de la mêlée
  for (let i = ondes.length - 1; i >= 0; i--) {
    const o = ondes[i];
    o.t += dt;
    if (o.t > 0.35) { ondes.splice(i, 1); continue; }
    const k = o.t / 0.35;
    fxc.save();
    fxc.globalAlpha = 1 - k;
    fxc.strokeStyle = '#FFD36E';
    fxc.shadowColor = '#FFD36E';
    fxc.shadowBlur = 18;
    fxc.lineWidth = 10 * (1 - k) + 2;
    fxc.beginPath();
    fxc.arc(W / 2, H / 2, 40 + k * Math.max(W, H) * 0.45, 0, Math.PI * 2);
    fxc.stroke();
    fxc.restore();
  }

  // Corde du grappin, depuis le bouton Grappin
  if (corde) {
    const g = centreBouton('btn-grappin');
    const x0 = g.x, y0 = g.y;
    let x1, y1;
    if (corde.bonus) {
      const e = versEcran(corde.bonus.sprite.position);
      x1 = e.x; y1 = e.y;
    } else {
      const k = corde.t < 0.16 ? corde.t / 0.16 : Math.max(0, 1 - (corde.t - 0.16) / 0.16);
      x1 = lerp(x0, W / 2, k); y1 = lerp(y0, H / 2, k);
    }
    fxc.save();
    fxc.strokeStyle = '#7CF29A';
    fxc.shadowColor = '#7CF29A';
    fxc.shadowBlur = 10;
    fxc.lineWidth = 2.5;
    fxc.setLineDash([10, 6]);
    fxc.beginPath();
    fxc.moveTo(x0, y0);
    fxc.lineTo(x1, y1);
    fxc.stroke();
    fxc.setLineDash([]);
    fxc.fillStyle = '#7CF29A';
    fxc.beginPath();
    fxc.arc(x1, y1, 5, 0, Math.PI * 2);
    fxc.fill();
    fxc.restore();
  }

  // Flèches vers les spectres hors de l'écran, et alerte pour le plus proche
  let alerte = null, alerteR = 7;
  if (etat === 'jeu') {
    for (const s of spectres) {
      if (s.etat === 'mort') continue;
      const c = versCamera(s.mesh.position).clone();
      const p = s.mesh.position.clone().project(camera);
      if (c.z < 0 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1) continue;
      let dx = c.x, dy = c.y;
      if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dy = -1;
      const a = Math.atan2(dy, dx);
      const x = W / 2 + Math.cos(a) * (W / 2 - 72), y = H / 2 - Math.sin(a) * (H / 2 - 72);
      const force = clamp(1 - (s.r - 1.5) / 10, 0.15, 1);
      chevron(x, y, a, force, s.r < 4);
      if (s.r < alerteR) { alerteR = s.r; alerte = libelle(c); }
    }
  }
  const al = $('alerte');
  if (alerte) {
    ecrire('alerte-texte', alerte);
    al.hidden = false;
    al.classList.toggle('danger', alerteR < 3.5);
  } else al.hidden = true;
}

function dessinerRadar() {
  const d = radar.width, R = d / 2 - 6;
  rc.clearRect(0, 0, d, d);
  rc.save();
  rc.translate(d / 2, d / 2);
  rc.fillStyle = 'rgba(10,14,22,0.62)';
  rc.beginPath(); rc.arc(0, 0, R + 4, 0, Math.PI * 2); rc.fill();
  rc.strokeStyle = 'rgba(139,233,255,0.35)';
  rc.lineWidth = 2;
  for (const k of [1, 0.5]) { rc.beginPath(); rc.arc(0, 0, R * k, 0, Math.PI * 2); rc.stroke(); }
  // Champ de vision horizontal réel (l'écran peut être tenu de côté)
  const demiV = rad(camera.fov / 2);
  const demi = angleForce != null ? demiV : Math.atan(Math.tan(demiV) * camera.aspect);
  rc.fillStyle = 'rgba(139,233,255,0.16)';
  rc.beginPath(); rc.moveTo(0, 0); rc.arc(0, 0, R, -Math.PI / 2 - Math.min(demi, 1.2), -Math.PI / 2 + Math.min(demi, 1.2)); rc.closePath(); rc.fill();
  const cap = capCamera();
  const point = (x, z, couleur, taille) => {
    const dx = x - joueur.x, dz = z - joueur.z;
    const ang = Math.atan2(dx, -dz) - cap;
    const dist = Math.min(1, Math.hypot(dx, dz) / 15) * R;
    rc.fillStyle = couleur;
    rc.shadowColor = couleur;
    rc.shadowBlur = 8;
    rc.beginPath(); rc.arc(Math.sin(ang) * dist, -Math.cos(ang) * dist, taille, 0, Math.PI * 2); rc.fill();
  };
  for (const b of bonus) point(b.sprite.position.x, b.sprite.position.z, '#7CF29A', 5);
  for (const s of spectres) {
    if (s.etat === 'mort') continue;
    point(s.mesh.position.x, s.mesh.position.z, s.r < 4 ? '#FF5A5A' : '#FFA06B', s.type === 'messager' ? 9 : 6);
  }
  rc.shadowBlur = 0;
  rc.fillStyle = '#8BE9FF';
  rc.beginPath(); rc.moveTo(0, -7); rc.lineTo(5, 5); rc.lineTo(-5, 5); rc.closePath(); rc.fill();
  rc.restore();
}

function effetsEcran(dt) {
  secousse = Math.max(0, secousse - dt * 2.5);
  flashDegats = Math.max(0, flashDegats - dt * 2);
  recul = Math.max(0, recul - dt * 8);
  marqueur = Math.max(0, marqueur - dt * 5);
  const s = secousse * secousse * 14;
  $('monde').style.transform = s > 0.1 ? `translate(${(Math.random() - 0.5) * s}px, ${(Math.random() - 0.5) * s}px)` : '';
  $('degats').style.opacity = flashDegats.toFixed(3);
  const v = $('viseur');
  v.style.transform = `translate(-50%, -50%) scale(${1 + recul * 0.18})`;
  v.classList.toggle('touche', marqueur > 0.05);
}

// ---------- Boucle ----------
let dernier = performance.now();
function boucle(t) {
  requestAnimationFrame(boucle);
  const dt = Math.min(0.05, Math.max(0, (t - dernier) / 1000));
  dernier = t;
  if (etat === 'accueil' && visee.mode === 'glisser') visee.lacet += dt * 0.05;
  visee.update(dt);
  appliquerDisposition();
  camera.updateMatrixWorld();
  joueur.copy(camera.position);
  if (etat === 'jeu') { maj(dt); particules.update(dt); lasers.update(dt, camera); }
  effetsEcran(dt);
  if (!suivi) renderer.render(scene, cameraJeu); // avec le suivi, le moteur 8th Wall dessine
  dessinerEffets(dt);
  if (etat === 'jeu' || etat === 'pause') dessinerRadar();
}
requestAnimationFrame(boucle);

// ---------- Caméra du téléphone (sans suivi des déplacements) ----------
async function demarrerCamera() {
  if (!navigator.mediaDevices?.getUserMedia) return false;
  try {
    const flux = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false
    });
    const v = $('camera');
    v.srcObject = flux;
    await v.play().catch(() => {});
    return true;
  } catch (e) {
    return false;
  }
}

// ---------- Suivi des déplacements (8th Wall) ----------
async function lancerSuivi() {
  const xr = $('xr');
  const d = Math.min(devicePixelRatio, 2);
  xr.width = Math.round(innerWidth * d);
  xr.height = Math.round(innerHeight * d);
  document.body.classList.add('suivi');
  try {
    suivi = await demarrerSuivi({
      THREE,
      canvas: xr,
      hauteur: HAUTEUR_YEUX,
      statut: s => { $('suivi-etat').hidden = !(s === 'LIMITED' && etat === 'jeu'); }
    });
  } catch (e) {
    document.body.classList.remove('suivi');
    suivi = null;
    return e.message || 'erreur inconnue';
  }
  // Le contenu du jeu passe dans la scène du moteur, et la caméra du moteur devient la nôtre.
  suivi.scene.add(contenu);
  camera = suivi.camera;
  visee.mode = 'suivi';
  return null;
}

function quitterSuivi() {
  if (!suivi) return;
  arreterSuivi(suivi.XR8);
  scene.add(contenu);
  camera = cameraJeu;
  suivi = null;
  document.body.classList.remove('suivi');
  $('suivi-etat').hidden = true;
}

async function demanderVerrou() {
  try { verrouEcran = await navigator.wakeLock?.request('screen'); } catch (e) { verrouEcran = null; }
}
function libererVerrou() {
  try { verrouEcran?.release(); } catch (e) { /* rien */ }
  verrouEcran = null;
}

function appliquerMode() {
  document.body.classList.toggle('ar', modeCamera);
  decor.visible = !modeCamera && !suivi;
  dispo = '';
  appliquerDisposition();
}

async function commencer(avecCamera) {
  son.demarrer();
  const pGyro = visee.demanderGyro(); // doit partir dans le clic (iPhone)
  $('btn-ar').disabled = $('btn-sans').disabled = true;
  const notes = [];
  if (!avecCamera) quitterSuivi();
  if (avecCamera && !suivi && suiviPossible()) {
    $('t-mode').textContent = 'Démarrage du suivi des déplacements… (la première fois, environ 7 Mo à télécharger)';
    const erreur = await lancerSuivi();
    if (erreur) notes.push(`Suivi des déplacements indisponible (${erreur}) : les spectres restent autour de toi.`);
  } else {
    $('t-mode').textContent = 'Démarrage…';
  }
  let gyro = false, cam = false;
  if (suivi) {
    await Promise.all([pGyro.then(g => { gyro = g; }), mediasPrets]);
    modeCamera = true;
  } else {
    const r = await Promise.all([pGyro, avecCamera ? demarrerCamera() : Promise.resolve(false), mediasPrets]);
    gyro = r[0]; cam = r[1];
    modeCamera = cam;
    if (gyro) visee.utiliserGyro();
    if (avecCamera && !cam) notes.push('Caméra indisponible : partie sans caméra.');
    if (!gyro) notes.push('Gyroscope indisponible : fais glisser pour viser, touche l\'écran ou Espace pour tirer, G pour le grappin, F pour la mêlée, R pour recharger.');
  }
  appliquerMode();
  $('t-mode').textContent = notes.join(' ');
  $('btn-ar').disabled = $('btn-sans').disabled = false;
  nouvellePartie();
}

// ---------- Commandes ----------
$('btn-ar').addEventListener('click', () => commencer(true));
$('btn-sans').addEventListener('click', () => commencer(false));
$('btn-rejouer').addEventListener('click', () => { son.demarrer(); nouvellePartie(); });
$('btn-accueil').addEventListener('click', () => { nettoyer(); etat = 'accueil'; montrer('accueil'); });
$('btn-quitter').addEventListener('click', () => { nettoyer(); son.ambiance(false); etat = 'accueil'; montrer('accueil'); libererVerrou(); });
$('btn-pause').addEventListener('click', () => mettrePause(true));
$('btn-reprendre').addEventListener('click', () => mettrePause(false));
$('btn-recentrer').addEventListener('click', () => {
  if (suivi) { try { suivi.XR8.XrController.recenter(); } catch (e) { /* rien */ } }
  else visee.recentrer();
  mettrePause(false);
});
$('btn-son').addEventListener('click', e => {
  son.couper(!son.coupe);
  e.currentTarget.textContent = son.coupe ? 'Son : coupé' : 'Son : activé';
  e.currentTarget.setAttribute('aria-pressed', String(!son.coupe));
});

const tir = $('btn-tir');
tir.addEventListener('pointerdown', e => { e.preventDefault(); if (etat === 'jeu') { tirEnfonce = true; tirer(); } });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) tir.addEventListener(ev, () => { tirEnfonce = false; });
$('btn-grappin').addEventListener('pointerdown', e => { e.preventDefault(); if (etat === 'jeu') grappin(); });
$('btn-melee').addEventListener('pointerdown', e => { e.preventDefault(); if (etat === 'jeu') melee(); });
$('btn-recharge').addEventListener('pointerdown', e => { e.preventDefault(); if (etat === 'jeu') recharger(); });
visee.surTape = () => { if (etat === 'jeu') tirer(); };

addEventListener('keydown', e => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === ' ' && etat === 'jeu') { e.preventDefault(); tirEnfonce = true; tirer(); }
  else if ((k === 'g' || k === 'e') && etat === 'jeu') grappin();
  else if ((k === 'f' || k === 'v') && etat === 'jeu') melee();
  else if (k === 'r' && etat === 'jeu') recharger();
  else if (k === 'p' || k === 'escape') mettrePause(etat === 'jeu');
});
addEventListener('keyup', e => { if (e.key === ' ') tirEnfonce = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) mettrePause(true); });
document.addEventListener('contextmenu', e => e.preventDefault());

// Accès pour les tests automatisés (adresse terminée par ?test).
if (new URLSearchParams(location.search).has('test')) {
  window.__jeu = {
    get camera() { return camera; }, visee, joueur, get spectres() { return spectres; }, get bonus() { return bonus; },
    tirer, grappin, melee, recharger, apparaitre, lacherBonus, lancerVague, lasers,
    get vie() { return vie; }, get bouclier() { return bouclier; }, get charges() { return charges; }
  };
}

// ---------- Chargement ----------
$('t-record').textContent = meilleur.toLocaleString('fr-FR');
const mediasPrets = prechargerMedias((n, total) => { $('t-chargement').textContent = `Chargement des spectres… ${n} / ${total}`; })
  .then(() => { $('t-chargement').textContent = 'Les sept spectres sont prêts.'; });
montrer('accueil');
