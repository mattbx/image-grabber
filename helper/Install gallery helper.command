#!/usr/bin/env bash
# Double-click in Finder to set up gallery downloads for Image Grabber.
# (The first time, macOS may ask you to right-click the file and choose Open.)
cd "$(dirname "$0")" && bash ./install.sh
status=$?
echo
read -r -p "Press Return to close this window. " _
exit $status
