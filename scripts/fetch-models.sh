#!/bin/sh
# Downloads the free character models used by the game from the three.js examples repo.
mkdir -p public/models
B=https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf
for f in Soldier.glb Xbot.glb Michelle.glb RobotExpressive/RobotExpressive.glb; do curl -sfL -o public/models/$(basename $f) $B/$f; done
