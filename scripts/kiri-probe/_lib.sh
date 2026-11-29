# Shared helpers for the kiri probes. Source, don't run.
KIRI="${KIRI:-$HOME/.kiri/bin/kiri}"
# macOS has no coreutils `timeout`; perl's alarm is always there.
to() { perl -e 'alarm shift; exec @ARGV' "$@"; }
# Redact anything that looks like a token, a LAN address or the user's home.
redact() {
  sed -E \
    -e "s#$HOME#~#g" \
    -e 's/(192\.168|10\.[0-9]+|172\.(1[6-9]|2[0-9]|3[01]))\.[0-9]+\.[0-9]+/<LAN-IP>/g' \
    -e 's/([Tt]oken|[Bb]earer|device)([=": ]+)[A-Za-z0-9._~+\/-]{12,}/\1\2<REDACTED>/g'
}
section() { printf '\n=== %s\n' "$*"; }
