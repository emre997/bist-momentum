"""Yeni sürüm yayınlanmadan önce çalıştırılır: bir şey eklerken eskiden var olan bir şey kaybolmuş mu?

    python3 karsilastir.py            # yayındaki sürüm (origin/main) ile çalışma kopyası
    python3 karsilastir.py f999993    # istenen eski sürümle

İki sürümün bütün ekranlarını, sekmelerini, açılır bölümlerini, bilgi kutularını ve pencerelerini aynı veri ve
aynı deneme portföyüyle açar. Eskide görünen ama yenide hiçbir yerde bulunmayan yazı ve rakamları listeler.
Kural: listede çıkan her satır ya geri konur ya da kaldırılmadan önce kullanıcıya sorulur.
Yalnız geliştirme aracıdır, uygulama bunu kullanmaz. Gerekli: pip install playwright
"""
import functools, http.server, io, json, os, re, shutil, subprocess, sys, tarfile, tempfile, threading
from datetime import date, timedelta
from playwright.sync_api import sync_playwright

KOK = os.path.dirname(os.path.abspath(__file__))
ESKI = sys.argv[1] if len(sys.argv) > 1 else 'origin/main'
EKRAN = ('bugun', 'portfoy', 'liste', 'altin', 'kiyas', 'ogren', 'rapor', 'kriz', 'fikir', 'gecmis', 'mercek', 'arastir')
PENCERE = ('ayarlar', 'saglik', 'karne', 'gecmis', 'sozluk', 'rehber')
D = json.load(open(os.path.join(KOK, 'data.json'), encoding='utf8'))


def portfoy(dolu):  # uydurma tutarlar; gerçek portföyle ilgisi yoktur
    son = date.fromisoformat(D['dataDate']); bas = son - timedelta(days=49); t0 = 330000 if dolu else 400000
    p = {'v': 4, 'holdings': [], 'cash': {'ppf': {'tl': 95000 if dolu else 412000, 'date': D['dataDate']}, 'gold': {'units': 0, 'tl': 0, 'gram': None}},
         'trades': [], 'flows': [{'date': bas.isoformat(), 'amount': t0}], 'snaps': {}, 'plans': {}, 'seen': {}, 'ayPlan': None, 'splitsDone': [],
         'mutabakat': {}, 'tips': {}, 'bosta': {}, 'uyum': {}, 'zararNotu': None}
    for i in range(50):
        g = bas + timedelta(days=i)
        if g.weekday() < 5: p['snaps'][g.isoformat()] = {'v': round(t0 * (1 + i * .0006 + (i % 7 - 3) * .001)), 'f': t0}
    if dolu:
        al = (son - timedelta(days=22)).isoformat(); S = D['stocks']
        k = [c for c, s in S.items() if 5 < s['p'] < 400 and not s.get('x')][:6] + [c for c, s in S.items() if 5 < s['p'] < 400 and s.get('x')][:1]
        p['holdings'] = [{'code': c, 'lot': int(38000 / S[c]['p']), 'cost': round(S[c]['p'] * m, 2), 'date': al} for c, m in zip(k, (.72, .9, .96, 1.04, .99, 1.11, 1.08))]
        p['trades'] = [{'date': (son - timedelta(days=14)).isoformat(), 'code': k[-1], 'side': 'SAT', 'lot': 50, 'price': 101.2, 'amount': 5060, 'fee': 10, 'pl': -420, 'cost': 109, 'buyDate': al, 'ref': 101}]
    return p


def kur(ref, d):
    if ref: tarfile.open(fileobj=io.BytesIO(subprocess.run(['git', '-C', KOK, 'archive', ref], capture_output=True, check=True).stdout)).extractall(d, filter='data')
    else: shutil.copytree(KOK, d, dirs_exist_ok=True, ignore=shutil.ignore_patterns('.git', '__pycache__', 'arsiv'))


class Sessiz(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def topla(b, d):
    sv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Sessiz, directory=d)); threading.Thread(target=sv.serve_forever, daemon=True).start()
    ana = f'http://127.0.0.1:{sv.server_port}/'; S, hata = {}, []

    def yaz(metin, yer):
        for l in metin.split('\n'):
            l = re.sub(r'\s+', ' ', l.replace('\u2060', '')).strip()
            if l: S.setdefault(l, yer)
    ac = "s=>document.querySelectorAll(s+' details').forEach(d=>{d.open=true})"
    kutular = """()=>{const o=[];if(typeof KUTU==='undefined')return o;for(const k in KUTU){try{const x=KUTU[k],e=document.createElement('div');e.innerHTML='<p>'+x[0]+'</p>'+(typeof x[1]==='function'?x[1]():x[1]);document.body.appendChild(e);o.push([k,e.innerText]);e.remove()}catch(_){}}return o}"""
    sekme = "[...document.querySelectorAll('#app .seg:not([data-bolum]) button,#app .og-tabs button')]"
    bolum = "[...document.querySelectorAll('#app [data-bolum] button')]"       # ekranı bölümlere ayıran düğmeler: her bölüm ayrı gezilir
    for dolu in (True, False):
        for h in EKRAN:
            c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = c.new_page(); pg.on('pageerror', lambda e: hata.append(str(e)))
            pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith(ana) else r.abort())
            pg.route('**/data.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(D)))
            pg.add_init_script("if(!localStorage.getItem('bm.pf')){localStorage.setItem('bm.pf',%s);localStorage.setItem('bm.kutuTanit','true');localStorage.setItem('bm.yerTanit','true');localStorage.setItem('bm.yeni12','true')}" % json.dumps(json.dumps(portfoy(dolu))))
            pg.clock.set_fixed_time((date.fromisoformat(D['dataDate']) + timedelta(days=1)).isoformat() + 'T09:00:00Z')
            pg.goto(ana + 'index.html#' + h); pg.wait_for_selector('.head'); pg.wait_for_timeout(900)

            def al(yer):
                pg.evaluate(ac, '#app'); pg.wait_for_timeout(60); yaz(pg.inner_text('#app'), yer)
                for k, x in pg.evaluate(kutular): yaz(x, f'{yer}, kutu {k}')
            ust = "[...document.querySelectorAll('#app .ky-tabs button')]"
            for u in range(max(1, pg.evaluate(ust + '.length'))):              # her üst sekme, sonra o sekmenin kendi düğmeleri
                ad = pg.evaluate(f'i=>{{const e={ust}[i];if(!e)return "";e.click();return " > "+e.textContent.trim()}}', u); pg.wait_for_timeout(120); al(h + ad)
                for v in range(max(1, pg.evaluate(bolum + '.length'))):
                    if pg.evaluate(f'i=>{{const e={bolum}[i];if(!e)return false;e.click();return true}}', v): pg.wait_for_timeout(120); al(h + ad + ', bölüm')
                    acik = pg.evaluate(f'()=>{{const L={sekme};return L.map(e=>L.findIndex(x=>x.parentNode===e.parentNode&&x.classList.contains("on")))}}')
                    for i in range(len(acik)):
                        try:
                            pg.evaluate(f'i=>{{const e={sekme}[i];if(e)e.click()}}', i); pg.wait_for_timeout(60); al(h + ad + ', düğme')
                            if acik[i] >= 0 and pg.evaluate(sekme + '.length') != len(acik): pg.evaluate(f'i=>{sekme}[i].click()', acik[i]); pg.wait_for_timeout(60)   # düğme öbür düğmeleri gizlediyse ilk hâle dön, gizlenenler de gezilsin
                        except Exception: pass
            for t in PENCERE if h == 'bugun' else ():
                try:
                    pg.evaluate('t=>pencereAc(t,{})', t); pg.wait_for_timeout(200); pg.evaluate(ac, '.sheet'); yaz(pg.inner_text('.sheet'), 'pencere ' + t)
                    for k, x in pg.evaluate(kutular): yaz(x, f'pencere {t}, kutu {k}')
                    pg.keyboard.press('Escape'); pg.wait_for_timeout(80)
                except Exception: pass
            c.close()
    sv.shutdown(); return S, hata


def kelime(x): return {w for w in re.sub(r'[^a-zçğıöşü0-9]+', ' ', x.replace('İ', 'i').replace('I', 'ı').lower()).split() if not w.isdigit()}
def sayi(x): return {s.strip('.,') for s in re.findall(r'\d[\d.,]*', x)}


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as g:
        E, Y = os.path.join(g, 'e'), os.path.join(g, 'y'); os.makedirs(E); kur(ESKI, E); kur(None, Y)
        with sync_playwright() as pw:
            b = pw.chromium.launch(); (e, eh), (y, yh) = topla(b, E), topla(b, Y); b.close()
    K = [kelime(l) for l in y]; N = set().union(*(sayi(l) for l in y)); yazi, rakam = [], []
    for l, yer in e.items():
        w = kelime(l)
        if w and max(len(w & q) / len(w) for q in K) < (1 if len(w) <= 3 else .6): yazi.append((yer, l))
        if sayi(l) - N: rakam.append((yer, sorted(sayi(l) - N), l))
    print(f'{ESKI} → çalışma kopyası: {len(e)} satır karşılaştırıldı. Kayıp yazı {len(yazi)}, kayıp rakam {len(rakam)}. Hata: eski {len(eh)}, yeni {len(yh)}')
    for yer, l in sorted(yazi): print(f'  yazı  [{yer}] {l[:240]}')
    for yer, s, l in sorted(rakam): print(f'  rakam [{yer}] {", ".join(s)} | {l[:200]}')
    for h in yh: print('  hata ', h)
    sys.exit(1 if yazi or rakam or yh else 0)
