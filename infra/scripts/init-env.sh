#!/bin/sh
# Crée .env avec des secrets aléatoires, sans écraser un fichier existant.
set -eu; cd "$(dirname "$0")/../.."
[ -e .env ] && { echo ".env existe déjà." >&2; exit 1; }
umask 077; r() { head -c 64 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | cut -c1-"$1"; }
sed -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(r 32)|" -e "s|^INTERNAL_KEY=.*|INTERNAL_KEY=$(r 40)|" -e "s|^PAYMENT_WEBHOOK_SECRET=.*|PAYMENT_WEBHOOK_SECRET=$(r 40)|" -e "s|^ADMIN_PASSWORD=.*|ADMIN_PASSWORD=$(r 16)|" .env.example > .env
echo ".env créé. Renseignez ADMIN_EMAIL et PUBLIC_URL, puis : docker compose up -d --build"
