#!/bin/sh
# Downloads the published Malayalam and Hindi Bibles (both CC BY-SA 4.0) that verses are quoted from.
# Usage: fetch-bibles.sh <folder for the Bibles> <temporary folder>
set -eu
mkdir -p "$1"
for pair in ml:mal2015 hi:hin2017; do
  lang="${pair%%:*}"; id="${pair##*:}"
  [ -s "$1/$lang.txt" ] && continue
  curl -fsSL --retry 4 --retry-all-errors --max-time 120 -o "$2/$id.zip" "https://ebible.org/Scriptures/${id}_vpl.zip"
  unzip -p "$2/$id.zip" "${id}_vpl.txt" > "$2/$id.txt"
  mv "$2/$id.txt" "$1/$lang.txt"
done
