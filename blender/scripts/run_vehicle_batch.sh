#!/bin/bash
# usage: run_vehicle_batch.sh <start> <end>  (one Blender process per car so a bad model cannot take the batch down)
for i in $(seq $1 $2); do SHADOWS=0 VIEWS=34,front,side,rear OFFSET=$i python3 process_vehicles.py /tmp/vplain 1 640 360 >/dev/null 2>&1 || echo "car $i failed rc=$?"; done
