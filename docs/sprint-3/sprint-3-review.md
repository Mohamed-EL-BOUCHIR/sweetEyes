# Sprint 3 — Review, Validation d'intégration et clôture

## 1. Informations générales

| Élément | Description |
|---|---|
| Projet | SweetEyes |
| Sprint | Sprint 3 |
| Période planifiée | 16 décembre – 30 décembre 2026 |
| Méthodologie | Scrum |

## 2. Objectif du Sprint (Sprint Goal)

Réaliser un parcours de consultation complet permettant
au médecin de confirmer ou corriger le stade prédit,
d'enregistrer un examen associé à un patient, de consulter
son historique et de générer un compte rendu médical ou
une ordonnance au format PDF, sur ordinateur et mobile.

## 3. User Stories

| Référence Jira | User Story | Fonctionnalité livrée |
|---|---|---|
| SCRUM-42 | US09 | Interface responsive |
| SCRUM-45 | US11 | Enregistrement d'une analyse associée à un patient |
| SCRUM-46 | US12 | Consultation de l'historique des analyses par patient |
| SCRUM-48 | US13 | Génération d'un rapport médical ou d'une ordonnance PDF |
| SCRUM-56 | US20 | Vérification et correction du stade prédit par l'IA |

## 4. Incrément réalisé

### 4.1. Gestion des patients

- Création des dossiers patients.
- Recherche par identifiant national.
- Association des patients aux médecins autorisés.
- Validation des données saisies.
- Prévention des doublons.
- Contrôle d'accès aux dossiers patients.

Les fonctionnalités sont exposées par des endpoints
FastAPI et intégrées dans l'interface React.

Références principales : SCRUM-73 et SCRUM-75.

### 4.2. Gestion des examens et historique

- Enregistrement des prédictions réellement produites
  par le modèle d'intelligence artificielle.
- Association des examens aux patients.
- Conservation du stade prédit, du score de confiance,
  de la date d'analyse et de la version du modèle.
- Consultation de l'historique individuel des patients.
- Filtrage des examens.
- Consultation des détails d'un examen.
- Protection des données contre les accès non autorisés.

La prédiction et son enregistrement sont réalisés
côté serveur, garantissant que les résultats enregistrés
proviennent du pipeline IA de l'application.

Références principales : SCRUM-46 et SCRUM-74.

### 4.3. Validation médicale

Le médecin peut confirmer ou corriger le stade
proposé par le modèle d'intelligence artificielle.

Les informations suivantes sont conservées :

- Stade initial prédit par l'IA.
- Stade validé par le médecin.
- Date de validation médicale.
- Observations médicales.

La séparation entre prédiction automatique et décision
médicale assure la traçabilité de l'examen.

Référence principale : SCRUM-71.

### 4.4. Rapports médicaux et ordonnances

- Préparation des comptes rendus médicaux.
- Création des ordonnances.
- Association des documents aux examens validés.
- Enregistrement des documents médicaux.
- Génération et prévisualisation des fichiers PDF.
- Téléchargement sécurisé des documents.

La génération des fichiers PDF est réalisée
côté backend avec ReportLab.

Références principales : SCRUM-76, SCRUM-89 et SCRUM-90.

### 4.5. Interface utilisateur responsive

- Adaptation des écrans aux ordinateurs et mobiles.
- Amélioration de la navigation.
- Prévention des débordements de contenu.
- Amélioration de l'accessibilité clavier.
- Intégration du parcours patient et examen.

Référence principale : SCRUM-77.

## 5. Évolution de la base de données

Le schéma SQLite a été enrichi pour prendre en charge
les nouvelles fonctionnalités.

Les principales entités métier sont :

- doctors : comptes des médecins.
- sessions : sessions d'authentification.
- patients : dossiers patients.
- analyses : examens rétiniens.
- prescriptions : documents médicaux.

Des données fictives ont été ajoutées pour faciliter
les tests et les démonstrations.

Consulter le [schéma de la base de données](../database_schema.md)
pour davantage de détails.

## 6. Validation technique

Les tests automatisés ont été enrichis afin de couvrir :

- La création et la recherche des patients.
- La consultation de l'historique.
- L'enregistrement des examens.
- Le filtrage des analyses.
- La validation médicale.
- La création et la génération des documents.
- Les règles de contrôle d'accès.

Les fonctionnalités ont également fait l'objet
de vérifications manuelles avec Swagger UI
et l'interface web.

Les résultats consolidés de la version finale sont
présentés dans le [cahier de recette](../acceptance_testing.md).

## 7. Scénario de démonstration — Sprint Review

1. Se connecter en tant que médecin.
2. Créer ou rechercher un patient.
3. Sélectionner son dossier.
4. Importer une photographie rétinienne.
5. Préparer l'image et lancer l'analyse.
6. Consulter le résultat proposé par l'IA.
7. Confirmer ou corriger le stade prédit.
8. Consulter l'examen dans l'historique.
9. Préparer un compte rendu ou une ordonnance.
10. Prévisualiser et télécharger le document PDF.

## 8. Collaboration et intégration

Les développements ont été organisés en branches
fonctionnelles Git.

Les contributions ont été intégrées dans la branche
principale à travers des Pull Requests GitHub.

La coordination entre les développements backend
et frontend a permis de construire un parcours
de consultation cohérent.

## 9. Points d'amélioration pour le Sprint 4

- Enrichir les informations issues du modèle IA.
- Proposer un tableau de bord statistique.
- Améliorer l'accessibilité linguistique.
- Consolider l'expérience utilisateur.
- Finaliser les tests d'intégration.
- Préparer les livrables techniques et académiques.

## 10. Conclusion

L'incrément réalisé durant le Sprint 3 permet
de passer d'une analyse rétinienne indépendante
à un parcours de consultation associé à un patient.

SweetEyes intègre désormais la gestion des dossiers,
l'historique des examens, la validation médicale
et la production de documents médicaux.

L'objectif fonctionnel du sprint est satisfait
par les fonctionnalités implémentées.
La clôture officielle reste soumise à la Sprint Review.
