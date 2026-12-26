# CIAO CIAO

Commande en ligne, réservation de table, fidélité par boutique et back-office pour les huit boutiques CIAO CIAO. Site en français et en arabe, installable sur mobile.

## Démarrer avec Docker

Prérequis : Docker avec Compose 2.24 ou plus récent.

```sh
infra/scripts/init-env.sh        # crée .env avec des secrets aléatoires
# dans .env : ADMIN_EMAIL et PUBLIC_URL
docker compose up -d --build
```

- Site : `http://localhost`. Back-office : `http://localhost/admin`. API documentée : `http://localhost/api/docs`.
- Premier accès : `ADMIN_EMAIL` et `ADMIN_PASSWORD` de `.env`. Le mot de passe est à changer à la connexion.
- Huit recettes et six formations types (sans date ni prix) sont publiées dès l'installation. Recettes et formations se gèrent dans le back-office, Contenus.
- Par défaut, le catalogue et les boutiques sont présents, mais **sans prix et sans service en ligne** : ces règles doivent venir de CIAO CIAO.

### Recette avec données fictives

Avant le premier démarrage, dans `.env` : `DEMO_MODE=true`, `SEED_DEMO=true` et `DEMO_PASSWORD=<au choix>`. Comptes : `direction`, `marketing`, `boutique`, `reservations`, `commandes`, `cuisine`, `livreur`, `compta`, tous `@demo.ciaociao.tn`. Prix (tirés au hasard), zones et capacités sont inventés, le paiement est simulé.

Pour repartir de zéro (efface toutes les données) : `docker compose down -v`.

### HTTPS

Dans `.env` : `DOMAIN`, `ACME_EMAIL`, `PUBLIC_URL=https://<domaine>`, `COOKIE_SECURE=true`, puis :

```sh
docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d --build
```

## Développer

Node 22 et PostgreSQL 16 (`postgres://ciao:ciao@localhost:5432/ciao`).

```sh
npm ci && npm run build -w apps/api && npm run migrate && SEED_DEMO=true npm run seed
DEMO_MODE=true PAYMENT_WEBHOOK_SECRET=secret-de-developpement npm run dev:api
npm run dev:web
npm test                                                   # API, base ciao_test recréée
BASE_URL=http://localhost node apps/web/e2e/parcours.cjs   # navigateur, pile de recette
```

| Dossier | Rôle |
|---|---|
| `apps/api` | API NestJS, worker, migrations, données initiales |
| `apps/web` | Next.js : site, espace client, back-office, cuisine |
| `infra` | Proxy, sauvegarde, restauration |
| `docs` | [Exploitation](docs/EXPLOITATION.md), [décisions et points à confirmer](docs/DECISIONS.md), [recette](docs/RECETTE.md) |
