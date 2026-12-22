import fs from "node:fs";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {json} from "../lib.mjs";

// No live mounts, Docker socket, external network or credentials. Exercise the actual
// Bash ERR trap and on-disk symlink changes against controlled service doubles.
const input=`set -euo pipefail
cd /tmp
${fs.readFileSync('deployment/server.sh','utf8')}
rid=123-abc
backup=/tmp/backups
origin=https://invalid.example
include=/tmp/config/upstream.inc
site=/etc/nginx/sites-enabled/smart-school
mkdir -p /etc/nginx/sites-{available,enabled} /tmp/config "$state" "$backup/$rid"
echo original >/etc/nginx/sites-available/smart-school
ln -s /etc/nginx/sites-available/smart-school "$site"
cp "$site" /tmp/config/original.site
echo candidate >/tmp/config/candidate.site
touch "$backup/$rid/verified"
echo old >"$backup/$rid/image"
active(){ api=oldapi; worker=oldworker; port=3000; }
dc(){ echo "$*" >>/tmp/trace; }
docker(){ echo "$*" >>/tmp/trace; if [[ $1 = image ]];then echo new;fi; }
sleep(){ :; }
nginx(){ echo "nginx $* $(cat /etc/nginx/sites-enabled/smart-school)" >>/tmp/trace; }
image(){ if [[ $1 = oldapi ]];then echo old;else echo new;fi; }
running(){ :; }
health(){ echo "health $2" >>/tmp/trace; }
curl(){ echo 200; }
smoke(){ test "$(cat "$site")" = candidate; return 1; }
trap 'cat /tmp/trace; cat "$include" "$site" "$state/$rid.result"' EXIT
launch erp-123-abc`;
const result=spawnSync('docker',['run','--rm','--network','none','--user','0','-i','--entrypoint','bash',json('deployment/reports/staging.json').image],{input,encoding:'utf8'});
assert.equal(result.status,71,result.stderr);
assert.match(result.stdout,/nginx -s reload candidate[\s\S]+nginx -s reload original[\s\S]+start oldworker[\s\S]+health oldapi/);
assert.match(result.stdout,/server 127\.0\.0\.1:3000;\noriginal\nrolled-back/);
console.log("PASS post-switch failure returned traffic configuration and worker to their original state");
