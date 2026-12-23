#!/usr/bin/env bash
# One-command Neko setup for a Linux VPS (Ubuntu with Docker installed).
#
#   NEKO_DOMAIN=neko.your-domain.example NEKO_ACME_EMAIL=you@example.com bash install.sh
#
# - DNS A record for NEKO_DOMAIN must already point at this server.
# - Generates the two Neko passwords on the server (never printed, never in chat)
#   and writes them to ./.env with mode 600.
# - Starts Neko (Chromium, persistent profile volume) behind Caddy (HTTPS).
# - WebRTC media uses UDP 52000-52100; open it in the server firewall.
set -euo pipefail
cd "$(dirname "$0")"

NEKO_DOMAIN="${NEKO_DOMAIN:?Run: NEKO_DOMAIN=neko.your-domain.example NEKO_ACME_EMAIL=you@example.com bash install.sh}"
NEKO_ACME_EMAIL="${NEKO_ACME_EMAIL:?Run: NEKO_DOMAIN=neko.your-domain.example NEKO_ACME_EMAIL=you@example.com bash install.sh}"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required. Install it first: https://docs.docker.com/engine/install/ubuntu/" >&2
  exit 1
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "The Docker Compose plugin is required (package docker-compose-plugin)." >&2
  exit 1
fi

if [ ! -f .env ]; then
  PUBLIC_IP="${NEKO_NAT1TO1:-}"
  if [ -z "$PUBLIC_IP" ]; then
    PUBLIC_IP="$(curl -fsS -m 8 https://api.ipify.org || true)"
  fi
  if [ -z "$PUBLIC_IP" ]; then
    echo "Could not detect the public IP. Re-run with NEKO_NAT1TO1=your.server.public.ip" >&2
    exit 1
  fi
  if ! command -v openssl >/dev/null 2>&1; then
    echo "openssl is required to generate passwords (apt-get install -y openssl)." >&2
    exit 1
  fi
  umask 077
  {
    echo "NEKO_DOMAIN=$NEKO_DOMAIN"
    echo "NEKO_ACME_EMAIL=$NEKO_ACME_EMAIL"
    echo "NEKO_WEBRTC_NAT1TO1=$PUBLIC_IP"
    echo "NEKO_WEBRTC_EPR=52000-52100"
    echo "NEKO_WEBRTC_PORT_RANGE=52000-52100"
    echo "NEKO_DESKTOP_SCREEN=1920x1080@30"
    echo "NEKO_HTTP_PORT=8080"
    echo "NEKO_CDP_PORT=9222"
    echo "NEKO_USER_PASSWORD=$(openssl rand -hex 16)"
    echo "NEKO_ADMIN_PASSWORD=$(openssl rand -hex 16)"
  } > .env
  chmod 600 .env
  echo "Wrote ./.env (mode 600) with generated Neko passwords. They are not printed here."
else
  echo "Using the existing ./.env (passwords unchanged)."
fi

# Open the ports needed (best effort when ufw is present).
if command -v ufw >/dev/null 2>&1; then
  ufw allow 80/tcp >/dev/null 2>&1 || true
  ufw allow 443/tcp >/dev/null 2>&1 || true
  ufw allow 443/udp >/dev/null 2>&1 || true
  ufw allow 52000:52100/udp >/dev/null 2>&1 || true
fi

docker compose up -d

echo
echo "Neko is starting at https://$NEKO_DOMAIN (Caddy gets the certificate on first request)."
echo "The Chromium profile lives in the named volume neko-chromium-profile."
echo "Read the app values ON THE SERVER (do not paste them in chat):"
echo "  grep -E 'NEKO_USER_PASSWORD|NEKO_ADMIN_PASSWORD' .env"
echo "Set in LÉLU's server env:"
echo "  VITE_NEKO_URL=https://$NEKO_DOMAIN"
echo "  NEKO_PASSWORD=<NEKO_USER_PASSWORD from .env>"
echo "  NEKO_ADMIN_PASSWORD=<NEKO_ADMIN_PASSWORD from .env>"
echo "  NEKO_CDP_URL=http://127.0.0.1:${NEKO_CDP_PORT:-9222}   # if LÉLU runs on this same server"
