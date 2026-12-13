@echo off
setlocal
cd /d "%~dp0"
set PORT=8000
echo.
echo 鏂╄瘝 路 鏈湴绂荤嚎浣跨敤
echo 姝ｅ湪鍚姩鏈湴闈欐€佹湇鍔★細http://127.0.0.1:%PORT%/
echo 娴忚鍣ㄦ墦寮€鍚庯紝鍥剧墖/PDF 璇嗚瘝銆佸涔犮€佸涔犻兘鍙互鍦ㄦ柇缃戠姸鎬佷笅浣跨敤銆?echo 鍏抽棴姝ょ獥鍙ｅ嵆鍙仠姝㈡湇鍔°€?echo.
start "" "http://127.0.0.1:%PORT%/"
where py >nul 2>nul
if %errorlevel%==0 (
  py -m http.server %PORT% --bind 127.0.0.1
) else (
  where python >nul 2>nul
  if %errorlevel%==0 (
    python -m http.server %PORT% --bind 127.0.0.1
  ) else (
    echo 鏈壘鍒?Python銆傝瀹夎 Python 3 鍚庨噸璇曪紝鎴栫敤浠绘剰鏈湴闈欐€佹湇鍔″櫒鎵撳紑鏈洰褰曘€?    pause
  )
)
