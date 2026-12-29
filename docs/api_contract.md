# Contrat d'API — Sweet Eyes (Frontend ↔ Backend ↔ IA)

Ce document fixe le format exact des échanges entre le **Frontend (React / Vite)**, le **Backend (FastAPI)** et le **Module IA (EfficientNet-B0)** afin que toute l'équipe travaille sur la même interface.

---

## Configuration réseau & CORS

- **URL Backend (dev)** : `http://localhost:8000`
- **URL Frontend (dev)** : `http://localhost:5173` (et `http://127.0.0.1:5173`)
- **Variable d'environnement Frontend** : `REACT_APP_API_URL=http://localhost:8000` (lue dans `frontend/src/config/api.js`)
- **CORS autorisés côté Backend** : `http://localhost:5173`, `http://127.0.0.1:5173` (`GET`, `POST`)

---

## Endpoints

### 1. Vérification du serveur — `GET /`

Permet de vérifier que le serveur FastAPI est bien démarré.

- **Réponse `200 OK`** :

```json
{
  "message": "SweetEyes API is running"
}
```

---

### 2. Prédiction de la rétinopathie diabétique — `POST /predict`

Reçoit une photographie du fond d'œil d'un médecin authentifié, applique la validation technique du fichier, vérifie qu'il s'agit bien d'une image rétinienne via le filtre **MobileNetV2**, exécute l'inférence **EfficientNet-B0** et renvoie le stade estimé ainsi que son score de confiance.

- **Authentification** : obligatoire (`Authorization: Bearer <access_token>`)
- **Content-Type** : `multipart/form-data`
- **Champ fichier obligatoire** : `image`

#### Pipeline de validation en 2 étapes

1. **Validation technique (`backend/app/services/image_service.py`)** :

| Contrainte | Règle | Code HTTP en cas d'échec |
| :--- | :--- | :--- |
| Fichier vide | Interdit | `400 Bad Request` (`"The image is empty"`) |
| Image invalide / corrompue | Vérifiée via Pillow | `400 Bad Request` (`"Invalid or corrupted image"`) |
| Taille maximale | `10 Mo` | `413 Content Too Large` (`"Image exceeds the 10 MB limit"`) |
| Résolution maximale | `20 000 000` pixels | `413 Content Too Large` (`"Image dimensions are too large"`) |
| Formats autorisés | `JPEG`, `PNG` | `415 Unsupported Media Type` (`"Unsupported image format"`) |
| Conversion interne | `RGB` avant inférence | — |

2. **Filtrage intelligent rétinien (`backend/retinal_filter/retinal_validator.py` — MobileNetV2)** :

| Statut retourné | Seuil (`filter_thresholds.json`) | Comportement API |
| :--- | :--- | :--- |
| `retinal` | `score >= 0.93` | L'image est transmise à `EfficientNet-B0` |
| `uncertain` | `0.10 < score < 0.93` | `422 Unprocessable Entity` (`"Uncertain retinal image. Upload another image."`) |
| `non_retinal` | `score <= 0.10` | `422 Unprocessable Entity` (`"Non-retinal image detected"`) |

#### Réponse attendue par le Frontend (`200 OK`)

Contrat consommé par `frontend/src/services/predictionService.js` et défini par `PredictionResponse` :

```json
{
  "grade": 2,
  "confidence": 0.91
}
```

- `grade` (`int`) : entier compris entre `0` et `4`
  - `0` : Aucune RD
  - `1` : Légère
  - `2` : Modérée
  - `3` : Sévère
  - `4` : Proliférante
- `confidence` (`float`) : nombre décimal compris entre `0.0` et `1.0`
- `scores` *(optionnel — prêt côté Frontend pour `SCRUM-61` / `SCRUM-67`)* : tableau de 5 scores Softmax `[p0, p1, p2, p3, p4]` ou objet par classe.
- `inference_time` *(optionnel)* : durée d'inférence en secondes.

#### Autres codes d'erreur possibles

| Code HTTP | Signification | Exemple de réponse |
| :--- | :--- | :--- |
| `401` | Jeton absent, invalide, révoqué ou expiré | `{"detail": "Authentication credentials were not provided"}` |
| `403` | Compte médecin désactivé | `{"detail": "Doctor account is inactive"}` |
| `422` | Champ `image` manquant, image non rétinienne ou incertaine | `{"detail": "Non-retinal image detected"}` |
| `500` | Erreur interne lors de l'inférence IA | `{"detail": "AI prediction failed"}` |
| `503` | Filtre rétinien ou modèle IA indisponible | `{"detail": "Retinal filter unavailable"}` / `{"detail": "AI model is not available"}` |

---

## Interface interne Backend ↔ Module IA

Le modèle IA implémente l'interface `BaseModel` (`backend/app/models/base_model.py`) :

- **Entrée** : `image: PIL.Image.Image` (déjà validée et convertie en `RGB`)
- **Sortie** : dictionnaire compatible avec `PredictionResponse` :

```python
{"grade": 2, "confidence": 0.91}
```

---

## Authentification, Sessions & Règles d'accès (Sprint 3)

### Endpoints d'authentification (`backend/app/routers/auth.py`)

| Endpoint | Accès | Description |
| :--- | :--- | :--- |
| `POST /auth/login` | Public | Vérifie les identifiants (`email`, `password`), crée une session SQLite (`sessions`) avec TTL et renvoie un `access_token` Bearer. |
| `POST /auth/logout` | Privé (`Bearer`) | Révoque immédiatement le jeton courant (`revoked_at`). |
| `GET /auth/me` | Privé (`Bearer`) | Retourne le profil du médecin authentifié (`DoctorProfile`). |

### Contrôle des sessions côté serveur (`backend/app/services/auth_service.py`)

- Les jetons Bearer sont stockés sous forme de hash SHA-256 (`sessions.token_hash`).
- Chaque route privée (`POST /predict`, `GET /auth/me`, `POST /auth/logout`) rejette :
  - `401 Unauthorized` : en-tête `Authorization: Bearer <token>` absent, mal formé, jeton inconnu, session révoquée (`revoked_at != NULL`) ou expirée (`expires_at <= now`).
  - `403 Forbidden` : compte médecin désactivé (`is_active == 0`).
- `revoke_all_doctor_sessions(doctor_id)` permet de révoquer toutes les sessions actives d'un compte.

### Règles d'accès préparées pour le Sprint 3 (`backend/app/core/dependencies.py`)

| Rôle | Permissions |
| :--- | :--- |
| `doctor` | Accès uniquement aux dossiers patients, analyses et données rattachés à son propre `id` (`ensure_patient_record_access`, `ensure_doctor_account_access`, `get_accessible_doctor_id`). Tout accès inter-comptes renvoie `403 Forbidden`. |
| `admin` | Accès complet aux routes réservées (`require_admin` / `require_roles("admin")`) et aux ressources de tous les médecins. |

## Gestion des patients — SCRUM-73

Les endpoints de gestion des patients nécessitent une
session authentifiée.

### Authentification

Header obligatoire :

```http
Authorization: Bearer <access_token>
```

### 1. Enregistrer un patient

**Endpoint :** `POST /patients`

**Content-Type :** `application/json`

#### Corps de la requête

```json
{
    "cin": "DEMO202601",
    "full_name": "Patient Test"
}
```

#### Règles métier

- Le CIN est obligatoire, unique et normalisé en majuscules.
- Le CIN doit contenir uniquement des caractères
  alphanumériques ASCII, avec un maximum de 32 caractères.
- Le nom complet est obligatoire.
- Le médecin propriétaire est déterminé automatiquement
  à partir de la session authentifiée.
- Un patient existant et accessible est réutilisé si
  son nom correspond.
- Aucun dossier existant n'est écrasé.

#### Exemple de réponse

```json
{
    "id": 4,
    "cin": "DEMO202601",
    "full_name": "Patient Test"
}
```

#### Codes HTTP

| Code | Description |
|---|---|
| 201 | Patient créé avec succès |
| 200 | Patient existant retourné |
| 401 | Authentification requise |
| 403 | Rôle non autorisé |
| 409 | Conflit lors de l'enregistrement |
| 422 | Données invalides |

### 2. Rechercher un patient

**Endpoint :** `GET /patients/by-cin/{cin}`

Exemple :

```http
GET /patients/by-cin/DEMO202601
```

#### Exemple de réponse

```json
{
    "id": 4,
    "cin": "DEMO202601",
    "full_name": "Patient Test"
}
```

#### Codes HTTP

| Code | Description |
|---|---|
| 200 | Patient trouvé |
| 401 | Authentification requise |
| 403 | Rôle non autorisé |
| 404 | Patient introuvable ou inaccessible |
| 422 | Format du CIN invalide |

### 3. Consulter l'historique des analyses

**Endpoint :** `GET /patients/{cin}/analyses`

Les analyses autorisées sont retournées dans l'ordre
chronologique décroissant.

Un patient sans analyse possède un historique vide.

Les règles d'accès dépendent du rôle et du médecin
associé aux dossiers.

### Confidentialité

Les réponses ne contiennent ni les identifiants internes
des médecins propriétaires ni les informations sensibles
d'authentification.

Les données utilisées pour les tests sont fictives.

Pour un usage en production, la confidentialité des CIN
dans les URL, les journaux et les réponses de conflit
doit faire l'objet de mesures complémentaires.

---

## SCRUM-74 — Gestion des examens

Tous les endpoints suivants nécessitent une authentification Bearer.

### Enregistrement d'une analyse

**Endpoint :** `POST /analyses`

**Format :** `multipart/form-data`

| Paramètre | Type | Obligatoire |
|---|---|---|
| patient_id | integer | Oui |
| image | JPEG / PNG | Oui |

Le backend effectue les opérations suivantes :

1. Vérification des droits d'accès au patient.
2. Validation technique de l'image.
3. Vérification du caractère rétinien de l'image.
4. Prédiction du stade par le modèle EfficientNet-B0.
5. Enregistrement du résultat dans la base de données.
6. Retour de l'analyse enregistrée.

**Réponse :** `201 Created`

Exemple :

```json
{
  "id": 4,
  "patient_id": 4,
  "analyzed_at": "2026-12-19T20:30:54Z",
  "predicted_grade": 3,
  "confidence": 0.591,
  "validated_grade": null,
  "validated_at": null,
  "model_version": "efficientnetb0_finetuned_patched.keras",
  "notes": null
}
```

Le stade prédit et le score de confiance sont calculés par
le backend et ne sont pas fournis par le frontend.

Aucune analyse n'est enregistrée si la validation de l'image
ou la prédiction échoue.

### Consultation et filtrage des analyses

**Endpoint :** `GET /analyses`

**Paramètres facultatifs :**

| Paramètre | Description |
|---|---|
| cin | CIN du patient |
| date_from | Date de début (YYYY-MM-DD) |
| date_to | Date de fin (YYYY-MM-DD) |
| predicted_grade | Stade prédit (0 à 4) |
| validated_grade | Stade validé (0 à 4) |
| validation_status | pending ou validated |
| limit | Nombre maximal de résultats (20 par défaut, 100 maximum) |
| offset | Nombre de résultats à ignorer (0 par défaut) |

Les analyses sont triées de la plus récente à la plus ancienne.

La réponse contient :

- `total` : nombre total d'analyses correspondant aux filtres.
- `limit` : limite de pagination.
- `offset` : décalage de pagination.
- `analyses` : liste des analyses avec les informations du patient.

**Réponse :** `200 OK`

Un médecin ne peut consulter que les analyses auxquelles
il est autorisé à accéder.

### Consultation des détails d'une analyse

**Endpoint :** `GET /analyses/{analysis_id}`

Retourne les informations détaillées d'un examen :

- Identifiant de l'analyse.
- Informations du patient.
- Date de l'analyse.
- Stade prédit par l'IA.
- Score de confiance.
- Stade validé par le médecin.
- Date de validation.
- Version du modèle.
- Notes médicales.
- Scores de classification, lorsqu'ils sont disponibles.
- Métadonnées des ordonnances associées.

**Réponse :** `200 OK`

Une analyse inexistante ou inaccessible retourne une erreur
`404 Not Found`.

La génération et le téléchargement des documents PDF
relèvent de la US13.

### Compatibilité avec les fonctionnalités existantes

L'endpoint `POST /predict` reste disponible pour effectuer
une prédiction sans enregistrer d'analyse.

L'endpoint `GET /patients/{cin}/analyses` reste disponible
pour consulter l'historique d'un patient.

La confirmation ou la correction du stade prédit relève
de la US20.

SweetEyes reste un prototype académique et ne constitue
pas un dispositif de diagnostic médical validé.


---

## API finale — Endpoints complémentaires

Les routes protégées nécessitent un jeton Bearer valide.

### Répertoire des patients

**GET /patients**

Retourne la liste des patients accessibles au médecin
authentifié.

### Validation médicale — SCRUM-71

**PATCH /analyses/{analysis_id}/validation**

Exemple de requête JSON fictive :

```json
{
  "validated_grade": 2,
  "notes": "Validation simulée pour démonstration académique."
}
```

Le stade validé doit être compris entre 0 et 4.

Cette opération conserve la prédiction originale
de l'IA et enregistre séparément la décision médicale.

Réponse : 200 OK.

### Scores de classification — SCRUM-61

Les modèles de réponse des endpoints POST /predict
et POST /analyses prennent en charge les cinq scores
de classification.

Exemple de réponse de POST /predict :

```json
{
  "grade": 2,
  "confidence": 0.80,
  "scores": [0.03, 0.05, 0.80, 0.08, 0.04]
}
```

Les valeurs sont illustratives.

Les scores peuvent être absents lorsque les données
correspondantes ne sont pas disponibles.

### Gestion des documents médicaux — SCRUM-89 et SCRUM-90

| Méthode | Endpoint | Fonction |
|---|---|---|
| POST | /documents | Créer un document |
| GET | /documents | Lister les documents |
| GET | /documents/detail/{document_id} | Consulter les détails |
| GET | /documents/{document_id} | Récupérer le document enregistré |
| POST | /documents/preview | Générer un aperçu PDF |
| GET | /documents/{document_id}/pdf | Télécharger le PDF |

Exemple de création d'un compte rendu fictif :

```json
{
  "analysis_id": 4,
  "document_type": "report",
  "diagnosis_note": "Examen fictif de démonstration.",
  "recommendations": "Document académique.",
  "follow_up_date": null,
  "items": []
}
```

Types de documents :

- `report` : compte rendu médical.
- `prescription` : ordonnance.

Une ordonnance doit contenir au moins une ligne.
Un compte rendu ne contient pas de lignes d'ordonnance.

L'examen doit avoir été validé médicalement avant
la génération du document.

Les endpoints de prévisualisation et de téléchargement
retournent un contenu de type application/pdf.

La liste des documents accepte le paramètre facultatif
`cin`.

### Tableau de bord — SCRUM-82

**GET /dashboard/stats**

Retourne les statistiques autorisées pour le médecin.

Exemple de réponse :

```json
{
  "total_analyses": 10,
  "validated_analyses": 7,
  "pending_analyses": 3,
  "grade_distribution": [
    {"grade": 0, "count": 2},
    {"grade": 1, "count": 1},
    {"grade": 2, "count": 3},
    {"grade": 3, "count": 1},
    {"grade": 4, "count": 0}
  ]
}
```

Les valeurs sont illustratives.

## Documentation interactive

La documentation OpenAPI générée à partir du code
est accessible à :

http://localhost:8000/docs

Elle constitue la référence pour les schémas complets
des requêtes, réponses et paramètres.

## Version de référence

Contrat actualisé à partir du commit `4ad1264`.


