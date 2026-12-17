#!/usr/bin/env bash
# เรียก "ช่องสำหรับ AI" ของระบบแดชบอร์ดคอนเทนต์ & ยิงแอด
# ต้องตั้ง env: CAD_API_URL (URL /exec ของ Apps Script) และ CAD_AI_KEY (AI_KEY จาก Script Properties)
#
#   tools/cad.sh pages
#   tools/cad.sh types
#   tools/cad.sh logContent '{"date":"2026-12-16","page_id":"104344895392053","type":"วิดีโอทรงผม","title":"...","url":"https://...","post_id":"104344895392053_123","product":"ทำสีผม"}'
#   tools/cad.sh findContent 'C2612-003'
#   tools/cad.sh pickedForAds
#   tools/cad.sh audiences 567847312675755
#   tools/cad.sh setAd C2612-003 '{"ad_ids":"120211...","status":"กำลังยิง"}'
set -euo pipefail
: "${CAD_API_URL:?ตั้งค่า CAD_API_URL ก่อน}"
: "${CAD_AI_KEY:?ตั้งค่า CAD_AI_KEY ก่อน}"
action="${1:?ระบุคำสั่ง}"; shift || true
args="[]"
if [ $# -gt 0 ]; then
  args=$(python3 -c 'import json,sys
out=[]
for a in sys.argv[1:]:
    try: out.append(json.loads(a))
    except ValueError: out.append(a)
print(json.dumps(out, ensure_ascii=False))' "$@")
fi
body=$(python3 -c 'import json,sys; print(json.dumps({"key":sys.argv[1],"action":sys.argv[2],"args":json.loads(sys.argv[3])}, ensure_ascii=False))' "$CAD_AI_KEY" "$action" "$args")
curl -sSL -H 'Content-Type: text/plain;charset=utf-8' --data-binary "$body" "$CAD_API_URL"
echo
