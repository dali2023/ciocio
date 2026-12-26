#!/bin/sh
# Sauvegarde immédiate dans ./backups
set -eu; cd "$(dirname "$0")/../.."
exec docker compose run --rm --no-deps backup once
