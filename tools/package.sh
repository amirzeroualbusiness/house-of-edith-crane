#!/bin/sh
# Makes dist/house-of-edith-crane-web.zip, ready to upload to itch.io as a browser game (index.html at the top level).
set -e
cd "$(dirname "$0")/.."
mkdir -p dist; Z=dist/house-of-edith-crane-web.zip; rm -f "$Z"
zip -qr -9 "$Z" index.html style.css js assets fonts vendor -x '*/OutputPass.js' '*/OutputShader.js' '*.DS_Store'
ls -l "$Z"
