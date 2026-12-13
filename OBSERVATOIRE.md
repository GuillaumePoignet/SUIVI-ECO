# ECO — Observatoire permanent, proposition V1 (13 décembre 2026)

## Objectif
Exhaustivité du socle, simplicité de l'interface. France en priorité, comparaisons internationales, toutes les dimensions et profondeurs historiques effectivement publiées. Ni donnée inventée, ni agrégation implicite, ni confusion stock/flux. Le site historique et le dépôt privé restent intacts.

## Livrable V1
- observatoire.html : six espaces, navigation responsive, tableau de bord de 44 indicateurs, 24 domaines, catalogue de tous les CSV accessibles du socle, graphiques et export par sélection, simulation comptable du solde extérieur, suivi de couverture.
- assets/observatoire-catalogue.json : registre déclaratif de 44 sélections exactes et 19 producteurs à inventorier. Les sources listées sont des points de départ, pas des collecteurs déjà opérationnels.
- assets/observatoire-core.js : lecture des CSV, contrôle des dimensions et unités, dates, périodes, fraîcheur indicative.
- assets/observatoire.js : interface, connexion privée en mémoire, chargement limité à trois fichiers simultanés.
- assets/observatoire.css : charte indépendante responsive.
- outils/test-observatoire.cjs : tests unitaires reproductibles (Node.js, sans dépendance).

## Architecture cible
1. Catalogue de producteurs : inventaire exhaustif et paginé des jeux publics accessibles, identifiants natifs, fréquence, licence, disponibilité, date de publication.
2. Collecte brute : copie fidèle, checksum, date d'extraction, URL, paramètres, statut HTTP, version, limites d'accès et journal d'erreurs. Collecte différentielle lorsque possible. Les données non publiées, sous licence restrictive ou confidentielles ne sont pas inventées ni contournées.
3. Normalisation : identifiant stable producteur/jeu/série/dimensions, période, fréquence, unité, échelle, observation, statut, géographie, méthode, millésime et version. Les révisions sont append-only. Les tables de correspondances portent leur version.
4. Stockage : CSV existants maintenus ; prototype DuckDB et Parquet partitionné pour les volumes plus importants. Les fichiers bruts et observations restent privés. Pas de migration destructive. Mesurer les volumes avant de choisir hébergement et coût.
5. Validation : structure, doublons, unités, ruptures, valeurs manquantes, concordance avec agrégats publiés, bilans et contrôles d'identité ; rejeter une extraction invalide sans écraser la dernière version validée.
6. Publication interne : catalogue de métadonnées, API de consultation ou accès privé local, recherche transversale, exports, graphiques multidimensionnels. Le front public ne contient aucune observation du socle.
7. Actualisation : tâches par fréquence et calendrier producteur, retries avec backoff, alertes d'échec, état dernière collecte réussie versus dernière publication connue. Prévoir un compte de service et des permissions minimales. Aucun workflow planifié n'est activé en V1.
8. Simulations : couche distincte des observations, versions de modèles, hypothèses modifiables, scénarios, tests de bouclage, incertitudes ; un résultat comptable n'est pas une prévision causale.

## Priorités de réalisation
P0 : auditer les 104 CSV existants, leurs champs et en-têtes ; tenir un registre des sources réellement intégrées, des observations et des doublons.
P1 : inventaires complets INSEE (Mélodi/BDM), Banque de France, Eurostat, BCE ; fixer les identifiants et licences ; pilotes d'extraction incrémentale, tests et comparaison des résultats aux publications. Valider les API et leurs conditions avant exécution.
P2 : compléter DARES, DREES, SDES, Douanes, DGFiP, Agreste, RTE, OCDE, FMI, Banque mondiale, BRI, ONU, ILOSTAT, FAOSTAT, data.gouv.fr, puis élargir aux producteurs spécialisés. Inventorier sans limite arbitraire, avec pagination et reprise.
P3 : détail territorial, tables entrées-sorties, énergie et matières, chaînes de production, fiscalité, patrimoine, logement, protection sociale, services publics, transports ; référentiels versionnés.
P4 : explorateur transversal multi-séries, comparateur international, ratios compatibles, exports, calendriers, alertes, contrôle de couverture par producteur et domaine.
P5 : modèles économiques documentés et testés, sans confondre hypothèses et mesures.

## Mesure de couverture
Ne jamais assimiler 104 fichiers à 104 séries. Dénominateurs par catalogue et périmètre, jeux inventoriés, éligibles, collectés, partiels, non accessibles, séries uniques, observations, dates, erreurs et couverture des dimensions. Les totaux restent « inconnus » tant que le dénominateur n'est pas mesuré. Les recouvrements entre producteurs ne sont pas additionnés mécaniquement.

## Trois revues réalisées par le même assistant (non indépendantes)
1. Statistiques : test réel des 44 sélections sur les CSV privés, 44/44 réussites, aucune ambiguïté ni incompatibilité d'unités ; aucune ligne structurellement écartée sur les fichiers testés. Les dernières périodes sont 2024 à août 2026 selon les séries. Cinq dates d'extraction non identifiées par le parseur, affichées comme telles. Correction : filtres explicites, refus des doublons, unités incompatibles et valeurs non numériques ; pas de substitution par une série proche. Simulation sur année commune et unité MEUR exclusivement.
2. Sécurité/robustesse : correction de l'export CSV contre les formules, pas de stockage persistant de la clé dans la nouvelle page, pas d'insertion HTML issue des données, politique CSP et referrer stricte, échec explicite sur la limite du listing GitHub, redirections HTTP refusées. Jeton transmis uniquement à api.github.com, en-tête Authorization. La page historique utilise son mécanisme existant, non audité ici.
3. Interface/cohérence : validation statique des identifiants HTML utilisés par JS (aucun absent ni dupliqué), liens historiques préservés, filtre texte pour les axes de plus de 200 valeurs au lieu de menus géants, recherche accent-insensible, statut d'erreur, absence explicite des dates inconnues, alertes indicatives, distinction lecture du dépôt / collecte producteur.

## Limites et recette avant fusion
- V1 n'est pas une base exhaustive et ne rafraîchit pas encore les producteurs. Les 44 sélections constituent un sous-ensemble des 104 CSV disponibles ; l'explorateur lit les fichiers sur demande.
- Pas de test navigateur réel ni de CI exécutée dans cette séance ; tester la connexion privée, les six onglets, la déconnexion, les gros CSV, l'export et la simulation sur ordinateur et mobile.
- GitHub Contents limite les fichiers/entrées ; les fichiers volumineux nécessiteront une autre couche. La V1 ne remplace pas le moteur de stockage cible.
- Les seuils de fraîcheur 4/8/24 mois sont indicatifs et ne prouvent pas que la source est à jour.
- Le lecteur CSV suit le format du socle, pas l'intégralité des formats statistiques mondiaux ; il ne remplace pas une ingestion SDMX.
- Aucune mise en production ni fusion automatique ; revue indépendante humaine ou agent externe recommandée.

## Extension V1.1 — 13 décembre 2026
13 indicateurs calculés supplémentaires : commerce extérieur, finances publiques, investissement, consommation, épargne et structure de la production. Calcul uniquement sur années communes et sources en MEUR courants ; refus des doublons, fréquences incompatibles et dénominateurs non positifs. Le ratio simple d'épargne n'est pas présenté comme le taux officiel. Documentation des formules et des en-têtes sources. 44 indicateurs directs + 13 calculés = 57 entrées. Pas de nouvelle collecte officielle dans cette extension.

## Décisions du propriétaire — 13 décembre 2026
- Monde entier, en distinguant pays, territoires et agrégats ; ne pas supposer que chaque source couvre tous les États.
- Rafraîchissement dès nouvelle publication : calendrier ou signal si disponible, sinon sondage périodique avec journal des révisions. Aucune promesse de temps réel lorsque la source ne le permet pas.
- Marchés : pétrole, gaz, métaux, indices boursiers, taux et devises ; indiquer délai, unité, devise, marché, contrat et droits de diffusion.
- Veille : publications statistiques, actualité économique et analyses distinctes des données.
- IA : recherche et graphiques sourcés, calculs déterministes, références au producteur, période, unité et fichier. Pas de transmission du socle privé à un fournisseur externe sans accord distinct.
- Design hybride : synthèse claire, explorateur dense et détaillé.

## Extension V1.2 — Inventaire des catalogues
Le collecteur Python autonome `outils/catalogues.py` inventorie les métadonnées publiques de Mélodi, des dataflows Eurostat, des indicateurs de l'API Banque mondiale et des géographies de cette dernière. Il conserve les versions par empreinte SHA-256, contrôle la pagination Banque mondiale, distingue les agrégats de pays et produit un rapport d'ajouts, retraits et modifications. Exécution locale : `python outils/catalogues.py --out ./eco-catalogues`. Tests : `python -m unittest discover -s outils -p 'test_catalogues.py'`. Aucun contenu collecté n'est commité automatiquement. Le catalogue des indicateurs Banque mondiale n'est pas la totalité des séries pays/années. Les métadonnées de dataflow ne sont pas un inventaire de toutes les séries Eurostat.
Documentation : https://inseefrlab.github.io/melodi/reference/get_catalog.html ; https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/sdmx2-1/structure-queries ; https://datahelpdesk.worldbank.org/knowledgebase/articles/898599-indicator-api-queries .
Les API n'ont pas pu être interrogées depuis cette séance ; le code et les tests sont proposés, mais les appels réseau et la recette restent à exécuter. Ne pas activer un calendrier de collecte avant validation des limites et droits de réutilisation. La collecte d'observations et l'actualisation du socle ne sont pas encore implémentées.


## Version 1.3 — 13 décembre 2026

Le tableau de bord comprend 84 sélections directes et 26 indicateurs calculés dans 16 domaines. Les 13 parts de budget rapportent chaque fonction COICOP à la dépense totale des résidents dans le même fichier, en euros courants.

Dans « Branches et domaines », sélectionner une année pour comparer les 17 branches en valeur ajoutée, part de la VA totale, rémunération des salariés rapportée à la VA, EBE et revenu mixte rapportés à la VA, emploi en ETP et heures. Les ratios portent sur le périmètre des branches, qui inclut les entrepreneurs individuels.

Dans « International », rechercher un indicateur WDI, choisir une ou deux géographies et la période. Les séries et le catalogue proviennent de la branche privée `eco-wdi`. Chaque session de lecture utilise une révision unique. Les absences restent vides dans le CSV ; les agrégats disposent de leur propre groupe. Le graphique utilise la même échelle pour les deux géographies. Le CSV contient aussi le code de l’indicateur, son libellé et la source.

L’observatoire vérifie l’identité GitHub du propriétaire avant la lecture des données. Les droits du dépôt privé assurent la protection des fichiers côté serveur. Les pages historiques disposent de leur propre mécanisme de lecture.

Pour reconstruire l’index privé, le workflow `eco-index-wdi.yml` du dépôt de données accepte le tag d’une collecte archivée. La collecte vérifie les empreintes des fichiers distants. La construction de l’index recoupe les nombres d’observations, d’indicateurs et de codes géographiques avec son manifeste.

L’entrée de l’observatoire propose une recherche locale par question ou thème. Le lecteur choisit explicitement sa série française et ses années, puis obtient une note descriptive, une courbe et un export des observations sources. Aucun appel à un modèle externe n’est effectué.
