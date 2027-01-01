# Extra Roll Score

Compteur de points rapide, **100 % local et hors ligne**, conçu pour le jeu de société **Extra Roll** (PWA React/Vite + Android Capacitor 8).

## Fonctionnalités

- **Saisie rapide par joueur** : incréments `+1 / +2 / +3 / +4 / +5 / +6` (valeurs exactes des cartes d’œufs), saisie directe au clavier numérique et mode **« 💥 Éliminé (0 œuf) »**.
- **Gestion des Œufs d’or (multiplicateurs)** : sélection en un geste (`×1`, `×2`, `×3`, `×4`), avec choix du mode **Cumulatif** (`×2, ×3, ×4`) ou **Doublant** (`×2, ×4, ×8`) dans les réglages.
- **Primes d’élimination (+10 pts)** : bouton raccourci `🎯 +10` directement sur la carte de chaque joueur, conservé même si le joueur est éliminé de la manche.
- **Correction à tout moment** : historique complet des manches cliquable pour corriger n’importe quel score passé, plus bouton **Annuler (↶)**.
- **Objectif configurable & détection du vainqueur** : 100 points par défaut (préréglages 50 / 100 / 150 / 200 ou libre), détection automatique du gagnant et des égalités.
- **Thème graphique Extra Roll** : jaune œuf, coquille crème, rouge stop & œuf d’or (plus un thème sombre *Poêle de Nuit* et un thème doux *Basse-cour Crème*).
- **Écran maintenu allumé** : Screen Wake Lock sur Web/PWA et `FLAG_KEEP_SCREEN_ON` sur Android natif (sans aucune permission supplémentaire).
- **100 % privé** : zéro CDN, zéro police distante, zéro traceur, données stockées uniquement en local (`localStorage`).

## Développement local

```bash
npm install
npm run dev
```

### Validation complète (Web + Android)

```bash
# 1. Mode Web / GitHub Pages
VITE_BASE_PATH=/extra-roll-score/ npm run build
VITE_BASE_PATH=/extra-roll-score/ npm test

# 2. Mode Android (Capacitor)
VITE_BASE_PATH=/ npm run build
VITE_BASE_PATH=/ npm test
```

## Crédits audio

Les 3 chants de coq embarqués en local (`public/sounds/*.m4a`) proviennent de Wikimedia Commons :
- `rooster-start.m4a` : issu de `File:Rooster_crowing.ogg` (CC BY-SA 4.0)
- `rooster-round.m4a` : issu de `File:Small_rooster_crowing.ogg` (Domaine public)
- `rooster-victory.m4a` : issu de `File:Medium_rooster_crowing.ogg` (Domaine public)

## Publication Web (GitHub Pages) & Android

- **GitHub Pages** : automatique sur `main` via `.github/workflows/pages.yml`.
- **Android (APK + AAB signés)** : via `.github/workflows/android-release.yml` (Node 22, Java 21, Android SDK 36) avec les secrets GitHub :
  - `EXTRAROLL_ANDROID_KEYSTORE` (keystore encodé en base64)
  - `EXTRAROLL_ANDROID_KEY_PASSWORD`
  - `EXTRAROLL_ANDROID_KEY_ALIAS` (optionnel, défaut `extra-roll-score`)
