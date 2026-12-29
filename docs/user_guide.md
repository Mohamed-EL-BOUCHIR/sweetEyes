# Guide utilisateur — SweetEyes

## 1. Introduction

SweetEyes est une application web d'aide au dépistage
de la rétinopathie diabétique utilisant l'intelligence
artificielle.

Elle accompagne le médecin tout au long du parcours
d'examen, depuis l'identification du patient jusqu'à
la génération des documents médicaux.

## 2. Accès à l'application

Après le démarrage des services frontend et backend,
ouvrir un navigateur web et accéder à l'adresse :

http://localhost:5173

La page d'accueil présente les fonctionnalités
de l'application ainsi que les cinq stades de
la rétinopathie diabétique.

## 3. Authentification

Pour accéder à l'espace médical :

1. Cliquer sur le bouton de connexion.
2. Saisir les identifiants du médecin.
3. Valider la connexion.

Chaque médecin dispose d'un espace sécurisé et
accède uniquement aux dossiers autorisés.

## 4. Tableau de bord

Le tableau de bord permet de consulter une synthèse
de l'activité médicale enregistrée dans l'application.

Il facilite la consultation des statistiques relatives
aux patients, aux examens et aux résultats.

## 5. Gestion des patients

### 5.1. Rechercher un patient

1. Accéder à l'espace des patients.
2. Saisir le CIN du patient.
3. Lancer la recherche.
4. Consulter le dossier correspondant.

### 5.2. Enregistrer un nouveau patient

1. Ouvrir le formulaire de création d'un patient.
2. Renseigner le CIN.
3. Renseigner le nom complet.
4. Enregistrer le patient.

Le dossier devient disponible pour les futurs examens.

## 6. Réaliser une analyse rétinienne

### 6.1. Sélection du patient

Sélectionner un patient existant ou créer un nouveau
dossier afin d'associer l'examen à celui-ci.

### 6.2. Importation de l'image

Importer une photographie du fond d'œil au format
JPEG ou PNG.

L'application vérifie la validité technique du fichier.

### 6.3. Préparation de l'image

L'éditeur intégré permet d'ajuster l'image avant
son analyse :

- Recadrage.
- Rotation.
- Zoom.
- Ajustement de la zone d'intérêt.

### 6.4. Filtrage rétinien

Le modèle MobileNetV2 vérifie que l'image correspond
à une photographie rétinienne.

Les images non rétiniennes ou jugées incertaines
sont bloquées avant la classification du stade.

### 6.5. Classification par intelligence artificielle

Le modèle EfficientNet-B0 produit une estimation
du stade de la rétinopathie diabétique.

| Stade | Classification |
|---|---|
| 0 | Absence de rétinopathie diabétique apparente |
| 1 | Rétinopathie non proliférante légère |
| 2 | Rétinopathie non proliférante modérée |
| 3 | Rétinopathie non proliférante sévère |
| 4 | Rétinopathie proliférante |

L'application présente le stade prédit, le score
de confiance et les scores des cinq classes.

## 7. Validation médicale

Après consultation du résultat, le médecin peut :

- Confirmer le stade proposé par l'IA.
- Corriger le stade prédit.
- Ajouter des observations médicales.
- Valider l'examen.

La prédiction initiale de l'IA est conservée
séparément de la décision médicale finale.

## 8. Historique des examens

L'espace historique permet de consulter les examens
précédemment enregistrés.

Le médecin peut :

- Rechercher un dossier par CIN.
- Consulter les examens associés à un patient.
- Filtrer les examens selon les critères disponibles.
- Accéder aux détails d'un examen.
- Consulter la prédiction initiale et le stade validé.
- Consulter les documents médicaux associés.

## 9. Génération des documents médicaux

À partir d'un examen validé, le médecin peut
préparer un compte rendu médical ou une ordonnance.

### 9.1. Compte rendu médical

Renseigner les informations nécessaires :

- Conclusion clinique.
- Conseils au patient.
- Date du prochain contrôle, si nécessaire.

### 9.2. Ordonnance

Si nécessaire, ajouter les traitements ou examens
prescrits par le médecin.

### 9.3. Exportation PDF

1. Générer un aperçu du document.
2. Vérifier les informations.
3. Enregistrer le document.
4. Télécharger le fichier PDF.

Les documents enregistrés restent accessibles
depuis les espaces prévus à cet effet.

## 10. Personnalisation de l'interface

### Langues disponibles

- Français.
- Anglais.
- Arabe.

La version arabe prend en charge l'affichage
de droite à gauche (RTL).

### Thèmes disponibles

- Thème clair.
- Thème sombre.

L'interface est également adaptée aux différentes
tailles d'écran.

## 11. Déconnexion

Cliquer sur le bouton de déconnexion à la fin
de chaque session de travail.

## 12. Confidentialité et limites d'utilisation

SweetEyes est un prototype académique d'aide
à la décision médicale.

Les prédictions générées par l'intelligence
artificielle ne constituent pas un diagnostic
médical définitif.

La responsabilité de la décision clinique
appartient au médecin.

Dans le cadre des démonstrations académiques,
utiliser exclusivement des données fictives
ou des données dont l'utilisation est autorisée.
