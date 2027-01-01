#!/bin/bash
# Double-click on MacBook: HTTPS (tilt + webcam) with self-signed cert.
cd "$(dirname "$0")" || exit 1
if [ ! -f cert.pem ] || [ ! -f key.pem ]; then
  echo "Making a local HTTPS certificate (one time)…"
  openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 365 -subj "/CN=block-world-tv" || {
    echo "openssl failed — falling back to HTTP (drag-look only)."; python3 server.py; exit $?; }
fi
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)
echo ""
echo "TV/MacBook : https://localhost:8766/tv"
echo "Phone      : https://${IP}:8766/controller"
echo "Phone Safari will warn once: Advanced -> Visit website (your own Mac, home Wi-Fi only)."
echo ""
(sleep 2; open "https://localhost:8766/tv") &
python3 server.py --https
