# Chasse aux spectres

Jeu de tir en réalité augmentée pour iPhone, qui tourne directement dans Safari. Des spectres inspirés du folklore coréen arrivent de partout autour de toi, y compris du plafond et du sol. Tu vises en bougeant le téléphone, le viseur reste au centre de l'écran.

## Jouer

- **Tirer** (bouton bleu à droite) : maintenir pour tirer en continu. Six charges, qui se rechargent dès que tu relâches un peu.
- **Grappin** (bouton vert à gauche) : vise un bonus qui tombe et lance le grappin pour le ramener (+ Vie ou + Bouclier).
- **Radar** : spectres en orange (rouge quand ils sont tout près), bonus en vert. Des flèches au bord de l'écran montrent les spectres hors de vue.
- Sans gyroscope (ordinateur) : fais glisser pour viser, clic ou Espace pour tirer, G pour le grappin, P pour la pause.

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
- `js/visee.js` : la visée au gyroscope, ou au doigt et au clavier
- `js/son.js` : les sons, fabriqués en direct (aucun fichier son)
- `js/config.js` : les réglages

Le jeu utilise [Three.js](https://threejs.org), chargé depuis un CDN. Aucune installation n'est nécessaire.

## Pour plus tard

- Les trois boss
- Les clips définitifs des spectres
