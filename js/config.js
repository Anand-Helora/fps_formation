// Réglages du jeu : c'est le seul fichier à toucher pour équilibrer la partie.
// Pour remplacer un clip, garde le même nom de fichier dans assets/spectres/.

// Ordre d'apparition : un nouveau spectre arrive à chaque vague, du plus faible au plus terrifiant.
export const ORDRE = ['sansvisage', 'noyee', 'scelle', 'promise', 'jangsan', 'neufqueues', 'messager'];

// comportement :
//  saccade   avance par à-coups, s'arrête et tressaille
//  sol       sort du sol puis avance
//  bonds     avance par bonds à pieds joints
//  statue    descend du plafond et ne bouge que si on ne la regarde pas
//  spirale   tourne autour du joueur et chuchote dans son dos
//  illusions arrive avec deux copies d'elle-même (une seule est la vraie)
//  lent      très lent, très résistant, son coup traverse le bouclier
export const SPECTRES = {
  sansvisage: {
    nom: 'Le Sans-Visage', fichier: 'assets/spectres/sansvisage.png', image: true,
    pv: 2, vitesse: 1.6, points: 100, degats: 20, hauteur: 1.85, comportement: 'saccade',
    astuce: 'Il avance par à-coups. Vise pendant ses arrêts.'
  },
  noyee: {
    nom: 'La Noyée', fichier: 'assets/spectres/noyee.mp4',
    pv: 3, vitesse: 1.25, points: 120, degats: 20, hauteur: 1.6, comportement: 'sol',
    astuce: 'Elle sort du sol. Pense à regarder vers le bas.'
  },
  scelle: {
    nom: 'Le Scellé', fichier: 'assets/spectres/scelle.mp4',
    pv: 3, vitesse: 2.1, points: 150, degats: 25, hauteur: 1.9, comportement: 'bonds',
    astuce: 'Il avance par bonds. Tire entre deux sauts.'
  },
  promise: {
    nom: 'La Promise', fichier: 'assets/spectres/promise.mp4', desat: 0.75,
    pv: 3, vitesse: 3.4, points: 180, degats: 25, hauteur: 1.75, comportement: 'statue',
    astuce: 'Elle descend du plafond et ne bouge que si tu ne la regardes pas.'
  },
  jangsan: {
    nom: 'La Voix de Jangsan', fichier: 'assets/spectres/jangsan.mp4',
    pv: 4, vitesse: 2.8, points: 220, degats: 30, hauteur: 1.7, comportement: 'spirale',
    astuce: 'Elle tourne autour de toi et chuchote dans ton dos. Écoute d\'où vient sa voix.'
  },
  neufqueues: {
    nom: 'La Neuf-Queues', fichier: 'assets/spectres/neufqueues.mp4',
    pv: 5, vitesse: 2.2, points: 260, degats: 30, hauteur: 1.6, comportement: 'illusions',
    astuce: 'Elle arrive avec deux copies d\'elle-même. Une seule est la vraie.'
  },
  messager: {
    nom: 'Le Messager', fichier: 'assets/spectres/messager.mp4', ignoreBouclier: true,
    pv: 12, vitesse: 0.75, points: 600, degats: 60, hauteur: 2.3, comportement: 'lent',
    astuce: 'Très lent, mais il encaisse énormément et son toucher traverse le bouclier.'
  }
};

export const JOUEUR = {
  vie: 100,
  bouclier: 50,
  bouclierMax: 100,
  chargeur: 12,        // tirs laser avant de devoir recharger
  cadence: 0.18,       // secondes entre deux tirs
  rechargement: 1.3,   // secondes pour recharger (bouton Recharger)
  vitesseLaser: 16,    // m/s : assez lent pour voir le trait voyager
  aideVisee: [16, 32], // rayons (pixels) des cercles testés autour du viseur si le centre passe à côté
  porteeAttaque: 1.35, // distance (m) à laquelle un spectre frappe
  degatsLeurre: 10,
  soinVie: 35,
  soinBouclier: 40
};

// Mêlée : repousse les spectres trop proches, devant soi.
export const MELEE = {
  portee: 3.2,         // m
  demiAngle: 70,       // degrés de part et d'autre du regard
  recul: 3.5,          // m de recul
  etourdi: 0.9,        // secondes pendant lesquelles le spectre ne peut pas avancer
  attente: 1.6         // secondes avant de pouvoir recommencer
};

// Hauteur des yeux au-dessus du sol (m) : le sol est à -HAUTEUR_YEUX.
export const HAUTEUR_YEUX = 1.55;

// Composition d'une vague : le nouveau spectre est présenté deux fois,
// les autres sont tirés au sort en favorisant les plus récents.
// Le Messager ferme chaque vague à partir de la vague 7.
export function composerVague(n) {
  const dispo = ORDRE.slice(0, Math.min(ORDRE.length, n)).filter(t => t !== 'messager');
  const nouveau = ORDRE[n - 1];
  const total = Math.min(4 + n * 2, 22);
  const avecMessager = n >= ORDRE.length;
  const liste = [];
  if (nouveau && nouveau !== 'messager') liste.push(nouveau, nouveau);
  while (liste.length < total - (avecMessager ? 1 : 0)) {
    const i = dispo.length - 1 - Math.floor(Math.pow(Math.random(), 1.4) * dispo.length);
    liste.push(dispo[Math.max(0, i)]);
  }
  for (let i = liste.length - 1; i > 1; i--) {
    const j = 2 + Math.floor(Math.random() * (i - 1));
    [liste[i], liste[j]] = [liste[j], liste[i]];
  }
  if (avecMessager) liste.push('messager');
  return {
    liste,
    intervalle: Math.max(1.1, 3.2 - n * 0.25),
    simultanes: Math.min(3 + Math.floor(n / 2), 7),
    multVitesse: 1 + Math.max(0, n - ORDRE.length) * 0.06
  };
}
