# Feuille de route — reconnaissance LSF

Ce document est à la fois une roadmap et un journal des difficultés attendues.
Il doit évoluer avec les expériences : décisions, résultats négatifs, métriques
et changements de protocole doivent y être consignés.

## Objectif

Construire une plateforme pédagogique LSF open source avec une reconnaissance
locale, rapide et honnêtement évaluée. La première livraison ML sera un
prototype mono-signant de l'alphabet, pas un traducteur généraliste.

## Ce que le projet doit démontrer

- conception et versionnage d'un dataset vidéo ;
- prévention des fuites de données ;
- comparaison de plusieurs représentations et modèles ;
- optimisation et déploiement temps réel dans un navigateur ;
- intégration du modèle dans une expérience pédagogique complète ;
- compréhension des limites linguistiques et statistiques du système.

## Phase 3A — studio de collecte

### Livrables

- écran de consentement et choix d'un identifiant anonyme ;
- démonstration de référence et consignes pour chaque lettre ;
- compte à rebours, enregistrement automatique et possibilité de refaire ;
- contrôle de présence, cadrage et netteté de la main ;
- manifeste versionné et stockage local des vidéos hors Git ;
- extraction reproductible des landmarks ;
- tableau de couverture par lettre, session et condition.

### Plan mono-signant

Une session doit rester courte, idéalement 15 à 25 minutes. Les 26 lettres
peuvent être réparties en deux blocs pour limiter la fatigue.

| Élément | Cible V1 |
| --- | ---: |
| Personnes | 1 |
| Jours distincts | 10 minimum |
| Sessions | 20 |
| Prises par lettre/session | 15 |
| Clips de lettres | environ 7 800 |
| Négatifs et transitions | au moins 20 % supplémentaires |
| Appareils | 2 si possible |

Chaque session reçoit une combinaison planifiée de lumière, fond, distance,
angle, vêtements et appareil. Ces variations doivent être enregistrées dans le
manifeste, pas seulement laissées au hasard.

### Structure logique d'un exemple

```text
sample_id
subject_id
session_id
recorded_at
label
is_dynamic
camera_id
handedness
environment_tags
quality_status
consent_version
video_path
landmarks_path
```

### Difficultés

- **Fatigue et dérive du geste** : sessions courtes, pauses et ordre des lettres
  mélangé.
- **Validation linguistique** : les références historiques du projet ne
  suffisent pas nécessairement. Faire vérifier le protocole par une personne
  compétente en LSF dès que possible.
- **Fausse diversité** : changer le fond ne crée pas une nouvelle morphologie de
  main. L'augmentation aide à la robustesse visuelle, pas à la généralisation
  humaine.
- **Déséquilibre** : surveiller automatiquement le nombre de clips acceptés par
  classe plutôt que le nombre simplement enregistrés.
- **Vie privée et volume** : conserver les vidéos brutes hors Git, définir une
  politique de sauvegarde et ne publier que ce qui est explicitement autorisé.

### Critère de sortie

Le pipeline doit pouvoir enregistrer, rejouer, valider et extraire les
landmarks de toutes les classes sans opération manuelle fragile. Le manifeste
doit détecter les doublons, fichiers absents et métadonnées invalides.

## Phase 3B — baselines

### Expériences minimales

1. règles ou k-NN sur landmarks normalisés ;
2. MLP sur une frame ou une fenêtre courte ;
3. TCN/GRU sur séquences de landmarks ;
4. MobileNetV3-Small sur crops RGB ;
5. fusion landmarks + RGB uniquement si elle apporte un gain mesuré.

Les lettres en mouvement doivent être évaluées sur leur séquence complète. Une
image extraite au milieu du mouvement n'est pas un label suffisant.

### Découpage des données

- entraînement : 14 sessions ;
- validation : 3 sessions distinctes ;
- test interne : 2 sessions distinctes ;
- test final fermé : 1 nouvelle session enregistrée après les choix de modèle.

Aucune frame, rafale ou prise voisine d'une session de test ne doit apparaître
à l'entraînement. Un hash des fichiers et un test automatisé contrôleront cette
contrainte.

### Métriques

- macro-F1 et balanced accuracy ;
- précision/rappel par lettre ;
- matrice de confusion ;
- faux positifs sur `unknown` et `no_hand` ;
- calibration des probabilités ;
- stabilité de la prédiction pendant une prise ;
- taille, temps de chargement et latences p50/p95.

### Critères de sortie

- macro-F1 d'au moins 0,90 sur les sessions mono-signantes tenues à l'écart ;
- rappel d'au moins 0,80 pour chaque lettre ;
- faux positifs `unknown` sous 5 % dans le protocole défini ;
- rapport reproductible comparant toutes les baselines.

Ces seuils valident uniquement le prototype personnalisé.

## Phase 3C — intégration navigateur

### Livrables

- export ONNX et vérification de parité avec le modèle source ;
- quantification après mesure de la perte de qualité ;
- chargement dans un Web Worker ;
- WebGPU lorsque disponible, WebAssembly en repli ;
- lissage temporel, seuil d'inconnu et messages pédagogiques ;
- benchmark sur ordinateur et téléphone d'entrée/milieu de gamme.

### Budgets

| Mesure | Cible |
| --- | ---: |
| Flux interactif | 30 FPS |
| Latence p95 landmarks | moins de 15 ms |
| Latence p95 branche RGB | moins de 35 ms |
| Poids total V1 | moins de 5 Mo |
| Données caméra envoyées au serveur | 0 par défaut |

### Difficultés

- disponibilité différente de WebGPU selon les navigateurs ;
- coût du détecteur de mains parfois supérieur à celui du classifieur ;
- mouvements rapides, flou et main partiellement hors cadre ;
- prédictions instables entre deux lettres ;
- écarts numériques après conversion et quantification.

## Phase 3D — première généralisation

Le projet ne pourra parler de modèle LSF général qu'après une collecte avec de
nouvelles personnes.

### Première cible réaliste

- 5 signants externes pour révéler les échecs majeurs ;
- puis 20 signants ou plus pour une première baseline publique ;
- test entièrement signer-independent ;
- diversité documentée sans collecter plus de données personnelles que
  nécessaire.

Le modèle mono-signant pourra servir de préentraînement. Les résultats avant et
après adaptation à une nouvelle personne devront être rapportés séparément.

## Phase 4 — vocabulaire isolé

Après l'alphabet : sélectionner 50, puis 100 à 200 signes pédagogiques avec une
validation LSF. Les corpus publics peuvent aider au préentraînement, mais leurs
licences, variantes linguistiques, annotations et conditions de redistribution
doivent être auditées avant utilisation.

La reconnaissance de mots nécessite souvent les deux mains, le visage, la
posture et le mouvement. L'architecture alphabet ne sera donc pas simplement
réutilisée sans étude.

## Phase 5 — courtes séquences

Cette phase couvre la segmentation temporelle et quelques exercices guidés. La
traduction libre de conversation reste hors périmètre tant que le dataset ne
contient pas les informations grammaticales et non manuelles nécessaires.

## Registre initial des risques

| Risque | Conséquence | Réponse |
| --- | --- | --- |
| Un seul signant | Surapprentissage personnel | Résultats explicitement mono-signants, test par sessions |
| Labels incorrects | Modèle pédagogiquement nuisible | Validation LSF avant publication |
| Fuite entre frames | Scores artificiellement élevés | Split par session et tests automatiques |
| Dataset trop propre | Échec avec une webcam réelle | Négatifs et variations planifiées |
| Modèle trop lourd | Mauvaise expérience | Landmarks-first, budgets stricts, quantification |
| Confiance excessive | Mauvais feedback | Calibration et classe `unknown` |
| Droits insuffisants | Publication impossible | Consentement et licence versionnés |
| Ambition trop large | Projet jamais terminé | Jalons alphabet puis vocabulaire puis séquences |

## Journal de décisions

### 2026-07-12

- Le projet reste centré sur la LSF plutôt que de pivoter vers l'ASL.
- La rareté des ressources LSF est considérée comme une motivation et une
  contribution potentielle du projet.
- La collecte initiale sera réalisée par une seule personne.
- La V1 sera donc décrite comme un prototype personnalisé et un pipeline de
  recherche, sans prétention de généralisation multi-signants.
- L'objectif d'entraînement reste inférieur à 12 heures ; l'architecture légère
  devrait être très en dessous de cette limite. Un H100 n'est pas requis pour
  les premières baselines.

## Prochaines actions

1. définir le format exact du manifeste et la politique de stockage ;
2. construire le studio de collecte dans `apps/web` ;
3. ajouter le contrôle qualité et l'extraction de landmarks ;
4. enregistrer deux sessions pilotes seulement ;
5. auditer ces données avant de lancer la collecte complète ;
6. entraîner les premières baselines et ajuster le protocole ;
7. intégrer le meilleur modèle quantifié dans la pratique caméra.
