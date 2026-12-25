"""Read the official Banco Central de Venezuela USD reference; fail closed."""
import datetime as dt
import json
import re
import sys
import unicodedata
import urllib.request
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

URL = "https://www.bcv.org.ve/"
OUT = Path("bcv.json")
MONTHS = dict(zip("enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(), range(1, 13)))

class BCVPage(HTMLParser):
    VOID = {"area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"}
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.dollar = []
        self.text = []
    def handle_starttag(self, tag, attrs):
        if tag not in self.VOID:
            self.stack.append((tag, dict(attrs)))
    def handle_startendtag(self, tag, attrs):
        pass
    def handle_endtag(self, tag):
        for i in range(len(self.stack)-1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break
    def handle_data(self, data):
        if any(t in {"script","style"} for t, _ in self.stack):
            return
        self.text.append(data)
        if any(a.get("id","").lower()=="dolar" for _,a in self.stack) and any(t=="strong" for t,_ in self.stack):
            self.dollar.append(data)

def extract(html):
    p=BCVPage()
    p.feed(html)
    raw=" ".join(p.dollar).strip().replace("\xa0","")
    if not re.fullmatch(r"(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2,8}",raw):
        raise ValueError("USD rate missing or ambiguous; not publishing")
    rate=Decimal(raw.replace(".","").replace(",","."))
    if not (Decimal(0)<rate<Decimal("1000000000")):
        raise ValueError("Invalid USD rate")
    full=" ".join(" ".join(p.text).split()).lower()
    full="".join(c for c in unicodedata.normalize("NFD",full) if unicodedata.category(c)!="Mn")
    match=re.search(r"fecha\s*valor\s*:\s*(?:[a-z]+\s*,?\s*)?(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+(?:de\s+)?(\d{4})",full)
    if not match or match[2] not in MONTHS:
        raise ValueError("Official fecha valor absent")
    date=dt.date(int(match[3]),MONTHS[match[2]],int(match[1]))
    return rate,date

def get_url(url, max_bytes=6_000_000):
    req=urllib.request.Request(url,headers={"User-Agent":"Fitocosmetica-BCV-reference/1.0","Accept":"*/*","Cache-Control":"no-cache"})
    with urllib.request.urlopen(req,timeout=20) as response:
        final=urlparse(response.geturl())
        expected=urlparse(url).hostname
        allowed={"www.bcv.org.ve","bcv.org.ve"} if expected in {"www.bcv.org.ve","bcv.org.ve"} else {expected}
        if final.hostname not in allowed or final.scheme!="https":raise ValueError("Unexpected redirect")
        body=response.read(max_bytes+1)
        if len(body)>max_bytes:raise ValueError("Unexpected page size")
        return body.decode(response.headers.get_content_charset() or "utf-8",errors="replace")

def obtain():
    for url in [URL,"https://bcv.org.ve/"]:
        try:
            rate,date=extract(get_url(url))
            return rate,date,"bcv_directo",[URL]
        except Exception as e:
            print("Official HTTPS unavailable:",type(e).__name__,str(e)[:160])
    # Two independent HTTPS publishers must report the same latest value date and rate.
    # Never disable certificate validation or accept the parallel market.
    candidates=[]
    try:
        d=json.loads(get_url("https://ve.dolarapi.com/v1/dolares/oficial/ultimo",100000))
        if d.get("moneda")!="USD" or d.get("fuente")!="oficial":raise ValueError("Not official USD")
        candidates.append((Decimal(str(d["promedio"])),dt.date.fromisoformat(d["fechaActualizacion"][:10]),"https://ve.dolarapi.com/v1/dolares/oficial/ultimo"))
    except Exception as e: print("DolarApi latest:",type(e).__name__,str(e)[:120])
    try:
        d=json.loads(get_url("https://rates.dolarvzla.com/bcv/current.json",100000))["current"]
        candidates.append((Decimal(str(d["usd"])),dt.date.fromisoformat(d["date"]),"https://rates.dolarvzla.com/bcv/current.json"))
    except Exception as e: print("DolarVZLA:",type(e).__name__,str(e)[:120])
    try:
        url="https://cablepar.com.ve/proxy_dolar.php"
        rate,date=extract(get_url(url))
        candidates.append((rate,date,url))
    except Exception as e: print("BCV mirror:",type(e).__name__,str(e)[:120])
    candidates=[x for x in candidates if x[0].is_finite() and 0<x[0]<Decimal("1000000000")]
    if not candidates:raise ValueError("No authenticated backup source")
    newest=max(x[1] for x in candidates)
    group=[x for x in candidates if x[1]==newest]
    if len(group)<2 or max(x[0] for x in group)-min(x[0] for x in group)>Decimal("0.005"):
        raise ValueError("Latest backup date/rates do not agree; not publishing")
    chosen=max(group,key=lambda x:-x[0].as_tuple().exponent)
    return chosen[0],newest,"bcv_respaldo",[x[2] for x in group]

def main():
    rate,date,state,sources=obtain()
    now=dt.datetime.now(dt.timezone.utc)
    today=(now-dt.timedelta(hours=4)).date()
    if not (-15 <= (date-today).days <= 10):
        raise ValueError("Official value date outside expected range")
    old={}
    try: old=json.loads(OUT.read_text())
    except (OSError,ValueError):pass
    if old.get("estado") in {"bcv_directo","bcv_respaldo"} and str(date)<old.get("fechaValor",""):
        raise ValueError("Official response is older than published value; not rolling back")
    checked=now.isoformat(timespec="seconds").replace("+00:00","Z")
    # Heartbeat every six hours, or immediately when published value/date changes.
    try: elapsed=(now-dt.datetime.fromisoformat(old.get("consultado","").replace("Z","+00:00"))).total_seconds()
    except (ValueError,TypeError): elapsed=100000
    if old.get("estado")==state and old.get("tasa")==float(rate) and old.get("fechaValor")==str(date) and elapsed<21600:
        print("Official BCV unchanged")
        return
    data={"moneda":"USD","tasa":float(rate),"fechaValor":str(date),"consultado":checked,"origen":URL if state=="bcv_directo" else sources[0],"fuentes":sources,"estado":state}
    OUT.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("Official BCV USD:",rate,"fecha valor:",date)

if __name__=="__main__":
    main()
