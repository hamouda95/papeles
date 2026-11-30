# Relais Docs (nom provisoire)

Application mobile qui met en relation des **voyageurs bénévoles** et des personnes qui veulent faire porter
quelques **feuilles A4** de la France vers le Maghreb.

Stack : **Expo SDK 58** (React Native, Expo Router, TypeScript) + **Supabase** (Auth, Postgres, RLS).

## Ce qui marche déjà

- Connexion sans mot de passe (code à 6 chiffres par e-mail)
- Profil (prénom, nom), acceptation des règles de la communauté
- **Voyageur** : ajouter / annuler un trajet (ville, date, mode, n° de vol facultatif, nombre de pages max)
- **Expéditeur** : chercher par ville de départ / d'arrivée → le voyageur apparaît en **initiales** (« A. B. ») → demande en un clic
- **Demandes** : le voyageur accepte ou refuse, l'expéditeur peut annuler ; le prénom n'est révélé qu'après acceptation

## Démarrer (Mac)

```bash
git clone <url-du-repo> && cd relais-docs
npm install
cp .env.example .env        # puis remplir avec les clés Supabase
npx expo start              # scanner le QR code avec l'app Expo Go sur le téléphone
```

`i` dans le terminal ouvre le simulateur iOS (nécessite Xcode).

## Configurer Supabase (une seule fois)

1. Créer un projet sur supabase.com (région **Europe**, pour le RGPD).
2. **SQL Editor** → coller et exécuter `supabase/migrations/20261130000000_init.sql`.
3. **Authentication → Sign In / Providers → Email** : activé.
4. **Authentication → Emails → Magic Link** : remplacer le lien par le code, par exemple :
   ```html
   <h2>Votre code de connexion</h2>
   <p>{{ .Token }}</p>
   ```
5. **Project Settings → API** : copier l'URL et la clé *publishable* dans `.env`.

> L'envoi d'e-mails intégré à Supabase est limité (quelques e-mails par heure) : suffisant pour développer,
> il faudra brancher un SMTP (Resend, Brevo…) avant le lancement.

## Sécurité des données

Les clients ne lisent jamais directement les tables des autres utilisateurs :

| Objet | Rôle |
|---|---|
| `trip_search` (vue) | trajets ouverts à venir, voyageur réduit à ses initiales, sans n° de vol |
| `my_requests` (vue) | mes demandes envoyées/reçues ; prénom de l'autre seulement après acceptation |
| `respond_request()` / `cancel_request()` | seuls moyens de changer le statut d'une demande |

Tests de sécurité (Postgres embarqué, aucune connexion nécessaire) :

```bash
npm run test:db
```

## Commandes utiles

```bash
npm run typecheck     # TypeScript
npm run lint          # ESLint
npm run test:db       # tests RLS
```

## Prochaines étapes

1. Messagerie dans l'app après acceptation + photo du contenu à la remise
2. Statuts « remis » / « livré » + avis
3. Vérification d'identité (manuelle au départ → champ `verified`)
4. Suivi du vol (API AeroAPI / Aviationstack) et notifications push
5. Signalement / blocage d'un utilisateur, suppression de compte (obligatoire sur l'App Store)
