"""Captura as telas do app e os estilos calculados de cada elemento.

Uso:  python tests/visual/snapshot.py PASTA [--only tela1,tela2]
Gera PASTA/<tela>-<largura>.png e PASTA/styles.json. Compare duas pastas com compare.py.
Serve para ter certeza de que mexer no CSS não mudou nada sem querer.
"""
import json, os, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PROPS = ["color", "background-color", "background-image", "border-top-color", "border-top-width", "border-top-style",
         "border-bottom-color", "border-bottom-width", "border-left-width", "border-left-color", "border-radius", "box-shadow",
         "font-size", "font-weight", "font-family", "font-style", "line-height", "letter-spacing", "text-align", "text-decoration-line",
         "padding", "margin", "display", "flex-direction", "gap", "align-items", "justify-content", "opacity", "position",
         "width", "height", "min-height", "grid-template-columns", "text-transform", "backdrop-filter", "transform", "outline-style", "cursor"]

SEED = """
(()=>{let s=12345;Math.random=()=>((s=(s*16807)%2147483647)-1)/2147483646;})();
"""
PREP = """()=>{
  S.name='Ana';S.dir='auto';
  for(let i=0;i<16;i++){const b=newBox();b.d=today;
    if(i<4){b.r=0;b.iv=0}else if(i<8){b.r=3;b.iv=4;b.l=3;b.e=1.9}else if(i<12){b.r=4;b.iv=9}else{b.r=6;b.iv=30;b.d=add(today,20)}
    S.box[i]=b}
  S.log[today]={n:10,ok:8};S.log[add(today,-8)]={n:10,ok:6};S.log[add(today,-1)]={n:12,ok:11};sv();
}"""

SCREENS = {
  "hoje": "go('hoje')", "jornada": "go('jor')", "revisao-he": "S.dir='he';go('rev')",
  "revisao-he-resposta": "S.dir='he';go('rev');sh=true;R()", "revisao-build": "S.dir='build';go('rev')",
  "revisao-audio": "S.dir='audio';go('rev')", "exercicios": "go('ex')", "estudar": "go('leit')", "dialogos": "go('conv')",
  "baralho": "go('deck')", "plano": "go('plano')", "perfil": "go('perfil')", "ajuda": "go('ajuda')", "conquistas": "go('conq')",
}

COLLECT = """(props)=>{
  const out={},cnt={};
  const skip=e=>e.closest('#bgx,#stars,script,style,#ibar');
  for(const e of document.body.querySelectorAll('*')){
    if(skip(e))continue;
    const base=e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(/\\s+/).sort().join('.'):'');
    // posição na hierarquia curta: pai.filho para distinguir
    const p=e.parentElement;const key=(p?p.tagName.toLowerCase()+(typeof p.className==='string'&&p.className?'.'+p.className.trim().split(/\\s+/)[0]:''):'')+'>'+base;
    cnt[key]=(cnt[key]||0)+1;const k=key+'#'+cnt[key];
    const cs=getComputedStyle(e),o={};
    for(const pr of props)o[pr]=cs.getPropertyValue(pr);
    const r=e.getBoundingClientRect();o._box=[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)].join(',');
    out[k]=o;
  }
  return out;}"""

def main():
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    only = None
    if "--only" in sys.argv: only = sys.argv[sys.argv.index("--only") + 1].split(",")
    srv = subprocess.Popen([sys.executable, "-m", "http.server", "8130", "-d", str(ROOT / "static")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    result = {}
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            for width, height in ((1280, 900), (390, 844)):
                ctx = b.new_context(viewport={"width": width, "height": height}, device_scale_factor=1, reduced_motion="reduce")
                pg = ctx.new_page()
                pg.add_init_script(SEED)
                pg.goto("http://127.0.0.1:8130/"); pg.wait_for_timeout(1200)
                pg.add_style_tag(content="*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}#bgx,#stars,#ibar{display:none!important}")
                pg.evaluate(PREP)
                for name, js in SCREENS.items():
                    if only and name not in only: continue
                    pg.evaluate("()=>{S.dir='auto'}"); pg.evaluate(js); pg.wait_for_timeout(250)
                    key = f"{name}-{width}"
                    result[key] = pg.evaluate(COLLECT, PROPS)
                    pg.screenshot(path=str(out / f"{key}.png"), full_page=True)
                ctx.close()
            b.close()
    finally:
        srv.terminate()
    (out / "styles.json").write_text(json.dumps(result, ensure_ascii=False))
    print("telas:", len(result), "elementos:", sum(len(v) for v in result.values()))

if __name__ == "__main__":
    main()
