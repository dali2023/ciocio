#!/bin/sh
# Une sauvegarde au démarrage puis toutes les 24 h ; « once » pour une sauvegarde immédiate.
set -eu
run() {
  d=/backups/$(date -u +%Y%m%d-%H%M%S); mkdir -p "$d.tmp"
  pg_dump -Fc -f "$d.tmp/base.dump" && pg_restore -l "$d.tmp/base.dump" >/dev/null
  tar -czf "$d.tmp/medias.tgz" -C /uploads .
  mv "$d.tmp" "$d"; echo "Sauvegarde terminée : $d"
  find /backups -mindepth 1 -maxdepth 1 -type d -mtime +"${KEEP_DAYS:-14}" -exec rm -rf {} +
}
[ "${1:-}" = once ] && { run; exit; }
while :; do run || echo "ÉCHEC de la sauvegarde" >&2; sleep 86400; done
