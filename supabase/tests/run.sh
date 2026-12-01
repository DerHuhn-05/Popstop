#!/usr/bin/env bash
# Spielt die Popstop-Migration gegen eine lokale Test-Datenbank ab (nachgebautes Supabase mit "Tresenschicht").
# Aufruf: PGHOST=/tmp PGPORT=5544 PGUSER=postgres bash supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
export PGDATABASE=popstop_test
psql -d postgres -q -c "drop database if exists $PGDATABASE" -c "create database $PGDATABASE"
psql -q -At -f tests/isolation.sql 2>&1 | tee /tmp/popstop-isolation.out | sed -E 's/\|true$/|ok/; s/\|false$/|FEHLER/' | grep -E '\||^---|ERROR' || true
echo
echo "bestanden: $(grep -c '|true$' /tmp/popstop-isolation.out)  durchgefallen: $(grep -c '|false$' /tmp/popstop-isolation.out)  SQL-Fehler: $(grep -c ERROR /tmp/popstop-isolation.out)"
# Zweiter Lauf: muss in der Transaktion am ersten Befehl abbrechen, ohne etwas zu verändern.
if err=$(psql -q -1 -v ON_ERROR_STOP=1 -f migrations/0001_popstop_schema.sql 2>&1 >/dev/null); then
  echo "FEHLER: zweiter Lauf hätte abbrechen müssen"; exit 1
elif echo "$err" | grep -q 'schema "popstop" already exists'; then
  echo "zweiter Lauf bricht ab (schema popstop already exists): ok"
else
  echo "FEHLER: zweiter Lauf brach aus anderem Grund ab: $err"; exit 1
fi
