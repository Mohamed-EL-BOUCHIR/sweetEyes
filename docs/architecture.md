# Architecture logicielle — SweetEyes

## 1. Architecture générale

SweetEyes repose sur une architecture client-serveur organisée
en plusieurs couches : présentation, logique métier,
persistance des données et intelligence artificielle.

Cette organisation favorise la séparation des responsabilités,
la maintenabilité et l'évolution de l'application.

```mermaid
flowchart TB
    U["Médecin"]

    subgraph FRONT["Couche présentation — React / Vite"]
        UI["Interface utilisateur multilingue"]
        WEB["Services API JavaScript"]
        UI --> WEB
    end

    subgraph BACK["Couche métier — FastAPI"]
        API["API REST"]
        AUTH["Authentification et autorisation"]
        PAT["Gestion des patients"]
        ANA["Gestion des examens"]
        VAL["Validation médicale"]
        DOC["Gestion des documents"]
        STAT["Statistiques"]
        IMG["Validation technique des images"]

        API --> AUTH
        API --> PAT
        API --> ANA
        API --> VAL
        API --> DOC
        API --> STAT
        ANA --> IMG
    end

    subgraph AI["Intelligence artificielle"]
        FILTER["Filtre rétinien MobileNetV2"]
        MODEL["Classification EfficientNet-B0"]
        FILTER -->|"Image acceptée"| MODEL
    end

    DB[("Base de données SQLite")]
    PDF["Génération PDF — ReportLab"]

    U --> UI
    WEB <-->|"HTTP / JSON / Multipart / Bearer"| API

    IMG --> FILTER
    MODEL -->|Prédiction et scores| ANA

    AUTH <--> DB
    PAT <--> DB
    ANA <--> DB
    VAL <--> DB
    DOC <--> DB
    STAT --> DB
    DOC --> PDF

    classDef frontend fill:#DBEAFE,stroke:#2563EB,color:#172554
    classDef backend fill:#CCFBF1,stroke:#0D9488,color:#134E4A
    classDef ai fill:#F3E8FF,stroke:#9333EA,color:#581C87

    class UI,WEB frontend
    class API,AUTH,PAT,ANA,VAL,DOC,STAT,IMG backend
    class FILTER,MODEL ai
```

## 2. Couche présentation

Le frontend est développé avec React et Vite.

Il permet notamment :

- L'authentification des médecins.
- La consultation du tableau de bord.
- L'enregistrement et la recherche des patients par CIN.
- L'importation et la préparation des images rétiniennes.
- La consultation des prédictions de l'IA.
- La confirmation ou la correction du stade prédit.
- La consultation de l'historique des examens.
- La génération et le téléchargement des documents médicaux.

L'interface prend en charge le français, l'anglais et l'arabe,
ainsi que les thèmes clair et sombre.

## 3. Couche métier

Le backend est développé en Python avec FastAPI.

Il expose une API REST et centralise les règles métier,
la validation des données, les contrôles d'accès,
l'exécution des modèles IA et la génération des documents.

Le backend est organisé en plusieurs modules :

- `routers/` : routes spécialisées de l'API.
- `services/` : logique métier.
- `schemas/` : validation et sérialisation avec Pydantic.
- `models/` : abstraction et intégration du modèle IA.
- `core/` : configuration et sécurité.
- `db/` : gestion de la base de données.

## 4. Couche intelligence artificielle

Le système utilise deux modèles complémentaires :

### MobileNetV2

Vérifie si l'image fournie correspond à une photographie
rétinienne. Les images non rétiniennes ou incertaines
sont rejetées avant la classification.

### EfficientNet-B0

Estime le stade de la rétinopathie diabétique parmi
cinq classes, de 0 à 4.

Le modèle retourne le stade prédit, le score de confiance
et les scores des cinq classes lorsqu'ils sont disponibles.

Les modèles sont chargés au démarrage du backend et
réutilisés pour les requêtes suivantes.

## 5. Couche persistance

SQLite assure la persistance des données.

Les principales tables sont :

- `doctors`
- `sessions`
- `patients`
- `analyses`
- `prescriptions`
- `prescription_items`

Les relations assurent l'association entre les médecins,
les patients, les examens et les documents médicaux.

## 6. Génération des documents médicaux

ReportLab permet de générer les documents PDF côté serveur.

Les documents peuvent être prévisualisés et téléchargés
depuis l'interface après contrôle des droits d'accès.

## 7. Sécurité

Les principaux mécanismes implémentés sont :

- Hachage des mots de passe.
- Authentification par jeton Bearer.
- Gestion des sessions côté serveur.
- Contrôle d'accès aux dossiers patients.
- Validation technique des fichiers importés.
- Isolation des données selon les droits du médecin.
- Validation des données avec Pydantic.

## 8. Technologies utilisées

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
| Tests | Pytest |
| Qualité frontend | ESLint |
| Gestion de versions | Git, GitHub |
| Gestion de projet | Scrum, Jira |

## 9. Limites

SweetEyes est un prototype académique d'aide à la décision.

Les prédictions produites par l'intelligence artificielle
ne remplacent pas une évaluation médicale.
La décision clinique finale relève du médecin.

## Référence technique

Architecture documentée à partir du code source
du commit `4ad1264`.
