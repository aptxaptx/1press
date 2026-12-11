#!/usr/bin/env bash
# Local Postgres 18 + pgvector for development (DECISIONS D-27). Usage: scripts/pg.sh start|stop|status|psql
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA="$ROOT/.cache/pg/data"
PORT="${PGPORT_LOCAL:-54322}"
EXT="$ROOT/.bin/pgext$(pg_config --sharedir)"
LIB="$ROOT/.bin/pgext$(pg_config --pkglibdir)"
case "${1:-start}" in
  start)
    if [ ! -f "$DATA/PG_VERSION" ]; then
      mkdir -p "$DATA"
      initdb -D "$DATA" -U postgres --auth=trust -E UTF8 --locale=C > "$ROOT/.cache/pg/initdb.log"
      cat >> "$DATA/postgresql.conf" <<CONF
port = $PORT
listen_addresses = '127.0.0.1'
unix_socket_directories = '$ROOT/.cache/pg'
extension_control_path = '\$system:$EXT'
dynamic_library_path = '\$libdir:$LIB'
max_connections = 200
shared_buffers = 256MB
fsync = off
synchronous_commit = off
CONF
    fi
    if pg_ctl -D "$DATA" status > /dev/null 2>&1; then echo "postgres already running on $PORT"; exit 0; fi
    pg_ctl -D "$DATA" -l "$ROOT/.cache/pg/server.log" -w start > /dev/null
    psql -h 127.0.0.1 -p "$PORT" -U postgres -tc "select 1 from pg_database where datname='onepress'" | grep -q 1 || psql -h 127.0.0.1 -p "$PORT" -U postgres -c "create database onepress" > /dev/null
    echo "postgres running on $PORT"
    ;;
  stop) pg_ctl -D "$DATA" stop -m fast ;;
  status) pg_ctl -D "$DATA" status ;;
  psql) shift; exec psql -h 127.0.0.1 -p "$PORT" -U postgres onepress "$@" ;;
esac
