#!/usr/bin/env bash
set -euo pipefail
: "${PG_CONTAINER:?Use disposable CI service only}"
cd "$(dirname "$0")"
psql_local() {
  docker exec -i "$PG_CONTAINER" psql -X -U postgres -d flagship_test -v ON_ERROR_STOP=1 "$@"
}
# No hosted DB URL, real customer information, or external network is used.
psql_local <<'SQL'
CREATE ROLE flagship_owner NOLOGIN;
CREATE ROLE flagship_intake NOLOGIN;
CREATE ROLE flagship_unprivileged NOLOGIN;
GRANT CREATE ON DATABASE flagship_test TO flagship_owner;
SQL
{ printf 'SET ROLE flagship_owner;\n'; cat schema.sql schema.test.sql; } | psql_local
psql_local <<'SQL'
SET ROLE flagship_owner;
GRANT USAGE ON SCHEMA flagship TO flagship_intake;
GRANT EXECUTE ON FUNCTION flagship.accept_lead(uuid,text,text,text,boolean,boolean) TO flagship_intake;
RESET ROLE;
DO $$
BEGIN
  IF has_table_privilege('flagship_intake','flagship.enquiries','SELECT')
     OR has_table_privilege('flagship_intake','flagship.enquiries','INSERT')
     OR has_table_privilege('flagship_intake','flagship.outbox','UPDATE')
     OR has_function_privilege('flagship_unprivileged','flagship.accept_lead(uuid,text,text,text,boolean,boolean)','EXECUTE')
  THEN RAISE EXCEPTION 'Excess privilege'; END IF;
END $$;
SQL
rid=2aa5b80f-9a45-452c-9c14-dc2f5f6c7331
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
for i in $(seq 1 12); do
  psql_local -Atq >"$tmp/$i" <<SQL &
SET ROLE flagship_intake;
SELECT flagship.accept_lead('$rid','appforge','fixture@example.invalid','Testing concurrent retries',true,false);
SQL
  pids[$i]=$!
done
for pid in "${pids[@]}"; do wait "$pid"; done
test "$(cat "$tmp"/* | sort -u | wc -l)" -eq 1
receipt="$(cat "$tmp/1")"
[[ "$receipt" =~ ^[0-9a-f-]{36}$ ]]
test "$(psql_local -Atq -c "SELECT count(*) FROM flagship.enquiries WHERE request_id='$rid'")" = 1
test "$(psql_local -Atq -c "SELECT count(*) FROM flagship.outbox WHERE receipt='$receipt' AND state='pending'")" = 1
docker restart "$PG_CONTAINER" >/dev/null
for i in $(seq 1 30); do
  if docker exec "$PG_CONTAINER" pg_isready -U postgres -d flagship_test >/dev/null; then break; fi
  sleep 1
done
test "$(psql_local -Atq -c "SELECT receipt FROM flagship.enquiries WHERE request_id='$rid'")" = "$receipt"
test "$(psql_local -Atq -c "SELECT count(*) FROM flagship.outbox WHERE receipt='$receipt' AND state='pending'")" = 1
# After restart, independently retry the original submission as the intake
# role. A changed message must be rejected without changing the stored row.
replayed="$(psql_local -Atq <<SQL
SET ROLE flagship_intake;
SELECT flagship.accept_lead('$rid','appforge','fixture@example.invalid','Testing concurrent retries',true,false);
SELECT flagship.accept_lead('$rid','appforge','fixture@example.invalid','Different fictional message',true,false) IS NULL;
SQL
)"
test "$replayed" = "$receipt"$'\nt'
test "$(psql_local -Atq -c "SELECT count(*) FROM flagship.enquiries e JOIN flagship.outbox o USING(receipt) WHERE request_id='$rid' AND e.receipt='$receipt' AND brief='Testing concurrent retries' AND state='pending' AND attempts=0")" = 1
echo 'PASS: replay after restart recovered the original receipt and rejected a conflicting brief'
echo 'PASS: disposable PostgreSQL least-privilege, concurrent replay and restart persistence'
