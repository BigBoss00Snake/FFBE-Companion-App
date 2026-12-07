#!/bin/sh
# usage: tools/cdn-fetch.sh <jp|gl> <outdir> <member path>...   Fetches single files out of the archive.org content-server RARs (skips files already present).
rar=$1; out=$2; shift 2
case $rar in jp) R=ffbe_jp_contentserver_archive.rar;; gl) R=ffbe_gl_contentserver_archive.rar;; esac
for m in "$@"; do
  dest="$out/$m"; [ -s "$dest" ] && continue
  mkdir -p "$(dirname "$dest")"
  enc=$(node -e "console.log(encodeURIComponent(process.argv[1]))" "$m")
  curl -sfL --retry 3 --max-time 900 "https://archive.org/download/ffbe-eos-contentserver-archive/$R/$enc" -o "$dest.part" && mv "$dest.part" "$dest" || echo "FAILED $m"
done
