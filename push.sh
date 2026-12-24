#!/bin/bash
set -euo pipefail
echo "❌ ห้ามใช้ push.sh แบบ --force แล้ว เพราะอาจเขียนทับประวัติ GitHub Pages และไฟล์ที่ย้ายออก"
echo "ให้ push ผ่าน release clone ที่ sync แล้ว และตรวจ git status / git diff ก่อนเสมอ"
exit 1
