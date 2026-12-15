# SUIVI-ECO

Pages de suivi de l'économie française du compte GuillaumePoignet.
Mis à jour le 14/12/2026 (audit) ; la version précédente datait du 05/08/2026.

## Ce que contient ce dépôt
Le code des pages, et rien d'autre : aucune série, aucun chiffre, aucune
note. Les données vivent dans le dépôt privé GuillaumePoignet/DEPOT-AGENT-ECO.
La page ouverte dans le navigateur du propriétaire les lit avec sa clé de
lecture GitHub, collée une fois. Sans cette clé, GitHub répond « introuvable » :
le site est public par son adresse, réservé au propriétaire par ses données
(décision du propriétaire, 14/12/2026 : lui seul pour l'instant).

## Le menu (PLAN.md, 13/12/2026) : une entrée par module du socle
1. Vue d'ensemble (M1) : vue-densemble.html
2. Production et branches (M2) : branches.html
3. Population et territoires (M3) : population.html, section communes.html
4. Ménages (M4) : menages.html
5. Échanges et pays (M5) : commerce.html
6. Finances publiques (M6) : finances-publiques.html
7. Financement et dette (M7) : capital.html
8. Monde (M8) : monde.html, section dependances.html
9. Logement, social, éducation (M9, à venir) : services.html
10. Environnement et énergie (M10, à venir) : environnement.html
11. Notes et études : notes.html
12. Agent et simulation : agent.html, simulation.html

index.html est la page d'accueil. observatoire.html et
archive-vue-autonome.html sont d'anciennes versions, hors menu.

## Le code
- assets/commun.js : lecture du dépôt, menu, formats, libellés.
- assets/ui.js : gabarit des pages et panneaux génériques (cartes, courbes,
  classements, explorateur, courbes superposées avec glissement sur un an ou
  cumul sur douze mois, sommaire de page).
- assets/ratios.js : rapports calculés à la lecture (aucun ratio n'est gravé).
- assets/partage.js : partage de la valeur et taux de profit par branche.
- assets/tableau.js, carte.js, matrice.js, simulation.js, agent.js : tableaux,
  cartes, matrice des liens par pays, outil de simulation, agent Eco.
- Une page = une configuration pageRubrique({fichiers, axes, panneaux}).
  Une page dont un seul fichier manque au dépôt ne s'ouvre pas : graver les
  fichiers avant de publier la page qui les lit.
- Après une modification d'un fichier de assets/, changer son numéro ?v= dans
  les pages, pour que les navigateurs ne gardent pas l'ancien.

## Contrôle
Un contrôle automatique compte les panneaux de chaque page et signale les
erreurs de lecture et les libellés sans accent. Il s'exécute dans le
navigateur du propriétaire, avec sa clé.
