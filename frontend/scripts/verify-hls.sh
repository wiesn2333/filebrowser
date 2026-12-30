#!/usr/bin/env bash
set -euo pipefail

# Reproducible HLS transcoding verification.
# Requires: ffmpeg, curl, python3, a running FileBrowser backend with an admin account.

BASE="${FB_URL:-http://127.0.0.1:8080}"
USER_NAME="${FB_USER:-admin}"
PASSWORD="${FB_PASS:-testpass123}"
SOURCE="${FB_SOURCE:-Test}"

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "BLOCKED: ffmpeg is not installed or not on PATH."
  echo "Install ffmpeg, restart the FileBrowser backend so it detects ffmpeg, then rerun this script."
  exit 2
fi

TMP="$(mktemp -d)"
COOKIE="$TMP/cookie"
SESSION_ID=""
cleanup() {
  if [[ -n "$SESSION_ID" ]]; then
    curl -s -b "$COOKIE" -X DELETE "$BASE/api/media/transcode/sessions/$SESSION_ID" >/dev/null 2>&1 || true
  fi
  curl -s -b "$COOKIE" -X DELETE "$BASE/api/resources/bulk" -H 'Content-Type: application/json' \
    --data "[{\"source\":\"$SOURCE\",\"path\":\"/hls-verify.mp4\"}]" >/dev/null 2>&1 || true
  curl -s -b "$COOKIE" -X PATCH "$BASE/api/settings/media" -H 'Content-Type: application/json' \
    --data '{"transcode":{"enabled":false}}' >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

ffmpeg -hide_banner -loglevel error -f lavfi -i testsrc=size=320x240:rate=24:duration=3 \
  -f lavfi -i sine=frequency=440:duration=3 -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest "$TMP/sample.mp4"

curl -s -c "$COOKIE" -X POST "$BASE/api/auth/login?username=$USER_NAME" -H "X-Password: $PASSWORD" -o /dev/null
curl -s -b "$COOKIE" -X POST "$BASE/api/resources?source=$SOURCE&path=/hls-verify.mp4" \
  -H 'Content-Type: application/octet-stream' --data-binary @"$TMP/sample.mp4" -o /dev/null
curl -s -b "$COOKIE" -X PATCH "$BASE/api/settings/media" -H 'Content-Type: application/json' \
  --data '{"transcode":{"enabled":true,"profiles":{"quality":{"enabled":true}},"maxConcurrent":2,"maxConcurrentPerUser":1}}' -o /dev/null

sleep 1
VIEW_TOKEN="$(curl -s -b "$COOKIE" "$BASE/api/resources?source=$SOURCE&path=/hls-verify.mp4" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("viewToken",""))')"

START_BODY="$(python3 -c 'import json,sys; print(json.dumps({"source":sys.argv[1],"path":"/hls-verify.mp4","profile":"quality","viewToken":sys.argv[2]}))' "$SOURCE" "$VIEW_TOKEN")"
SESSION_JSON="$(curl -s -b "$COOKIE" -X POST "$BASE/api/media/transcode/sessions" -H 'Content-Type: application/json' --data "$START_BODY")"
SESSION_ID="$(printf '%s' "$SESSION_JSON" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(d.get("id",""))')"
if [[ -z "$SESSION_ID" ]]; then
  echo "FAIL: could not start transcode session: $SESSION_JSON"
  exit 1
fi

PLAYLIST=""
for _ in $(seq 1 60); do
  CODE="$(curl -sL -b "$COOKIE" -o "$TMP/index.m3u8" -w '%{http_code}' "$BASE/api/media/transcode/sessions/$SESSION_ID/index.m3u8")"
  if [[ "$CODE" == "200" ]] && grep -q '#EXTM3U' "$TMP/index.m3u8"; then
    PLAYLIST=1
    break
  fi
  sleep 0.5
done
if [[ -z "$PLAYLIST" ]]; then
  echo "FAIL: playlist was not produced within 30s"
  exit 1
fi

SEGMENT="$(grep -v '^#' "$TMP/index.m3u8" | head -1 | tr -d '\r')"
if [[ -z "$SEGMENT" ]]; then
  echo "FAIL: playlist contains no segment"
  exit 1
fi
if [[ "$SEGMENT" == /* ]]; then
  SEG_URL="$BASE$SEGMENT"
else
  SEG_URL="$BASE/api/media/transcode/sessions/$SESSION_ID/$SEGMENT"
fi
SEG_CODE="$(curl -sL -b "$COOKIE" -o "$TMP/segment.m4s" -w '%{http_code}' "$SEG_URL")"
SEG_SIZE="$(wc -c < "$TMP/segment.m4s")"
if [[ "$SEG_CODE" != "200" || "$SEG_SIZE" -le 0 ]]; then
  echo "FAIL: segment request returned HTTP $SEG_CODE with $SEG_SIZE bytes"
  exit 1
fi

curl -s -b "$COOKIE" -X DELETE "$BASE/api/media/transcode/sessions/$SESSION_ID" -o /dev/null
echo "PASS: HLS session $SESSION_ID produced playlist and segment ($SEG_SIZE bytes)."
