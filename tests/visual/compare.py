"""Compara duas pastas geradas por snapshot.py e lista o que mudou, por tela e por propriedade.
Uso: python tests/visual/compare.py ANTES DEPOIS [--ignore-box]"""
import json, sys
from collections import Counter, defaultdict
from pathlib import Path

a = json.loads((Path(sys.argv[1]) / "styles.json").read_text())
b = json.loads((Path(sys.argv[2]) / "styles.json").read_text())
ignore_box = "--ignore-box" in sys.argv
total = 0
for screen in sorted(set(a) | set(b)):
    sa, sb = a.get(screen, {}), b.get(screen, {})
    diffs = defaultdict(list)
    for k in set(sa) | set(sb):
        if k not in sa or k not in sb:
            diffs["(elemento)"].append((k, "ausente" if k not in sb else "novo", ""))
            continue
        for prop, va in sa[k].items():
            if ignore_box and prop == "_box": continue
            if va != sb[k].get(prop):
                diffs[prop].append((k, va, sb[k].get(prop)))
    n = sum(len(v) for v in diffs.values()); total += n
    print(f"{screen}: {n} diferenças" + ("" if not n else "  " + ", ".join(f"{p}×{len(v)}" for p, v in sorted(diffs.items(), key=lambda x: -len(x[1]))[:8])))
    if "-v" in sys.argv:
        for prop, items in diffs.items():
            for k, va, vb in items[:3]: print(f"    {prop} @ {k}\n       antes : {str(va)[:110]}\n       depois: {str(vb)[:110]}")
print("TOTAL", total)
