# Sprint 4 — Finalisation, validation et livraison

## 1. Informations générales

| Élément | Description |
|---|---|
| Projet | SweetEyes |
| Sprint | Sprint 4 |
| Méthodologie | Scrum |
| Version de référence testée | 4ad1264 |

## 2. Objectif du Sprint (Sprint Goal)

Finaliser le prototype SweetEyes en enrichissant
les résultats d'intelligence artificielle, en améliorant
l'expérience utilisateur, en proposant des statistiques
d'activité et en préparant les livrables nécessaires
à la présentation et à la livraison du projet.

## 3. Fonctionnalités et travaux réalisés

### 3.1. Scores réels de classification

Référence : SCRUM-61.

Le modèle EfficientNet-B0 expose désormais les scores
réels des cinq classes de rétinopathie diabétique.

Ces scores sont transmis par le backend, affichés
dans l'interface utilisateur et conservés dans
les examens enregistrés.

Cette fonctionnalité améliore la transparence
des résultats proposés par l'intelligence artificielle.

### 3.2. Tableau de bord médical

Référence : SCRUM-82.

Un tableau de bord sécurisé permet au médecin
de consulter des statistiques relatives à son activité.

Les données sont calculées par le backend en tenant
compte des autorisations du médecin connecté.

Cette fonctionnalité facilite la consultation
et la synthèse de l'activité enregistrée.

### 3.3. Support multilingue

Référence : SCRUM-58.

L'application prend en charge trois langues :

- Français (FR).
- Anglais (EN).
- Arabe (AR).

Le support de la langue arabe inclut une disposition
de droite à gauche (RTL).

La gestion des traductions est centralisée
dans le frontend React.

### 3.4. Personnalisation visuelle

- Introduction des thèmes clair et sombre.
- Harmonisation des composants graphiques.
- Amélioration de la lisibilité.
- Modernisation des interfaces médicales.
- Amélioration de la navigation entre les étapes
  du parcours de consultation.

### 3.5. Consolidation du parcours médical

Les différentes fonctionnalités développées durant
les sprints précédents ont été intégrées dans
un parcours utilisateur cohérent :

1. Authentification.
2. Sélection ou création du patient.
3. Importation et préparation de l'image.
4. Filtrage rétinien.
5. Classification par intelligence artificielle.
6. Validation médicale.
7. Enregistrement et consultation de l'examen.
8. Génération des documents médicaux.

## 4. Validation technique finale

La version de référence 4ad1264 a été vérifiée
dans un environnement local macOS avec Python 3.12.16.

| Vérification | Résultat |
|---|---|
| Tests automatisés backend | 164/164 réussis |
| Tests échoués | 0 |
| Durée des tests backend | 27,42 secondes |
| Avertissements pytest | 1 |
| Analyse statique frontend | Réussie |
| Compilation frontend | Réussie |
| Durée de compilation | 819 ms |
| Validation fonctionnelle locale | Réalisée |

### Commandes de vérification

Backend :

    python -m pytest -q

Frontend :

    npm run lint
    npm run build

Consulter le [cahier de recette](../acceptance_testing.md)
pour les scénarios détaillés.

## 5. Évolution de la couverture des tests

| Étape | Nombre de tests réussis |
|---|---|
| Fin du Sprint 2 | 46 |
| Version finale de référence | 164 |

La suite de tests a été enrichie avec 118 tests
supplémentaires depuis la validation du Sprint 2.

Cette évolution accompagne l'extension du périmètre
fonctionnel de l'application.

Le nombre de tests ne constitue toutefois pas
une mesure directe de la couverture du code.

## 6. Livrables du projet

Les livrables techniques et académiques comprennent :

| Livrable | Emplacement |
|---|---|
| Code source | Dépôt GitHub |
| Présentation du projet | README.md |
| Architecture logicielle | docs/architecture.md |
| Diagrammes UML | docs/diagrams/ |
| Documentation API | docs/api_contract.md |
| Schéma de la base de données | docs/database_schema.md |
| Guide d'installation | docs/installation_guide.md |
| Guide utilisateur | docs/user_guide.md |
| Cahier de recette | docs/acceptance_testing.md |
| Documentation des modèles IA | backend/models/ et docs/sprint-1/ |
| Bilans des sprints | docs/sprint-1/ à docs/sprint-4/ |

Le rapport académique final et le support de soutenance
complètent ces livrables lors de la livraison finale.

## 7. Scénario de démonstration finale

1. Présenter la page d'accueil.
2. Se connecter à l'espace médical.
3. Consulter le tableau de bord.
4. Rechercher ou enregistrer un patient fictif.
5. Importer une photographie rétinienne.
6. Présenter le résultat et les scores de classification.
7. Confirmer ou corriger le stade prédit.
8. Consulter l'historique du patient.
9. Générer et télécharger un document PDF.
10. Présenter le support multilingue et le mode RTL.
11. Présenter les thèmes clair et sombre.
12. Présenter la documentation du modèle et ses limites.

## 8. Bilan global du projet

Les quatre sprints ont permis de construire
progressivement une application web intégrant :

- Une architecture frontend/backend.
- Deux modèles d'intelligence artificielle.
- Un pipeline sécurisé de traitement des images.
- Une gestion des utilisateurs et des autorisations.
- Une base de données relationnelle.
- Un parcours de consultation médicale.
- Une gestion de l'historique des examens.
- Une production de documents médicaux.
- Une interface responsive et multilingue.
- Une suite de tests automatisés.
- Une documentation technique et fonctionnelle.

## 9. Perspectives d'évolution

- Amélioration des performances des modèles IA.
- Élargissement des jeux de données d'évaluation.
- Ajout d'outils d'explicabilité des prédictions.
- Renforcement de la sécurité pour un futur déploiement.
- Industrialisation du processus de livraison.
- Évaluation clinique avec des professionnels de santé.

## 10. Conclusion

SweetEyes constitue un prototype académique
fonctionnel d'aide au dépistage de la rétinopathie
diabétique.

Le projet illustre l'intégration de l'intelligence
artificielle dans une application web structurée,
sécurisée et orientée vers les besoins des médecins.

Les résultats techniques témoignent du fonctionnement
logiciel de la solution, sans constituer une validation
clinique.

La décision médicale finale appartient au médecin.

La clôture officielle du sprint et l'acceptation
des livrables seront confirmées lors de la revue finale.
