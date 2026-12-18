#!/bin/bash
# Muse-run render service (outside Codex sandbox). Codex: `touch tools/.measure-request` after `npm run build`,
# then poll until the file disappears (10-20 min); read tools/measure-16x9.json, tools/measure-square.json and LOOK at tools/shots/wide-*.png and square-*.png.
cd ~/workspace/projects/aurora-noel
while true; do
 if [ -f tools/.measure-request ]; then
  rm -rf /tmp/aur-dist; cp -r dist /tmp/aur-dist; rm -f tools/measure-*.json tools/shots/wide-*.png tools/shots/square-*.png
  SHOTS=1 TAG=wide W=800 H=450 OUT=tools/measure-16x9.json timeout 2400 node tools/measure.mjs /tmp/aur-dist > tools/measure-16x9.log 2>&1
  SHOTS=1 TAG=square W=640 H=560 OUT=tools/measure-square.json timeout 2400 node tools/measure.mjs /tmp/aur-dist > tools/measure-square.log 2>&1
  grep -h PAGEERR tools/measure-*.log | sort | uniq -c | head -5 > tools/measure-pageerrors.txt
  date > tools/measure-done.txt; rm -f tools/.measure-request
 fi; sleep 5
done
