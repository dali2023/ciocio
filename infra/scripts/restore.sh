#!/bin/sh
# Restaure une sauvegarde : infra/scripts/restore.sh backups/AAAAMMJJ-HHMMSS
# Remplace TOUTES les données actuelles ; une sauvegarde de sécurité est prise avant.
set -eu
[ -f "${1:?Dossier de sauvegarde requis}/base.dump" ] || { echo "base.dump introuvable dans $1" >&2; exit 1; }
src=$(cd "$1" && pwd); cd "$(dirname "$0")/../.."
printf 'Remplacer les données actuelles par %s ? Tapez OUI : ' "$src"; read -r a; [ "$a" = OUI ] || exit 1
sh infra/scripts/backup.sh
docker compose stop api worker web
docker compose exec -T db sh -c 'dropdb --force -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB" && pg_restore --exit-on-error --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$src/base.dump"
docker compose run --rm --no-deps --user root --cap-add CHOWN --cap-add DAC_OVERRIDE -v "$src:/src:ro" api sh -c 'find /data/uploads -mindepth 1 -delete; tar -xzf /src/medias.tgz -C /data/uploads && chown -R node:node /data/uploads'
docker compose up -d
echo "Restauration terminée."
