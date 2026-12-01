# Papeles

> **Vos papiers voyagent avec ceux qui partent.**

Application mobile qui met en relation des **voyageurs bénévoles** et des personnes qui veulent faire porter
quelques **feuilles A4** de la France vers le Maghreb.

Stack : **Expo SDK 58** (React Native, Expo Router, TypeScript) + **Supabase** (Auth, Postgres, RLS).

## Ce qui marche déjà

- Connexion sans mot de passe (code à 6 chiffres par e-mail)
- Profil (prénom, nom), acceptation des règles de la communauté
- **Voyageur** : ajouter / annuler un trajet (ville, date, mode, n° de vol facultatif, nombre de pages max)
- **Expéditeur** : chercher par ville de départ / d'arrivée → le voyageur apparaît en **initiales** (« A. B. ») → demande en un clic
- **Demandes** : le voyageur accepte ou refuse, l'expéditeur peut annuler ; le prénom n'est révélé qu'après acceptation
- **Conversation** (temps réel) après acceptation, pour convenir de la remise
- **Remise sécurisée** : le voyageur photographie le contenu de l'enveloppe ouverte (obligatoire) avant de confirmer « J'ai récupéré le document »
- **Suivi** : en attente → acceptée → remise → livrée (confirmée par l'expéditeur)
- **Rendez-vous** : lieu public suggéré (gares, aéroports de la ville de départ), jour et heure ; l'autre confirme
- **Vérification d'identité** : pièce + selfie, validation manuelle par l'équipe → badge « Identité vérifiée »
- **Messagerie** : texte, photo, **PDF** (10 Mo max) et **messages vocaux** (2 min max) ;
  les PDF et vocaux sont **supprimés automatiquement dès la livraison confirmée** (fonction Edge `purge`)
- **Temps réel** : recherche, trajets, demandes et conversations se mettent à jour instantanément
- **Soutenir Papeles** : écran de dons (Profil + après une livraison), paiement à brancher

## Démarrer (Mac)

```bash
git clone https://github.com/hamouda95/papeles.git && cd papeles
npm install
cp .env.example .env        # puis remplir avec les clés Supabase
npx expo start              # scanner le QR code avec l'app Expo Go sur le téléphone
```

`i` dans le terminal ouvre le simulateur iOS (nécessite Xcode).

## Mode démo (sans Supabase)

Données fictives en mémoire (`src/lib/demo.ts`), utile pour montrer l'app ou tester l'affichage :

```bash
npm run web:demo      # dans le navigateur, en local
npm run build:demo    # export web statique dans dist-demo/ (aperçu en ligne)
```

N'importe quel e-mail et n'importe quel code à 6 chiffres permettent d'entrer.

## Configurer Supabase (une seule fois)

1. Créer un projet sur supabase.com (région **Europe**, pour le RGPD).
2. **SQL Editor** → exécuter, dans l'ordre, les fichiers de `supabase/migrations/`
   (`…000000_init.sql`, `…000100_messages.sql`, puis `…20261201…_identite_rdv.sql`).
   Elles créent aussi les buckets privés `remises` et `identites` et activent le temps réel sur les messages.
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

## Notifications

La base crée une notification à chaque événement (demande reçue, acceptée, message, rendez-vous,
remise, livraison, identité). Elles alimentent :
- la **pastille** sur l'onglet Demandes et la **bannière** en direct dans l'app (temps réel) ;
- un **e-mail** envoyé par la fonction Edge `supabase/functions/notify` (Gmail SMTP, port 465).
  Les messages rapprochés d'une même conversation ne déclenchent qu'un e-mail toutes les 30 min.

Réglage nécessaire une fois : Supabase → Edge Functions → **Secrets** → ajouter
`GMAIL_APP_PASSWORD` (le mot de passe d'application Gmail de contact.papeles@gmail.com).
Optionnel : `APP_URL` (lien dans les e-mails, par défaut https://papeles--test.expo.app).

## Valider une vérification d'identité (admin)

Dans Supabase : **Storage → identites** pour voir la pièce et le selfie, puis dans le **SQL Editor** :

```sql
-- demandes en attente
select c.id, p.first_name, p.last_name, c.id_photo_path, c.selfie_path, c.created_at
  from identity_checks c join profiles p on p.id = c.user_id
 where c.status = 'en_attente' order by c.created_at;

-- valider (coche automatiquement le badge « vérifié »)
update identity_checks set status = 'validee', reviewed_at = now() where id = '…';

-- ou refuser avec un motif affiché à l'utilisateur
update identity_checks set status = 'refusee', reason = 'Photo floue', reviewed_at = now() where id = '…';
```

RGPD : supprimez ensuite les deux images du bucket `identites`.

## Commandes utiles

```bash
npm run typecheck     # TypeScript
npm run lint          # ESLint
npm run test:db       # tests RLS
```

## Prochaines étapes

1. Dons : achat intégré Apple / Google (expo-iap, nécessite un build de développement)
2. Avis après livraison
3. Notifications push (nouvelle demande, nouveau message, rendez-vous)
4. Suivi du vol (API AeroAPI / Aviationstack) et notifications push
5. Signalement / blocage d'un utilisateur, suppression de compte (obligatoire sur l'App Store)
