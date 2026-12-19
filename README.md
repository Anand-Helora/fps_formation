# Chasse aux spectres

Jeu de tir en réalité augmentée pour iPhone, qui tourne directement dans Safari. Des spectres inspirés du folklore coréen arrivent de partout autour de toi, y compris du plafond et du sol. Tu vises en bougeant le téléphone, le viseur reste au centre de l'écran.

## Jouer

- **Tirer** (gros bouton bleu à droite) : tirs laser façon blaster, maintenir pour tirer en continu. Le chargeur contient 12 tirs.
- **Recharger** (petit bouton rouge au-dessus de Tirer) : recharge le laser en 1,3 seconde. Il clignote quand le chargeur est vide.
- **Grappin** (gros bouton vert à gauche) : vise un bonus qui tombe et lance le grappin pour le ramener (+ Vie ou + Bouclier).
- **Mêlée** (petit bouton jaune au-dessus du Grappin) : repousse les spectres trop proches devant toi et les étourdit un instant. Ça interrompt leur attaque.
- **Radar** : spectres en orange (rouge quand ils sont tout près), bonus en vert. Des flèches au bord de l'écran montrent les spectres hors de vue.
- Sans gyroscope (ordinateur) : fais glisser pour viser, clic ou Espace pour tirer, R pour recharger, F pour la mêlée, G pour le grappin, P pour la pause.

## Se déplacer dans la pièce

En réalité augmentée sur téléphone, le jeu suit tes déplacements avec le moteur 8th Wall : les spectres ont une place fixe dans la pièce. Si tu marches, ils restent où ils sont, puis reprennent leur marche vers toi. Le moteur (environ 7 Mo) se télécharge au lancement de la réalité augmentée. S'il ne démarre pas, le jeu repasse automatiquement en mode caméra + gyroscope : les spectres restent alors placés autour de toi.

Si l'écran reste en portrait (rotation verrouillée) alors que tu tiens le téléphone en paysage, l'interface pivote toute seule.

## Les sept spectres

Un nouveau spectre arrive à chaque vague, du plus faible au plus terrifiant.

| Vague | Spectre | Ce qu'il fait |
|---|---|---|
| 1 | Le Sans-Visage | Avance par à-coups, s'arrête et tressaille |
| 2 | La Noyée | Sort du sol puis avance |
| 3 | Le Scellé | Avance par bonds à pieds joints |
| 4 | La Promise | Descend du plafond, ne bouge que si tu ne la regardes pas |
| 5 | La Voix de Jangsan | Tourne autour de toi et chuchote dans ton dos |
| 6 | La Neuf-Queues | Arrive avec deux copies d'elle-même, une seule est la vraie |
| 7 | Le Messager | Très lent, très résistant, son coup traverse le bouclier |

Les spectres attaquent uniquement au corps à corps.

## Mettre le jeu en ligne (GitHub Pages)

La caméra et le gyroscope ne marchent que sur une page en `https`. GitHub Pages le fait gratuitement :

1. Sur GitHub, ouvre **Settings** puis **Pages**.
2. Dans **Build and deployment**, choisis **Deploy from a branch**, branche **main**, dossier **/ (root)**, puis **Save**.
3. Après une minute, le jeu est à l'adresse `https://anand-helora.github.io/fps_formation/`.

Sur l'iPhone, ouvre cette adresse dans Safari, puis **Partager → Sur l'écran d'accueil** pour jouer en plein écran comme une appli.

## Remplacer un clip de spectre

Les clips sont dans `assets/spectres/`. Pour en changer un, remplace le fichier en gardant **exactement le même nom** :

- `sansvisage.png` (image détourée, animée par le code)
- `noyee.mp4`, `scelle.mp4`, `promise.mp4`, `jangsan.mp4`, `neufqueues.mp4`, `messager.mp4`

Format attendu pour les vidéos : MP4 (H.264), spectre sur **fond vert uni** (le vert est retiré en direct dans le jeu), format portrait proche de 3:4 (par exemple 456 × 624), quelques secondes en boucle, sans son. Le geste d'attaque doit être fait sur place : c'est le jeu qui fait avancer le spectre vers le joueur.

## Régler le jeu

Tout l'équilibrage est dans `js/config.js` : points de vie, vitesse, dégâts et taille de chaque spectre, charges et cadence de tir, soins des bonus, composition des vagues.

## Organisation du code

- `index.html` : la page et l'interface (HUD, écrans d'accueil, de pause et de fin)
- `css/jeu.css` : l'apparence
- `js/main.js` : la boucle de jeu, le tir, le grappin, les vagues, le radar
- `js/spectre.js` : les spectres (détourage du fond vert, comportements), les bonus, les particules
- `js/laser.js` : les tirs laser
- `js/suivi.js` : le suivi des déplacements (moteur 8th Wall)
- `js/visee.js` : la visée au gyroscope, ou au doigt et au clavier
- `js/son.js` : les sons, fabriqués en direct (aucun fichier son)
- `js/config.js` : les réglages

Le jeu utilise [Three.js](https://threejs.org), chargé depuis un CDN. Aucune installation n'est nécessaire.

## Crédits et licences

Suivi des déplacements : **8th Wall Engine © 2026 Niantic Spatial, Inc.**, créateur du moteur. Le moteur est utilisé sous l'[XR Engine License Agreement](https://github.com/8thwall/engine/blob/main/LICENSE) et chargé tel quel depuis jsDelivr ; il n'est pas copié dans ce dépôt. Il est fourni « tel quel », sans aucune garantie (voir la licence). Cette licence interdit notamment de vendre un produit dont l'intérêt repose surtout sur le moteur.

## Pour plus tard

- Les trois boss
- Les clips définitifs des spectres
