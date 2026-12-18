# Sweet Eyes

**Sweet Eyes** est une application d'imagerie médicale dédiée au dépistage et à l'évaluation de la rétinopathie diabétique à partir de photographies du fond d'œil, s'appuyant sur un modèle de classification **EfficientNet-B0** à 5 stades de sévérité.

> **État du projet (Fin Sprint 2 — Parcours sécurisé & filtrage rétinien) :** L'application complète est opérationnelle : authentification médecin par sessions serveur SQLite (`/login`), validation technique des fichiers, **filtrage pré-analyse des images non rétiniennes (`MobileNetV2`)**, inférence **Retinal Triage EfficientNet-B0**, gestion avancée des erreurs/réessais et page dédiée **Modèle & Limites (`/model`)**. Validation vérifiée : **`46/46` tests automatisés `pytest`**, `eslint` et `vite build` sans erreur.

> **Avertissement clinique :** Sweet Eyes et son modèle EfficientNet-B0 sont conçus à des fins de recherche et d'aide à la décision. Ils ne sont **pas validés pour le diagnostic clinique** et ne remplacent en aucun cas l'avis d'un ophtalmologue ou d'un professionnel de santé qualifié.

## Architecture du dépôt

```text
sweetEyes/
├── backend/                # API FastAPI, auth SQLite, filtre MobileNetV2, EfficientNet-B0 & pytest
│   ├── app/
│   │   ├── core/           # Configuration, hachage sécurité et dépendances d'accès
│   │   ├── db/             # Base SQLite (comptes médecins & sessions serveur)
│   │   ├── models/         # Interface BaseModel & EfficientNetModel
│   │   ├── routers/        # Routes /auth (login, logout, me)
│   │   ├── schemas/        # Schémas Pydantic (Auth, PredictionResponse)
│   │   └── services/       # Authentification, validation d'images & prédiction
│   ├── models/             # Documentation modèle & empreinte SHA256 (poids .keras locaux)
│   ├── retinal_filter/     # Filtre pré-analyse MobileNetV2 & seuils de décision
│   ├── scripts/            # Vérification d'environnement, inférence et évaluation IA
│   ├── test_data/          # Échantillon de test IDRiD & labels
│   └── tests/              # 6 suites pytest (46 tests automatisés)
├── frontend/               # Application web React (Vite)
├── docs/                   # Documentation technique (contrat d'API) et suivi Scrum
│   ├── api_contract.md
│   ├── scrum/
│   │   └── definition-of-done.md
│   ├── sprint-1/
│   │   ├── model-documentation.md
│   │   ├── model-testing.md
│   │   └── sprint-1-review.md
│   └── sprint-2/
│       └── sprint-2-review.md
├── .gitignore
└── README.md
```

## Fonctionnalités principales

- **Page d'accueil (`/`)** : Présentation de Sweet Eyes, explication de la rétinopathie diabétique, échelle de sévérité en 5 stades, guide d'utilisation et spécifications du modèle.
- **Authentification médecin (`/login`)** :
  - Connexion par e-mail et mot de passe via `POST /auth/login` (mots de passe hachés, jetons Bearer stockés en hash SHA-256 dans SQLite avec expiration).
  - Protection de la route `/analyze`, restauration automatique de session (`GET /auth/me`), déconnexion (`POST /auth/logout`) et comptes de démonstration pré-remplissables.
- **Page Modèle & Limites (`/model`)** : Source Hugging Face (`manudaza/retinal-triage-efficientnetb0`, révision `69e8cfc`), licence `CC BY-NC 4.0`, pipeline `MobileNetV2` + `EfficientNetB0`, performances (APTOS 2019 & IDRiD) et limites connues.
- **Import, validation et préparation d'image (`/analyze`)** :
  - Validation côté client et serveur (`JPEG`/`PNG`, non vide, max 10 Mo, max 20M pixels).
  - Recadrage interactif (`react-easy-crop`), zoom, rotation par pas de 90°, choix de marge (`Noir`/`Blanc`) et export `<canvas>` en `224 x 224` JPEG.
- **Filtrage rétinien, inférence & gestion d'erreurs** :
  - Filtrage pré-analyse **MobileNetV2** rejetant les images non rétiniennes (`422`) et signalant les images incertaines (`422`) avant l'inférence.
  - Indicateurs de chargement (bouton, overlay éditeur et zone résultats), effacement automatique des anciens résultats, affichage du stade prédit + support des 5 scores, et actions directes (*Changer d'image* / *Réessayer*).
  - Bandeau unifié de prototype académique et limites cliniques.

### Comptes de démonstration (créés automatiquement au démarrage du backend)

| Médecin | Spécialité / Rôle | E-mail | Mot de passe |
| :--- | :--- | :--- | :--- |
| Dr. Mohamed EL BOUCHIR | Chief of Ophthalmology (`admin`) | `dr.elbouchir@sweeteyes.local` | `ElBouchirEyes2026!` |
| Dr. Yahya BERGHABI | Retina Specialist (`doctor`) | `dr.berghabi@sweeteyes.local` | `BerghabiEyes2026!` |
| Dr. Mohamed SOUABNI | Ophthalmology (`doctor`) | `dr.souabni@sweeteyes.local` | `SouabniEyes2026!` |
| Dr. Amine JABRANE | Endocrinology (`doctor`) | `dr.jabrane@sweeteyes.local` | `JabraneEyes2026!` |

## Spécifications du modèle

| Paramètre | Valeur |
| :--- | :--- |
| Architecture | EfficientNet-B0 |
| Tenseur d'entrée | `224 x 224 x 3` RVB |
| Sortie | Softmax 5 classes (Stades 0 à 4) |
| Jeu d'entraînement | APTOS-2019 Blindness Detection |

### Échelle de sévérité clinique

| Stade | Libellé | Description clinique |
| :--- | :--- | :--- |
| `0` | Aucune RD | Aucune rétinopathie apparente |
| `1` | Légère | Rétinopathie diabétique non proliférante légère |
| `2` | Modérée | Rétinopathie diabétique non proliférante modérée |
| `3` | Sévère | Rétinopathie diabétique non proliférante sévère |
| `4` | Proliférante | Rétinopathie diabétique proliférante |

## Installation et lancement

### 1. Backend (FastAPI + Modèle IA)

#### Prérequis

- Python `3.10` à `3.12` *(recommandé pour la compatibilité `tensorflow-cpu==2.21.0`)*

#### Étapes

```bash
cd backend
python -m venv .venv
```

Activer l'environnement virtuel :

```powershell
# Windows (PowerShell)
.\.venv\Scripts\Activate.ps1
```

```bash
# macOS / Linux
source .venv/bin/activate
```

Installer les dépendances (FastAPI + TensorFlow/Keras) :

```bash
pip install -r requirements.txt
```

Télécharger les poids du modèle pré-entraîné (`efficientnetb0_finetuned_patched.keras`, ~23,4 Mo) dans `backend/models/` et vérifier son empreinte SHA-256 en suivant [`backend/models/README.md`](backend/models/README.md).

Démarrer le serveur :
Contrôler les sessions côté serveur, protéger les routes privées et vérifier refus sans session, identifiants invalides et accès inter-comptes. Préparer les règles d’accès pour Sprint 3.
```bash
uvicorn app.main:app --reload
```

- API : `http://localhost:8000`
- Documentation interactive (Swagger UI) : `http://localhost:8000/docs`

#### Vérifier l'environnement et lancer les tests backend

```bash
cd backend
python scripts/check_environment.py
python -m pytest -v
```

### 2. Frontend (React / Vite)

#### Prérequis

- Node.js >= 18
- npm >= 9

#### Étapes

```bash
cd frontend
npm install
```

#### Configuration

La configuration de l'endpoint est centralisée dans `frontend/src/config/api.js` et lit la variable d'environnement `REACT_APP_API_URL` (définie dans `frontend/.env` à partir de `frontend/.env.example`) :

```env
REACT_APP_API_URL=http://localhost:8000
```

#### Commandes

```bash
# Démarrer le serveur de développement (http://localhost:5173)
npm run dev

# Vérifier le code avec ESLint
npm run lint

# Générer le build de production
npm run build
```

## Documentation complémentaire

- **Contrat d'API (Frontend ↔ Backend)** : voir [`docs/api_contract.md`](docs/api_contract.md)
- **Definition of Done (Scrum)** : voir [`docs/scrum/definition-of-done.md`](docs/scrum/definition-of-done.md)
- **Bilan & validation Sprint 2** : voir [`docs/sprint-2/sprint-2-review.md`](docs/sprint-2/sprint-2-review.md)
- **Bilan & validation Sprint 1** : voir [`docs/sprint-1/sprint-1-review.md`](docs/sprint-1/sprint-1-review.md)
- **Modèle IA & tests Sprint 1** : voir [`docs/sprint-1/model-documentation.md`](docs/sprint-1/model-documentation.md) et [`docs/sprint-1/model-testing.md`](docs/sprint-1/model-testing.md)
- **Détails backend** : voir [`backend/README.md`](backend/README.md)

## Contrat API FastAPI attendu (résumé)

- **Authentification** : `POST /auth/login` → renvoie `access_token` (Bearer), `GET /auth/me`, `POST /auth/logout`
- **Prédiction** : `POST /predict` (header `Authorization: Bearer <token>`, `multipart/form-data` champ `image`)
- **Réponse (`200 OK`)** :

```json
{
  "grade": 2,
  "confidence": 0.91
}
```
