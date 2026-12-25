# Daily Inspection Route (일일 점검 경로) — 한 파일 index.html 빌드
# 사용법: python3 source/build.py [출력경로]   (저장소 최상위에서 실행)
# Designed & Developed by Rat Rae Choi
import base64, json, os, sys
_ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]   # --force 같은 옵션은 출력 경로가 아님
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
out = _ARGS[0] if len(_ARGS) > 0 else ROOT + 'index.html'
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
# 안전장치: index.html 에만 고친 내용이 있으면(빌드 없이 직접 고친 것) 덮어써서 지우지 않도록 멈춤 — source 로 옮긴 뒤 다시, 또는 --force
if os.path.abspath(out) == os.path.abspath(ROOT + 'index.html') and os.path.exists(out) and '--force' not in sys.argv:
    _cur = set(l.strip() for l in open(out, encoding='utf-8').read().split('\n') if len(l.strip()) > 20)
    _new = set(l.strip() for l in html.split('\n'))
    _lost = [l for l in _cur if l not in _new and 'version' not in l]
    if _lost:
        print('⛔ index.html 에만 있는 줄', len(_lost), '개 — 빌드하면 사라집니다:'); [print('   ', l[:120]) for l in _lost[:12]]; sys.exit(1)
open(out, 'w', encoding='utf-8').write(html); print(out, len(html) // 1024, 'KB')
