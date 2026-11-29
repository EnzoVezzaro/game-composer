#!/usr/bin/env bash
# Read-only: can this network reach Kiri Share's edge and control plane?
# DNS, TLS handshake, HTTP version, timings and a check for ISP/router
# filtering (a plain-HTTP 302 to a block page in place of TLS).
set -u
. "$(dirname "$0")/_lib.sh"
hosts="${*:-runkiri.com edge.runkiri.com docs.runkiri.com runkiri.cloud no-such-tunnel-probe.runkiri.cloud}"
for h in $hosts; do
  section "$h"
  ip=$(dig +short "$h" | grep -E '^[0-9.]+$' | tail -1)
  echo "dns: ${ip:-<none>}"
  [ -n "$ip" ] || continue
  curl -s -o /dev/null --max-time 10 \
    -w 'https: code=%{http_code} http=%{http_version} verify=%{ssl_verify_result} connect=%{time_connect}s tls=%{time_appconnect}s total=%{time_total}s\n' \
    "https://$h/" || echo "https: failed (curl exit $?)"
  # A filtering router answers plaintext on :443 with a redirect to its block page.
  blk=$(printf 'GET / HTTP/1.0\r\nHost: %s\r\n\r\n' "$h" | nc -w 4 "$ip" 443 2>/dev/null | grep -i '^Location:' | head -1 | sed -E 's/[?&]token=[^&]*//')
  [ -n "$blk" ] && echo "FILTERED by the local network: $blk"
done
section "RTT to the edge (ICMP)"
ping -c 5 "$(dig +short edge.runkiri.com | tail -1)" 2>&1 | tail -1
