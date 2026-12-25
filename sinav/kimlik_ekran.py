"""Hisse kimliği ekranlarının denetimi: python3 sinav/kimlik_ekran.py [KOD …]

Her kimliği 390 ve 320 piksel genişlikte açar (KOD verilirse yalnız onları). Bakılanlar: beş kart da var mı, sayfada hata çıkıyor mu,
yana taşan ya da kesilen yazı var mı, «undefined» gibi boş değer görünüyor mu, bilgi kutuları açılıyor mu. Sonda TAMAM ya da DÜZELT yazar.
Verilen her kodun 390 piksellik görüntüsü geçici klasöre kaydedilir. Yalnız denetimdir, hiçbir dosyayı değiştirmez; playwright ister.
"""
import functools
import http.server
import json
import os
import re
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KARTLAR = ("kimHuy", "kimPay", "kimYan", "kimNe", "kimGun")
BOS = re.compile(r"NaN|undefined|\bnull\b|Infinity|\[object|%-|--|,,|\.\.(?!\.)| ,| \.")
TASMA = """() => { const o = [];
  document.querySelectorAll('#app .card *').forEach((e) => {
    if (e.children.length || !e.textContent.trim()) return;
    const s = getComputedStyle(e), r = e.getBoundingClientRect(), c = e.closest('.card').getBoundingClientRect();
    if (!r.width || s.position === 'absolute' || s.textOverflow === 'ellipsis') return;
    if (r.right > c.right - 6 || r.left < c.left + 2 || e.scrollWidth > e.clientWidth + 2 && s.display !== 'inline') o.push(e.textContent.trim().slice(0, 50));
  }); return o.slice(0, 5); }"""


class Sessiz(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main(kodlar):
    sunucu = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Sessiz, directory=KOK))
    threading.Thread(target=sunucu.serve_forever, daemon=True).start()
    adres, kusur, gor = f"http://127.0.0.1:{sunucu.server_port}/index.html", [], tempfile.mkdtemp(prefix="kimlik_")
    hepsi = sorted(json.load(open(os.path.join(KOK, "kimlik.json"), encoding="utf-8"))["v"])
    kusur += [f"{k}: kimlik.json'da yok" for k in kodlar if k not in hepsi]
    bak = [k for k in kodlar if k in hepsi] or hepsi
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w in (390, 320):
            c = b.new_context(viewport={"width": w, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers="block")
            q = c.new_page()
            q.on("pageerror", lambda e, w=w: kusur.append(f"{w} px hata: {str(e)[:200]}"))
            q.add_init_script("['bm.kutuTanit','bm.yerTanit','bm.yeni12'].forEach((k) => localStorage.setItem(k, 'true'))")
            q.goto(adres + "#arastir")
            q.wait_for_function("typeof KIM !== 'undefined' && !!KIM && !!document.querySelector('.ars-r')", timeout=20000)
            for k in bak:
                q.evaluate("(k) => { location.hash = `#arastir/${k}/kimlik`; }", k)
                q.wait_for_timeout(250)
                eksik = [x for x in KARTLAR if not q.query_selector(f"#{x}")]
                if eksik:
                    kusur.append(f"{k} {w} px: eksik kart {eksik}")
                    continue
                q.evaluate("document.querySelectorAll('#app details').forEach((d) => { d.open = true; })")
                yazi = q.inner_text("#app")
                m = BOS.search(yazi)
                if m:
                    kusur.append(f"{k} {w} px: «{yazi[max(0, m.start() - 40):m.end() + 30]}»".replace("\n", " / "))
                if q.evaluate("document.documentElement.scrollWidth > innerWidth"):
                    kusur.append(f"{k} {w} px: sayfa yana taşıyor")
                kusur += [f"{k} {w} px: taşan yazı «{x}»" for x in q.evaluate(TASMA)]
                for i in range(q.evaluate("document.querySelectorAll('#app .ib').length")):
                    q.evaluate("(i) => document.querySelectorAll('#app .ib')[i].click()", i)
                    kutu = q.evaluate("(document.querySelector('#bk') || {}).innerText || ''")
                    if len(kutu) < 60 or BOS.search(kutu):
                        kusur.append(f"{k} {w} px: {i + 1}. bilgi kutusu boş ya da bozuk")
                    q.evaluate("kutuKapat(false)")
                if w == 390 and k in kodlar:
                    q.screenshot(path=os.path.join(gor, f"{k}.png"), full_page=True)
            c.close()
        b.close()
    print("\n".join(kusur) or f"{len(bak)} kimlik, 390 ve 320 px" + (f", görüntüler {gor}" if kodlar else ""))
    print("DÜZELT" if kusur else "TAMAM")
    return not kusur


if __name__ == "__main__":
    sys.exit(0 if main([k.upper() for k in sys.argv[1:]]) else 1)
