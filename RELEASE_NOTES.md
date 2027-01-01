# Notes de version — Extra Roll Score

## v1.0.1 (2027-01-01)

Correctif d’ergonomie sur la saisie rapide des points (**WebApp PWA** + **Android APK/AAB**).

### Corrections
- **Boutons d’œufs fidèles au jeu (`+1` à `+6`)** : remplacement des anciens boutons (`+1/+2/+3/+5/+10/+15`) par les valeurs exactes des cartes d’œufs d’Extra Roll (`+1`, `+2`, `+3`, `+4`, `+5`, `+6`).

### Validation
- Suite automatisée (`node --test` : 16 tests) et builds Web (`VITE_BASE_PATH=/extra-roll-score/`) + Android (`VITE_BASE_PATH=/`) validés.
- Compilation signée APK/AAB (`versionCode 2`, `versionName 1.0.1`) avec la même clé historique et vérifications `apksigner` / `jarsigner` / `aapt` (non-debuggable) sur GitHub Actions.
- *Avertissement* : les tests automatisés et la compilation CI ne remplacent pas une validation physique sur téléphone Android réel.

---

## v1.0.0 (2026-12-28)

Première version unifiée **WebApp (PWA hors ligne)** + **Application Android signée (`APK` + `AAB`)**.

### Nouveautés
- **Identité officielle Extra Roll** : fond rouge vif facetté, ombres bleu marine, écran d’accueil avec sélection 3 à 10 joueurs, grille compacte 2 colonnes (6 joueurs visibles sans scroll) et boutons splash jaune.
- **Saisie ultra-rapide des points** : tiroir de saisie par joueur avec effacement automatique du `0` au focus, raccourcis `+1 / +2 / +3 / +5 / +10 / +15`, gestion des **Œufs d’or (multiplicateurs)** en mode cumulatif ou doublant, mode **Éliminé (0 œuf)** et raccourci direct **`+10`** (prime d’élimination) sur chaque carte.
- **Correction & historique** : historique complet des manches cliquable pour corriger n’importe quel score passé et bouton **Annuler (`↶`)**.
- **Effets de tension & ambiance** :
  - 3 vrais chants de coq embarqués en local (début de partie, fin de manche, victoire) avec bouton direct `🔊/🔇`.
  - Retour visuel à l’approche du score final : pulsation jaune (≥ 70 %), vibration enflammée + `🔥 -X` + haptique (≥ 85 %), halo doré `🏆 Gagné` (≥ 100 %).
- **Confort de table & confidentialité** : maintien de l’écran allumé (`FLAG_KEEP_SCREEN_ON` sur Android, Screen Wake Lock sur Web), 100 % hors ligne, zéro traceur, politique de confidentialité intégrée.

### Validation
- Suite automatisée (`node --test` : 15 tests) et builds Web (`VITE_BASE_PATH=/extra-roll-score/`) + Android (`VITE_BASE_PATH=/`) validés.
- Compilation signée APK/AAB, tests unitaires Gradle et vérifications `apksigner` / `jarsigner` / `aapt` (non-debuggable) exécutés sur GitHub Actions.
- *Avertissement* : les tests automatisés et la compilation CI ne remplacent pas une validation physique sur téléphone Android réel.
