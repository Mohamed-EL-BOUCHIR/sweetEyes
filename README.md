# SweetEyes

**Application web d'aide au dépistage de la rétinopathie diabétique par intelligence artificielle.**

## Présentation

SweetEyes est une application web destinée à accompagner les médecins dans le dépistage de la rétinopathie diabétique à partir de photographies du fond d'œil.

Elle intègre un système d'intelligence artificielle permettant d'estimer le stade de sévérité de la rétinopathie, associé à des fonctionnalités de gestion des patients, de suivi des examens, de validation médicale et de génération de documents PDF.

Le projet a été développé dans un cadre académique en suivant la méthodologie agile Scrum.

> **Avertissement médical :** SweetEyes est un prototype académique d'aide à la décision. Il ne constitue pas un dispositif de diagnostic médical validé. La décision clinique finale relève du médecin.

## Fonctionnalités

### Authentification et sécurité

- Authentification des médecins.
- Gestion des sessions côté serveur.
- Hachage des mots de passe.
- Contrôle d'accès selon les rôles et les autorisations.
- Protection des dossiers patients.

### Gestion des patients et des examens

- Enregistrement des patients.
- Recherche et identification par CIN.
- Enregistrement des examens associés aux patients.
- Consultation de l'historique des analyses.
- Filtrage des examens.
- Consultation des détails des examens.

### Intelligence artificielle

- Importation et préparation des images rétiniennes.
- Recadrage, rotation et ajustement des images.
- Validation technique des fichiers importés.
- Filtrage des images non rétiniennes avec MobileNetV2.
- Classification en cinq stades avec EfficientNet-B0.
- Affichage du stade prédit et du score de confiance.
- Visualisation des cinq scores de classification.
- Consultation des caractéristiques et des limites du modèle.

### Validation et documents médicaux

- Confirmation ou correction du stade prédit par le médecin.
- Conservation de la prédiction originale de l'IA.
- Enregistrement des observations médicales.
- Génération des comptes rendus médicaux.
- Génération des ordonnances.
- Prévisualisation et téléchargement des documents PDF.

### Interface utilisateur

- Tableau de bord et statistiques.
- Interface responsive.
- Prise en charge du français, de l'anglais et de l'arabe.
- Affichage de droite à gauche (RTL) pour la langue arabe.
- Thèmes clair et sombre.

## Technologies utilisées

| Composant | Technologie |
|---|---|
| Frontend | React, Vite |
| Backend | Python, FastAPI |
| Serveur ASGI | Uvicorn |
| Base de données | SQLite |
| Validation des données | Pydantic |
| Traitement des images | Pillow |
| Intelligence artificielle | TensorFlow, Keras |
| Filtrage rétinien | MobileNetV2 |
| Classification | EfficientNet-B0 |
| Génération PDF | ReportLab |
| Tests automatisés | Pytest |
| Qualité du code frontend | ESLint |
| Modélisation | UML, PlantUML, Mermaid |
| Gestion de projet | Scrum, Jira |
| Gestion de versions | Git, GitHub |

## Architecture générale

SweetEyes repose sur une architecture client-serveur séparant la présentation, la logique métier, la persistance des données et les traitements d'intelligence artificielle.

```mermaid
flowchart TB
    U["Médecin"] --> F["Frontend — React / Vite"]
    F <-->|"API REST"| B["Backend — FastAPI"]
    B <--> D[("SQLite")]
    B --> V["Validation technique des images"]
    V --> M["MobileNetV2"]
    M -->|"Image rétinienne"| E["EfficientNet-B0"]
    E -->|"Prédiction et scores"| B
    B --> P["ReportLab — Documents PDF"]
```

Pour plus de détails, consulter la [documentation de l'architecture logicielle](docs/architecture.md).

## Architecture du dépôt

```text
sweetEyes/
├── backend/
│   ├── app/
│   │   ├── core/
│   │   ├── db/
│   │   ├── models/
│   │   ├── routers/
│   │   ├── schemas/
│   │   ├── services/
│   │   └── main.py
│   ├── models/
│   ├── retinal_filter/
│   ├── scripts/
│   ├── test_data/
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   ├── package.json
│   └── package-lock.json
├── docs/
│   ├── diagrams/
│   ├── scrum/
│   ├── sprint-1/
│   ├── sprint-2/
│   ├── architecture.md
│   ├── api_contract.md
│   ├── database_schema.md
│   └── installation_guide.md
├── README.md
└── .gitignore
```

## Classification de la rétinopathie diabétique

Le modèle EfficientNet-B0 estime le stade de sévérité parmi cinq classes.

| Stade | Classification |
|---|---|
| 0 | Absence de rétinopathie diabétique apparente |
| 1 | Rétinopathie non proliférante légère |
| 2 | Rétinopathie non proliférante modérée |
| 3 | Rétinopathie non proliférante sévère |
| 4 | Rétinopathie diabétique proliférante |

Les résultats produits par le modèle sont soumis à la validation du médecin.

## Installation et démarrage

Consulter le [guide d'installation](docs/installation_guide.md) pour les instructions détaillées concernant :

- Les prérequis techniques.
- L'installation des dépendances.
- La configuration des modèles IA.
- L'initialisation de la base de données.
- Le démarrage du backend et du frontend.
- L'exécution des tests.

### Services locaux

| Service | Adresse |
|---|---|
| Application frontend | http://localhost:5173 |
| API backend | http://localhost:8000 |
| Documentation Swagger | http://localhost:8000/docs |
| Documentation ReDoc | http://localhost:8000/redoc |

## Validation technique

La validation logicielle repose sur des tests automatisés, des vérifications de la qualité du code et des tests fonctionnels de l'application.

### Résultats

Résultats obtenus sur la version de référence `4ad1264` :

| Vérification | Résultat |
|---|---|
| Suites de tests backend | 13 |
| Tests automatisés réussis | 164/164 |
| Taux de réussite des tests | 100 % |
| Tests échoués | 0 |
| Avertissements pytest | 1 |
| Durée des tests backend | 27,42 secondes |
| Vérification ESLint | Réussie |
| Build frontend | Réussi |
| Durée du build | 819 ms |
| Validation fonctionnelle locale | Réalisée |

### Exécution des tests backend

```bash
cd backend
source .venv/bin/activate
python -m pytest -q
```

### Vérification du frontend

```bash
cd frontend
npm run lint
npm run build
```

Ces résultats concernent la validation logicielle de l'application et ne constituent pas une validation clinique du modèle d'intelligence artificielle.

## Documentation

### Documentation technique

- [Architecture logicielle](docs/architecture.md)
- [Diagrammes UML](docs/diagrams/)
- [Contrat API](docs/api_contract.md)
- [Schéma de la base de données](docs/database_schema.md)
- [Documentation du backend](backend/README.md)
- [Guide d'installation](docs/installation_guide.md)

### Intelligence artificielle

- [Documentation du modèle](docs/sprint-1/model-documentation.md)
- [Évaluation du modèle](docs/sprint-1/model-testing.md)
- [Téléchargement et vérification du modèle](backend/models/README.md)

### Gestion du projet

- [Definition of Done](docs/scrum/definition-of-done.md)
- [Bilan du Sprint 1](docs/sprint-1/sprint-1-review.md)
- [Bilan du Sprint 2](docs/sprint-2/sprint-2-review.md)

## Attribution du modèle IA

Le modèle EfficientNet-B0 pré-entraîné utilisé dans SweetEyes est fourni par **manudaza** sous licence **CC BY-NC 4.0**.

- Source : [Retinal Triage EfficientNet-B0](https://huggingface.co/manudaza/retinal-triage-efficientnetb0)
- Licence : [Creative Commons BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)
- Révision : `69e8cfcdd9342900254065c089996eb6adb3e634`

## Confidentialité et cadre d'utilisation

SweetEyes est destiné à un usage académique et non commercial.

Les démonstrations et les tests doivent utiliser des données fictives ou des images dont l'utilisation est autorisée.

Les informations médicales doivent être traitées dans le respect de la confidentialité des patients.

L'intelligence artificielle constitue une aide à l'évaluation médicale et ne remplace ni l'expertise du médecin ni un diagnostic clinique.

---

**SweetEyes — Projet académique, 2026–2027.**
