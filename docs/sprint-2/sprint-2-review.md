# Sprint 2 — Review, Validation d'Intégration & Clôture

## Objectif du Sprint 2 (Sprint Goal)
Sécuriser le parcours complet de dépistage rétinien : authentification médecin avec sessions serveur, validation technique des fichiers, filtrage intelligent des images non rétiniennes (`MobileNetV2`), amélioration des résultats et de la gestion d'erreurs, et transparence complète sur la source et les limites du modèle IA.

**Statut du Sprint Goal :** ✅ **Atteint**

---

## Incrément livré par domaine (M1, M2, M3, M4)

- **M1 — Intelligence Artificielle (`SCRUM-59`, `SCRUM-60`)** :
  - Sélection, entraînement/validation et intégration du filtre rétinien **MobileNetV2** (`backend/retinal_filter/mobilenetv2_filter.keras`, seuils configurés dans `filter_thresholds.json` avec vérification SHA-256).
  - Trois états de décision : `retinal` (`>= 0.93`), `uncertain` (`0.10–0.93`), `non_retinal` (`<= 0.10`).
  - Ajout de l'échantillon de test IDRiD (`backend/test_data/`).
- **M2 — Authentification & Sécurité (`SCRUM-62`, `SCRUM-63`, `SCRUM-70`)** :
  - Base SQLite (`doctors`, `sessions`), hachage des mots de passe, jetons Bearer stockés en hash SHA-256 avec expiration serveur et révocation (`POST /auth/login`, `POST /auth/logout`, `GET /auth/me`).
  - Protection de `POST /predict` par dépendance `get_current_doctor` et préparation des règles de contrôle d'accès par rôle et par médecin pour les dossiers patients du Sprint 3 (`ensure_patient_record_access`).
  - Ajout de 4 comptes de démonstration et de la suite `test_auth_security.py` (13 tests).
- **M3 — Backend & Intégration Pipeline IA (`SCRUM-65`, `SCRUM-66`)** :
  - Intégration de la pipeline complète dans `POST /predict` : authentification → validation technique (`JPEG`/`PNG`, 10 Mo, 20M px) → filtre `MobileNetV2` (`422` si `non_retinal` ou `uncertain`) → prédiction `EfficientNet-B0`.
  - Ajout de `test_retinal_filter.py` (8 tests) et mise à jour de `conftest.py`.
- **M4 — Frontend React & Expérience Utilisateur (`SCRUM-64`, `SCRUM-67`, `SCRUM-68`, `SCRUM-69`)** :
  - Page `/login` connectée au backend (4 comptes démo cliquables), contexte `AuthProvider`, protection de `/analyze`, affichage du médecin connecté et déconnexion dans la barre de navigation.
  - Amélioration de `AnalysisResult.jsx` : support prêt pour la distribution complète des 5 scores + effacement systématique des anciens résultats à chaque nouvelle analyse ou modification d'image.
  - Gestion structurée des erreurs Frontend (fichiers invalides, images non rétiniennes, images incertaines, serveur indisponible), indicateurs de chargement (bouton, overlay éditeur, panneau résultats) et boutons directs **Changer d'image** / **Réessayer**.
  - Page dédiée `/model` (**Modèle & Limites**) + bandeau unifié de prototype académique et limites cliniques.

---

## Rapport de vérification technique (Fin Sprint 2)

Vérifié sur le commit `main` (`3b2131a`, Windows / Python `3.12.4`, TensorFlow `2.21.0`, Keras `3.12.4`, Node `v22.15.0`) :

| Vérification | Commande | Résultat |
| :--- | :--- | :--- |
| Suite complète backend | `python -m pytest -v` | ✅ **46 / 46 passés** (28,49 s) |
| Qualité code Frontend | `npm run lint` (ESLint) | ✅ 0 erreur, 0 avertissement |
| Compilation Frontend | `npm run build` (Vite) | ✅ Réussi |

### Détail des 46 tests automatisés (`backend/tests/`)
- `test_auth_security.py` (**13 tests**) : hachage mots de passe, comptes de démo, login/logout, expiration/révocation serveur, comptes inactifs, RBAC et isolation inter-comptes (prêt Sprint 3).
- `test_api_integration.py` (**9 tests**) : disponibilité `GET /`, sécurité CORS (`localhost:5173`, `127.0.0.1:5173`, rejet origine inconnue), headers CORS sur erreurs, champ `image` obligatoire, images `RGBA` et niveaux de gris.
- `test_image_upload.py` (**9 tests**) : validation technique JPEG/PNG, fichiers vides, corrompus, > 10 Mo, format non supporté, dimensions excessives.
- `test_retinal_filter.py` (**8 tests**) : acceptation `retinal`, rejet `non_retinal` (`422`), rejet `uncertain` (`422`), filtre indisponible/échec (`503`), ordre de priorité auth → validation technique → filtre.
- `test_prediction.py` (**5 tests**) : service de prédiction, endpoint `/predict` simulé, gestion `503` / `500` et sortie invalide.
- `test_ai_integration.py` (**2 tests**) : prédiction réelle avec `EfficientNetModel` et requête réelle `POST /predict`.

---

## Scénario de démonstration (Sprint Review #2)

1. **Sécurité & Connexion (`SCRUM-62`, `63`, `64`)** : tenter d'accéder à `/analyze` sans connexion → redirection `/login` → connexion en 1 clic avec un compte médecin → affichage du nom dans le header.
2. **Validation & Filtre non rétinien (`SCRUM-59`, `60`, `65`, `66`, `68`)** :
   - Déposer un fichier `.gif` ou `.pdf` → rejet immédiat côté client (*Fichier non accepté*).
   - Soumettre une photo quelconque (non rétinienne) → rejet `422` par `MobileNetV2` → alerte rouge *Image non rétinienne détectée* + bouton *Changer d'image*.
   - Soumettre une image rétinienne atypique → alerte jaune *Image rétinienne incertaine* + boutons *Changer d'image / Réessayer*.
3. **Analyse réussie (`SCRUM-67`)** : soumettre une photographie clinique IDRiD (`backend/test_data/images/`) → chargement + prédiction du stade (`0`–`4`) et score prédit.
4. **Transparence & Limites (`SCRUM-69`)** : ouvrir **Modèle & Limites** (`/model`) depuis le bandeau clinique ou la barre de navigation.

---

## Point ouvert pour le début du Sprint 3 & Rétrospective
- **Point technique en cours (`SCRUM-61`)** : exposer `scores` (5 floats) dans `PredictionResponse` (`backend/app/schemas/prediction.py` & `efficientnet_model.py`) pour activer automatiquement l'affichage des 5 barres déjà prêt dans le Frontend.
- **Climat d'équipe (Niko-Niko Calendar)** : *(à compléter ensemble lors de la Sprint Retrospective #2)*
- **Actions d'amélioration pour le Sprint 3** : *(ex. enchaîner sur les dossiers patients isolés par médecin `US11`/`US12`, la correction médecin `US20`, le rapport PDF `US13` et le dashboard `US14`).*
