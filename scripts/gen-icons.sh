#!/bin/sh
# Generate the PWA PNG icons from public/favicon.svg (needs rsvg-convert and ImageMagick).
set -e
cd "$(dirname "$0")/../public"
rsvg-convert -w 192 -h 192 favicon.svg -o pwa-192x192.png
rsvg-convert -w 512 -h 512 favicon.svg -o pwa-512x512.png
rsvg-convert -w 180 -h 180 favicon.svg -o apple-touch-icon.png
# maskable: shrink the artwork into the 80% safe zone and pad with the background colour
rsvg-convert -w 400 -h 400 favicon.svg -o /tmp/moto-log-maskable-inner.png
magick -size 512x512 xc:'#090d16' /tmp/moto-log-maskable-inner.png -gravity center -composite maskable-512x512.png
rm -f /tmp/moto-log-maskable-inner.png
