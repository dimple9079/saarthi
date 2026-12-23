#!/bin/bash
# Real Orca screen-reader probe (Linux). Usage: TOPIC=<id> [PROBE=orca-assessment.mjs] dbus-run-session -- scripts/orca/run.sh
# Needs: xvfb openbox at-spi2-core orca xdotool speech-dispatcher; API running on 127.0.0.1:8000.
# Spoken text: grep "SPEECH OUTPUT" /tmp/orca-debug.out
export DISPLAY=:99
Xvfb :99 -screen 0 1280x900x24 >/dev/null 2>&1 &
sleep 1
openbox >/dev/null 2>&1 &
sleep 1
/usr/libexec/at-spi-bus-launcher --launch-immediately >/tmp/atspi.log 2>&1 &
sleep 6
gsettings set org.gnome.desktop.interface toolkit-accessibility true 2>/dev/null
rm -f /tmp/orca-debug.out
orca --replace --debug-file=/tmp/orca-debug.out >/tmp/orca.stdout 2>&1 &
sleep 6
cd "$(dirname "$0")/../../frontend" && node --input-type=module < "../scripts/orca/${PROBE:-orca-probe.mjs}"
sleep 6
kill $(jobs -p) 2>/dev/null
