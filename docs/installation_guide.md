# Guide d'installation — SweetEyes

## 1. Introduction

Ce document présente les étapes nécessaires pour installer,
configurer et exécuter l'application SweetEyes dans un
environnement local.

## 2. Prérequis

Avant de commencer, installer les outils suivants :

| Outil | Version recommandée |
|---|---|
| Git | Version récente |
| Python | 3.12 |
| Node.js | 22 LTS |
| npm | Version compatible avec Node.js |
| Navigateur Web | Chrome, Firefox, Safari ou Edge |

Une connexion Internet est nécessaire pour télécharger
les dépendances et les modèles d'intelligence artificielle.

## 3. Récupération du projet

Cloner le dépôt GitHub :

```bash
git clone https://github.com/mohamed-el-bouchir/sweetEyes.git
cd sweetEyes
```

## 4. Installation du backend

### 4.1 Création de l'environnement virtuel

```bash
cd backend
python3.12 -m venv .venv
```

### 4.2 Activation de l'environnement virtuel

Sous macOS et Linux :

```bash
source .venv/bin/activate
```

Sous Windows PowerShell :

```powershell
.\.venv\Scripts\Activate.ps1
```

### 4.3 Installation des dépendances

```bash
python -m pip install -r requirements.txt
```

Vérifier les dépendances installées :

```bash
python -m pip check
```

## 5. Configuration des modèles IA

### 5.1 Modèle EfficientNet-B0

Le modèle de classification doit être placé dans
le dossier `backend/models/`.

Depuis le dossier backend :

```bash
cd models

curl -fL --retry 3 \
"https://huggingface.co/manudaza/retinal-triage-efficientnetb0/resolve/69e8cfcdd9342900254065c089996eb6adb3e634/efficientnetb0_finetuned_patched.keras" \
-o efficientnetb0_finetuned_patched.keras
```

### 5.2 Vérification de l'intégrité du modèle

Sous macOS :

```bash
shasum -a 256 -c SHA256SUMS
```

Sous Linux :

```bash
sha256sum -c SHA256SUMS
```

Revenir au dossier backend :

```bash
cd ..
```

### 5.3 Modèle de filtrage rétinien MobileNetV2

Vérifier la présence des fichiers suivants :

```text
backend/retinal_filter/mobilenetv2_filter.keras
backend/retinal_filter/filter_thresholds.json
```

Ces fichiers permettent au backend de vérifier
la nature rétinienne des images importées.

## 6. Base de données

SweetEyes utilise SQLite pour la persistance des données.

La base de données est automatiquement initialisée
au démarrage du backend.

Emplacement par défaut :

```text
backend/data/sweeteyes.db
```

Il est également possible de définir une base dédiée
à la démonstration.

Sous macOS et Linux :

```bash
export SWEETEYES_DB_PATH="$PWD/data/sweeteyes-demo.db"
```

Sous Windows PowerShell :

```powershell
$env:SWEETEYES_DB_PATH = "$PWD/data/sweeteyes-demo.db"
```

Les comptes de démonstration et les données fictives
sont initialisés automatiquement par l'application.

## 7. Démarrage du backend

Depuis le dossier backend, avec l'environnement
virtuel activé :

```bash
python -m uvicorn app.main:app --reload
```

Les services backend sont accessibles aux adresses
suivantes :

| Service | Adresse |
|---|---|
| API REST | http://localhost:8000 |
| Swagger UI | http://localhost:8000/docs |
| ReDoc | http://localhost:8000/redoc |

## 8. Installation du frontend

Ouvrir un nouveau terminal et se placer dans
le dossier frontend :

```bash
cd sweetEyes/frontend
npm ci
```

### 8.1 Configuration de l'API

La configuration de l'adresse du backend est
centralisée dans le fichier :

```text
frontend/src/config/api.js
```

Le frontend utilise par défaut l'adresse :

```text
http://localhost:8000
```

Cette adresse peut être personnalisée dans un
fichier frontend/.env :

```env
REACT_APP_API_URL=http://localhost:8000
```

### 8.2 Démarrage du frontend

```bash
npm run dev
```

L'application est accessible à l'adresse :

http://localhost:5173

## 9. Première utilisation

1. Ouvrir l'application dans un navigateur.
2. Accéder à l'espace de connexion des médecins.
3. Se connecter avec un compte de démonstration.
4. Consulter le tableau de bord.
5. Rechercher ou enregistrer un patient.
6. Importer une photographie rétinienne autorisée.
7. Exécuter l'analyse IA.
8. Consulter et valider les résultats.
9. Générer un compte rendu ou une ordonnance PDF.

## 10. Tests et validation

### 10.1 Tests backend

Depuis le dossier backend, avec l'environnement
virtuel activé :

```bash
python -m pytest -q
```

### 10.2 Vérification du frontend

Depuis le dossier frontend :

```bash
npm run lint
npm run build
```

La commande npm run build génère les fichiers
de production dans le dossier frontend/dist/.

## 11. Arrêt de l'application

Pour arrêter les serveurs frontend et backend,
utiliser Ctrl+C dans leurs terminaux respectifs.

Pour désactiver l'environnement virtuel Python :

```bash
deactivate
```

## 12. Documentation complémentaire

- [Architecture logicielle](architecture.md)
- [Diagrammes UML](diagrams/)
- [Contrat API](api_contract.md)
- [Schéma de la base de données](database_schema.md)
- [Documentation du modèle](sprint-1/model-documentation.md)

## 13. Cadre d'utilisation

SweetEyes est un prototype académique destiné
à l'aide au dépistage de la rétinopathie diabétique.

Pour les démonstrations, utiliser exclusivement
des données fictives et des images autorisées.

Les résultats de l'intelligence artificielle
ne remplacent pas une évaluation médicale.
