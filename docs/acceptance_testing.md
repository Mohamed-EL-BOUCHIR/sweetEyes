# Cahier de recette — SweetEyes

## 1. Informations générales

| Élément | Description |
|---|---|
| Projet | SweetEyes |
| Type | Application web d'aide au dépistage rétinien |
| Version de référence | 4ad1264 |
| Date de rédaction | 29 décembre 2026 |
| Méthodologie | Scrum |
| Environnement | Local |
| Type de recette | Technique et fonctionnelle |

## 2. Objectifs

La recette permet de vérifier :

- La conformité aux fonctionnalités attendues.
- Le fonctionnement des composants logiciels.
- L'intégration entre le frontend et le backend.
- Le fonctionnement des modèles d'intelligence artificielle.
- Les contrôles d'accès aux données.
- La gestion des examens et des documents médicaux.
- La qualité de l'interface utilisateur.

## 3. Environnement de validation

| Composant | Environnement |
|---|---|
| Système d'exploitation | macOS |
| Architecture | Apple Silicon |
| Python | 3.12.16 |
| Backend | FastAPI |
| Frontend | React et Vite |
| Base de données | SQLite |
| Intelligence artificielle | TensorFlow et Keras |
| Tests backend | Pytest |
| Analyse statique frontend | ESLint |

Les tests fonctionnels utilisent des dossiers
patients fictifs et des images de test.

## 4. Scénarios de recette fonctionnelle

Les tableaux suivants définissent les scénarios
à vérifier lors de la recette finale.

### 4.1. Authentification et sécurité

| ID | Scénario | Résultat attendu |
|---|---|---|
| AUTH-01 | Connexion avec des identifiants valides | Accès à l'espace médical |
| AUTH-02 | Identifiants incorrects | Connexion refusée |
| AUTH-03 | Accès à une ressource protégée sans authentification | Accès refusé |
| AUTH-04 | Déconnexion | Session invalidée |
| AUTH-05 | Accès à un dossier non autorisé | Accès refusé |

### 4.2. Gestion des patients

| ID | Scénario | Résultat attendu |
|---|---|---|
| PAT-01 | Création d'un patient valide | Patient enregistré |
| PAT-02 | Recherche par CIN | Dossier correspondant retourné |
| PAT-03 | Recherche d'un patient inexistant | Message approprié |
| PAT-04 | Enregistrement d'un CIN déjà utilisé | Aucun doublon créé |
| PAT-05 | Saisie de données invalides | Erreur de validation |

### 4.3. Validation des images

| ID | Scénario | Résultat attendu |
|---|---|---|
| IMG-01 | Importation JPEG valide | Image acceptée techniquement |
| IMG-02 | Importation PNG valide | Image acceptée techniquement |
| IMG-03 | Fichier corrompu | Fichier rejeté |
| IMG-04 | Fichier trop volumineux | Fichier rejeté |
| IMG-05 | Format non supporté | Fichier rejeté |
| IMG-06 | Fichier vide | Fichier rejeté |
| IMG-07 | Image non rétinienne | Classification bloquée |
| IMG-08 | Image rétinienne incertaine | Classification bloquée |

### 4.4. Prédiction par intelligence artificielle

| ID | Scénario | Résultat attendu |
|---|---|---|
| AI-01 | Soumission d'une image rétinienne acceptée | Prédiction générée |
| AI-02 | Vérification du stade prédit | Stade compris entre 0 et 4 |
| AI-03 | Vérification de la confiance | Score valide |
| AI-04 | Consultation des scores de classification | Cinq scores disponibles |
| AI-05 | Indisponibilité du modèle | Erreur contrôlée |

### 4.5. Gestion des examens

| ID | Scénario | Résultat attendu |
|---|---|---|
| EXAM-01 | Analyse associée à un patient | Examen enregistré |
| EXAM-02 | Consultation de l'historique | Examens associés retournés |
| EXAM-03 | Filtrage par CIN | Résultats correspondants |
| EXAM-04 | Filtrage par date | Résultats correspondants |
| EXAM-05 | Filtrage par stade | Résultats correspondants |
| EXAM-06 | Consultation d'un examen | Détails disponibles |
| EXAM-07 | Accès à un examen non autorisé | Accès refusé |
| EXAM-08 | Rejet de l'image importée | Aucun examen invalide enregistré |

### 4.6. Validation médicale

| ID | Scénario | Résultat attendu |
|---|---|---|
| MED-01 | Confirmation du stade prédit | Stade validé enregistré |
| MED-02 | Correction du stade prédit | Nouveau stade médical enregistré |
| MED-03 | Ajout d'observations | Observations enregistrées |
| MED-04 | Consultation après correction | Prédiction initiale conservée |

### 4.7. Documents médicaux

| ID | Scénario | Résultat attendu |
|---|---|---|
| DOC-01 | Création d'un compte rendu | Document enregistré |
| DOC-02 | Création d'une ordonnance valide | Document enregistré |
| DOC-03 | Affichage de l'aperçu | Document prévisualisé |
| DOC-04 | Téléchargement PDF | Fichier PDF disponible |
| DOC-05 | Consultation d'un document existant | Informations accessibles |
| DOC-06 | Accès à un document non autorisé | Accès refusé |

### 4.8. Tableau de bord et interface

| ID | Scénario | Résultat attendu |
|---|---|---|
| UI-01 | Consultation du tableau de bord | Statistiques affichées |
| UI-02 | Utilisation du français | Interface traduite |
| UI-03 | Utilisation de l'anglais | Interface traduite |
| UI-04 | Utilisation de l'arabe | Interface traduite en RTL |
| UI-05 | Activation du thème clair | Thème appliqué |
| UI-06 | Activation du thème sombre | Thème appliqué |
| UI-07 | Utilisation sur mobile | Interface adaptée |

## 5. Tests automatisés du backend

### Commande d'exécution

Exécuter depuis le répertoire backend, avec
l'environnement virtuel activé :

    python -m pytest -q

### Résultats obtenus

| Indicateur | Résultat |
|---|---|
| Tests réussis | 164 |
| Tests échoués | 0 |
| Taux de réussite | 100 % |
| Avertissements | 1 |
| Durée d'exécution | 27,42 secondes |

### Périmètre des tests

Les tests automatisés couvrent notamment :

- L'authentification et les contrôles d'accès.
- La validation technique des fichiers.
- Le filtrage des images rétiniennes.
- L'intégration des modèles IA.
- Les services de prédiction.
- La gestion des patients.
- L'enregistrement des examens.
- L'historique et les filtres.
- La validation médicale.
- La gestion des documents.
- Les statistiques du tableau de bord.

## 6. Vérification du frontend

### Analyse statique

    npm run lint

Résultat : exécution réussie.

### Compilation de production

    npm run build

| Indicateur | Résultat |
|---|---|
| Compilation | Réussie |
| Modules transformés | 1645 |
| Durée | 819 ms |
| Taille JavaScript | 426,35 Ko |
| Taille CSS | 108,32 Ko |

## 7. Validation fonctionnelle manuelle

Une vérification locale de l'application intégrée
a été réalisée.

Elle comprend notamment l'utilisation de l'interface,
la gestion des dossiers patients, le parcours
d'analyse rétinienne et la génération de documents.

Le résultat global rapporté est satisfaisant.

Les résultats individuels des scénarios de la
section 4 pourront être consignés lors de la
recette finale avec l'équipe de projet.

## 8. Critères d'acceptation finale

La livraison finale doit satisfaire les critères
suivants :

- Réussite des tests automatisés.
- Compilation réussie du frontend.
- Fonctionnement du parcours d'examen complet.
- Respect des contrôles d'accès.
- Conservation des prédictions initiales.
- Génération des documents médicaux.
- Disponibilité de la documentation technique.
- Disponibilité du guide d'installation.
- Disponibilité du guide utilisateur.

## 9. Conclusion

Les résultats obtenus confirment le bon
fonctionnement logiciel de la version testée
de SweetEyes.

Les tests automatisés et les vérifications
fonctionnelles contribuent à valider l'intégration
des différents composants de l'application.

Cette recette concerne la qualité logicielle
du prototype académique. Elle ne constitue pas
une validation clinique des modèles d'intelligence
artificielle.
