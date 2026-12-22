# Sourced over verified SSH under bash -euo pipefail. No shell tracing.
state=$PWD/deployment-state
dc() { docker compose -f docker-compose.prod.yml "$@"; }
running() { test "$(docker inspect -f '{{.State.Running}}' "$1")" = true; }
image() { docker inspect -f '{{.Image}}' "$1"; }
active() {
  if test -f "$state/current"; then
    read -r api worker port < "$state/current"
    [[ $api =~ ^erp-[a-z0-9-]+-api$ && $worker = "${api%-api}-worker" && $port =~ ^(3101|3102)$ ]]
  else
    api=$(dc ps -q api)
    worker=$(dc ps -q worker)
    port=3000
  fi
  running "$api"
  running "$worker"
  test "$(image "$api")" = "$(image "$worker")"
  test "$(cat "$include")" = "server 127.0.0.1:$port;"
  docker port "$api" 3000/tcp | grep -Fxq "127.0.0.1:$port"
}
health() {
  local url=$1 expected=$2
  for ((i=0;i<tries;i++)); do
    if curl --max-time 8 -fsS "$url/api/v1/health/ready" | grep -q '"status":"ready"' &&
       curl --max-time 8 -fsS "$url/api/v1/health/live" | grep -q '"status":"ok"' && running "$expected"; then return 0; fi
    sleep "$delay"
  done
  return 1
}
vault_ready() {
  active
  docker exec "$worker" node -e 'fetch(process.env.OPENBAO_ADDR+"/v1/sys/health",{signal:AbortSignal.timeout(5000)}).then(async r=>{const x=await r.json(); if(!r.ok||!x.initialized||x.sealed)process.exit(1)}).catch(()=>process.exit(1))'
}
smoke() {
  test -n "$smokes" || return 1
  for category in $checks; do
    local file="$smokes/$category"
    test -f "$file" && test ! -L "$file" || return 1
    local path
    read -r path < "$file" || return 1
    [[ $path = /* && $path != *'..'* ]] || return 1
    local expected=200
    case "$category" in auth|navigation|website|students|staff|timetable)
      if ! grep -qi '^authorization:' "$file"; then expected=401; fi ;;
    esac
    tail -n +2 "$file" | curl --max-time 12 -sS -H @- -o /dev/null -w '%{http_code}' "$origin$path" | grep -qx "$expected" || return 1
  done
}
preflight() {
  test "$(uname -s)" = Linux
  for tool in nginx docker openssl sha256sum curl gzip tar; do command -v "$tool" >/dev/null; done
  test -f .env
  test -f docker-compose.prod.yml
  test -f "$include"
  test ! -L "$include"
  for path in "$state" "$backup"; do
    test "$(realpath "$path")" = "$path" && test -d "$path" && test -w "$path" || return 1
    test "$(df -Pm "$path" | awk 'END {print $4}')" -ge "$space"
  done
  test -s "$key"
  test ! -L "$key"
  [[ $(stat -c %a "$key") =~ ^[46]00$ ]]
  test "$(docker inspect -f '{{.Id}}' "$db")" = "$(dc ps -q platform-db)"
  active
  docker exec "$api" node -e 'if(process.versions.node.split(".")[0]!=="24" || process.env.NODE_ENV!=="production" || process.env.SECRET_STORE_DRIVER!=="openbao" || process.env.ASSET_STORAGE_DRIVER!=="s3")process.exit(1)'
  docker exec "$api" pnpm -v | grep -q '^12\.'
  health "$origin" "$api"
  printf '%s %s %s %s\n' "$api" "$worker" "$port" "$(image "$api")"
  docker inspect -f '{{range .Mounts}}{{println .Destination}}{{end}}' "$api" "$worker"
  local site=/etc/nginx/sites-enabled/smart-school
  local dir=${include%/*}
  if test "$port" = 3000; then
    cmp "$dir/original.site" "$site"
    nginx -t -c "$dir/validate.conf"
  else
    cmp "$dir/candidate.site" "$site"
  fi
  sha256sum docker-compose.prod.yml "$include" .env "$site" "$dir/candidate.site" "$smokes"/* | sha256sum
}
crypt() { openssl enc -aes-256-cbc -pbkdf2 -iter 300000 -salt -pass "file:$key" "$@"; }
archive() {
  local out=$1
  test ! -e "$out"
  crypt > "$out.tmp"
  mv "$out.tmp" "$out"
  sha256sum "$out" > "$out.sha256"
  sha256sum -c "$out.sha256" >/dev/null
}
backups() {
  active
  mkdir -m 700 "$backup/$rid"
  local dir="$backup/$rid"
  image "$api" > "$dir/image"
  docker image save "$(image "$api")" | gzip | archive "$dir/backend.enc"
  crypt -d < "$dir/backend.enc" | gzip -dc | tar -tf - >/dev/null
  for database in "$@"; do
    docker exec "$db" pg_dump -U "$dbuser" -Fc -d "$database" | archive "$dir/$database.dump.enc"
    crypt -d < "$dir/$database.dump.enc" | docker exec -i "$db" pg_restore --list >/dev/null
  done
  touch "$dir/verified"
}
route() {
  printf 'server 127.0.0.1:%s;\n' "$1" > "$include.$rid"
  mv -T "$include.$rid" "$include"
  local site=/etc/nginx/sites-enabled/smart-school dir=${include%/*}
  if test "$1" = 3000; then
    ln -s /etc/nginx/sites-available/smart-school "$site.rollback-$rid" || return 1
    mv -T "$site.rollback-$rid" "$site" || return 1
  elif cmp -s "$dir/original.site" "$site"; then
    ln -s "$dir/candidate.site" "$site.next-$rid" || return 1
    mv -T "$site.next-$rid" "$site" || return 1
  fi
  nginx -t || return 1
  nginx -s reload
}
launch() {
  active
  local previous=$api oldworker=$worker oldport=$port newport=3101
  if test "$port" = 3101; then newport=3102; fi
  local tag="erp-$rid" pending="erp-$rid-api" job="erp-$rid-worker"
  local saved
  saved=$(image "$previous")
  test -f "$backup/$rid/verified"
  test "$saved" = "$(cat "$backup/$rid/image")"
  if test "$1" != "$tag"; then docker tag "$1" "$tag"; fi
  local override="$state/$rid.yaml"
  printf 'services:\n  api:\n    image: %s\n  worker:\n    image: %s\n' "$tag" "$tag" > "$override"
  runone() { dc -f "$override" run --pull never -d --no-deps --label "erp.release=$rid" "$@" >/dev/null; }
  local stopped=0 switched=0 created=0 started=0
  recover() {
    trap - ERR HUP INT TERM
    set +e
    if ((switched)); then route "$oldport" || exit 72; fi
    if ((started)); then docker stop "$job" >/dev/null || exit 72; fi
    if ((stopped)); then docker start "$oldworker" >/dev/null || exit 72; fi
    if ((created)); then docker stop "$pending" >/dev/null; fi
    running "$oldworker" && health "$origin" "$previous" || exit 72
    echo rolled-back > "$state/$rid.result"
    exit 71
  }
  set -E
  trap recover ERR HUP INT TERM
  runone --name "$pending" -p "127.0.0.1:$newport:3000" api
  created=1
  health "http://127.0.0.1:$newport" "$pending"
  test "$(image "$pending")" = "$(docker image inspect -f '{{.Id}}' "$tag")"
  docker update --restart unless-stopped "$pending" >/dev/null
  stopped=1
  docker stop -t 60 "$oldworker" >/dev/null
  runone --name "$job" worker
  started=1
  sleep 5
  running "$job"
  docker update --restart unless-stopped "$job" >/dev/null
  switched=1
  route "$newport"
  health "$origin" "$pending"
  test "$(curl -fsS --max-time 8 "$origin/api/v1/health/ready" -o /dev/null -w '%{http_code}')" = 200
  smoke
  running "$job"
  for n in "$pending" "$job"; do
    test "$(docker inspect -f '{{.RestartCount}}' "$n")" = 0
    docker logs --tail 100 "$n" 2>&1 | awk '/FATAL|UnhandledPromiseRejection/{bad=1} END{exit bad}'
  done
  printf '%s %s %s\n' "$pending" "$job" "$newport" > "$state/$rid.next"
  echo "$rid" > "$state/previous"
  mv -T "$state/$rid.next" "$state/current"
  trap - ERR HUP INT TERM
  echo healthy > "$state/$rid.result"
  docker stop -t 60 "$previous" >/dev/null
}
restore_image() {
  local prior="$backup/$(cat "$state/previous")"
  [[ $(cat "$state/previous") =~ ^[0-9]+-[a-f0-9]+$ ]]
  test -f "$prior/verified"
  sha256sum -c "$prior/backend.enc.sha256" >/dev/null
  crypt -d < "$prior/backend.enc" | gzip -dc | docker load >/dev/null
  launch "$(cat "$prior/image")"
}
cleanup() {
  active
  health "$origin" "$api"
  for old in $(docker ps -a --filter label=erp.release --filter status=exited --format '{{.Names}}'); do
    [[ $old =~ ^erp-([0-9]+-[a-f0-9]+)-(api|worker)$ ]] || continue
    local release=${BASH_REMATCH[1]}
    test "$old" != "$api" && test "$old" != "$worker" || continue
    test "$(docker inspect -f '{{index .Config.Labels "erp.release"}}' "$old")" = "$release" || continue
    local oldimage=$(image "$old")
    test "$oldimage" != "$(image "$api")" || continue
    local verified=no
    for f in "$backup"/*/image; do
      test -f "$f" && test "$(cat "$f")" = "$oldimage" && test -f "${f%/*}/verified" || continue
      if sha256sum -c "${f%/*}/backend.enc.sha256" >/dev/null; then verified=yes; fi
    done
    test "$verified" = yes || continue
    docker diff "$old" > "$state/$old.changes"
    grep -Ev '^[ACD] /(tmp|root/\.cache|home/node/\.cache)(/|$)' "$state/$old.changes" > "$state/$old.diff" && continue
    docker rm "$old"
    if test -z "$(docker ps -aq --filter ancestor="$oldimage")" && test "$(docker image inspect -f '{{.Id}}' "erp-$release")" = "$oldimage"; then docker image rm "erp-$release"; fi
  done
}
