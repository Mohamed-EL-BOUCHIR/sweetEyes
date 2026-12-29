# SweetEyes — Backend

Backend REST développé avec Python et FastAPI.

## Fonctionnalités

- Authentification et gestion des sessions.
- Autorisation selon le rôle et les droits d'accès.
- Validation technique des images JPEG et PNG.
- Filtrage rétinien avec MobileNetV2.
- Prédiction avec EfficientNet-B0.
- Gestion des patients et des examens.
- Historique et filtrage des analyses.
- Validation médicale.
- Génération des documents PDF.
- Statistiques du tableau de bord.

## Structure

```text
backend/
├── app/
│   ├── core/
│   ├── db/
│   ├── models/
│   ├── routers/
│   ├── schemas/
│   ├── services/
│   └── main.py
├── models/
├── retinal_filter/
├── scripts/
├── test_data/
├── tests/
└── requirements.txt
```

## Installation

Consulter le [guide d'installation](../docs/installation_guide.md).

## Exécution

```bash
source .venv/bin/activate
python -m uvicorn app.main:app --reload
```

- API : http://localhost:8000
- Swagger : http://localhost:8000/docs

## Tests automatisés

```bash
python -m pytest -q
```

### Résultats de validation

- 13 suites de tests.
- 164 tests réussis.
- Aucun échec.
- Un avertissement.
- Temps d'exécution : 27,42 secondes.

Résultats obtenus sur la version `4ad1264`
dans l'environnement local de validation.

## Documentation technique

- [Architecture](../docs/architecture.md)
- [Contrat API](../docs/api_contract.md)
- [Base de données](../docs/database_schema.md)
- [Documentation du modèle](models/README.md)

## Confidentialité

Les examens enregistrés conservent les résultats
de l'analyse, mais pas les images rétiniennes par défaut.

Les données de démonstration doivent être fictives.

SweetEyes est un prototype académique qui ne remplace
pas un diagnostic médical.
