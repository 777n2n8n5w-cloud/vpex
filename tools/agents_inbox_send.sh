#!/bin/bash
# Sends prospects from a Claude research run to VPEX Lead Gen, encrypted so only VPEX's workflow can read them.
#   tools/agents_inbox_send.sh prospects.json
# prospects.json: {"note": "what this run looked for", "prospects": [{"co", "name", "title", "email", "phone", "web",
# "seg", "src" (https link to where it was found, required), "notes"}]}. Business contact details only. 60 at most.
# The morning strategy review sends {"strategy": {"date", "notes": [{"dept": agent id, "t", "d"}], "forecast": [{"t", "d",
# "horizon", "conf": "Low"|"Medium"|"High"}]}}: notes land in each agent's panel, forecasts on Wall Street, labeled as opinion.
# The public repo only ever sees ciphertext: the key that opens it lives in VPEX's database, readable by its server only.
set -euo pipefail
cd "$(dirname "$0")/.."
F=${1:?usage: tools/agents_inbox_send.sh prospects.json}
python3 tools/agents_inbox.py --check "$F"
KEY=$(openssl rand -hex 32)
D=$(gzip -9c "$F" | openssl enc -aes-256-cbc -pbkdf2 -iter 100000 -salt -pass "pass:$KEY" | base64 -w0)
K=$(printf %s "$KEY" | openssl pkeyutl -encrypt -pubin -inkey tools/agents_inbox_pub.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 | base64 -w0)
[ ${#D} -lt 60000 ] || { echo "Too big for one message (${#D} characters): send fewer prospects"; exit 1; }
gh api -X POST repos/777n2n8n5w-cloud/vpex/actions/workflows/vpex-agents-inbox.yml/dispatches -f ref=main -f "inputs[k]=$K" -f "inputs[d]=$D" >/dev/null
echo "Sent. It shows up in Command → Agents → VPEX Lead Gen within a couple of minutes."
