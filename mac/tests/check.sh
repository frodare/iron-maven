#!/bin/bash
set -eu
cd "$(dirname "$0")"
base=$PWD
dir=$(mktemp -d)
trap 'if [ -n "${pid:-}" ]; then kill "$pid" 2>/dev/null || true; fi; python3 -c "import shutil,sys;shutil.rmtree(sys.argv[1])" "$dir"' EXIT
swiftc -target arm64-apple-macos15 -module-cache-path "${TMPDIR:-/tmp}/p2-swift-cache" -D P2_SIMULATION ../{Protocol,Live}.swift Simulation.swift -o "$dir/sim"
cd "$dir"
umask 077
cat > extensions <<'CONF'
[server]
basicConstraints=CA:FALSE
subjectAltName=DNS:localhost,IP:127.0.0.1
extendedKeyUsage=serverAuth
[probe]
basicConstraints=CA:FALSE
extendedKeyUsage=clientAuth
CONF
openssl req -x509 -newkey rsa:2048 -nodes -keyout root.key -out root.crt -days 1 -subj '/CN=P2 temporary fixture' 2>log
openssl x509 -in root.crt -outform DER -out root.der
for role in server probe; do
  openssl req -newkey rsa:2048 -nodes -keyout "$role.key" -out "$role.csr" -subj "/CN=$role" 2>>log
  openssl x509 -req -in "$role.csr" -CA root.crt -CAkey root.key -CAcreateserial -days 1 -sha256 -out "$role.crt" -extfile extensions -extensions "$role" 2>>log
done
openssl pkcs12 -export -in probe.crt -inkey probe.key -out probe.p12 -passout pass:fixture
python3 "$base/broker.py" &
pid=$!
for i in {1..50};do if [ -s port ];then break;fi;sleep .1;done
test -s port || exit 1
./sim
wait "$pid"
pid=
