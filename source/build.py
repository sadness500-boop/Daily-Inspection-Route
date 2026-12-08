# Daily Inspection Route (일일 점검 경로) — 한 파일 index.html 빌드
# 사용법: python3 source/build.py [출력경로]   (저장소 최상위에서 실행)
# Designed & Developed by Rat Rae Choi
import base64, json, os, sys
S = os.path.dirname(os.path.abspath(__file__)) + '/'
V = S + 'vendor/'
ROOT = os.path.abspath(S + '..') + '/'
def rd(p): return open(p, encoding='utf-8').read()
def scr(s): return s.replace('</script', '<\\/script')
def uri(p, mime): return f'data:{mime};base64,' + base64.b64encode(open(p, 'rb').read()).decode()
asset = {
  'icon': uri(V + 'icon.png', 'image/png'),               # 업로드 사진 1 — 메인화면 좌측 상단 아이콘 · 앱 아이콘
  'heroAnim': uri(V + 'hero-anim.gif', 'image/gif'),      # 업로드 사진 2 — 메인화면 프로그램 성격(디오라마 애니메이션)
}
html = rd(S + 'index.html')
for ph, val in [('/*SUPABASE*/', rd(V + 'supabase.js')), ('/*EXCELJS*/', '/* ExcelJS (MIT) */\n' + scr(rd(V + 'exceljs.min.js'))),
                ('/*SITES*/', scr(rd(S + 'sites.js'))), ('/*ASSETS*/', 'const ASSET=' + json.dumps(asset) + ';'), ('/*APP*/', scr(rd(S + 'app.js')))]:
    assert html.count(ph) == 1, ph
    html = html.replace(ph, val)
out = sys.argv[1] if len(sys.argv) > 1 else ROOT + 'index.html'
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
open(out, 'w', encoding='utf-8').write(html); print(out, len(html) // 1024, 'KB')
