"""Inventaire des métadonnées publiques, sans collecte d'observations privées.
Python 3.10+, bibliothèque standard. Exécution: python outils/catalogues.py --out ./eco-catalogues
Chaque producteur est isolé; un échec ne remplace jamais le dernier inventaire valide.
"""
import argparse
import datetime as dt
import hashlib
import json
import pathlib
import time
import urllib.request
import urllib.error
import urllib.parse
import xml.etree.ElementTree as ET

MELODI = "https://api.insee.fr/melodi/catalog/all"
ESTAT = "https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/dataflow/all/all/latest"
WB = "https://api.worldbank.org/v2/indicator"
WB_COUNTRY = "https://api.worldbank.org/v2/country"
MAX_BYTES = 100 * 1024 * 1024

def fetch(url, accept="application/json"):
    for attempt in range(3):
        try:
            request = urllib.request.Request(url, headers={"Accept": accept, "User-Agent": "ECO-catalogue/1.0"})
            with urllib.request.urlopen(request, timeout=90) as response:
                raw = response.read(MAX_BYTES + 1)
                if len(raw) > MAX_BYTES:
                    raise ValueError("Réponse trop volumineuse: inventaire partiel refusé")
                return raw
        except (urllib.error.URLError, TimeoutError) as exc:
            if isinstance(exc, urllib.error.HTTPError) and exc.code not in (429, 500, 502, 503, 504):
                raise
            if attempt == 2:
                raise
            time.sleep(2 ** (attempt + 1))

def json_fetch(url):
    return json.loads(fetch(url))

def label(x):
    if isinstance(x, str):
        return x
    if isinstance(x, list):
        fr = next((v for v in x if isinstance(v, dict) and v.get("lang") == "fr"), None)
        return label(fr if fr is not None else (x[0] if x else ""))
    if isinstance(x, dict):
        for k in ("value", "label", "content", "text", "fr", "en"):
            if k in x:
                return label(x[k])
    return ""

def unique(items):
    result = {}
    for item in items:
        key = item.get("id")
        if not isinstance(key, str) or not key.strip():
            raise ValueError("Identifiant absent")
        if key in result:
            raise ValueError("Identifiant dupliqué: " + key)
        result[key] = item
    if not result:
        raise ValueError("Catalogue vide")
    return [result[k] for k in sorted(result)]

def melodi(payload):
    if not isinstance(payload, list):
        raise ValueError("Schéma Mélodi inattendu")
    return unique([{"id": r["identifier"], "title": label(r.get("title")), "modified": r.get("modified"),
                    "observations_declared": r.get("numObservations"), "series_declared": r.get("numSeries"),
                    "frequency": r.get("periodicity"), "period": r.get("temporal")}
                   for r in payload])

def eurostat(payload):
    root = ET.fromstring(payload)
    ns = {"s": "http://www.sdmx.org/resources/sdmxml/schemas/v2_1/structure",
          "c": "http://www.sdmx.org/resources/sdmxml/schemas/v2_1/common"}
    lang = "{http://www.w3.org/XML/1998/namespace}lang"
    rows = []
    for flow in root.findall(".//s:Dataflow", ns):
        names = flow.findall("c:Name", ns)
        name = next((n for n in names if n.get(lang) == "fr"), None)
        if name is None:
            name = next((n for n in names if n.get(lang) == "en"), None)
        if name is None and names:
            name = names[0]
        rows.append({"id": ":".join([flow.attrib["agencyID"], flow.attrib["id"], flow.attrib["version"]]),
                     "title": name.text if name is not None else "",
                     "valid_from": flow.get("validFrom"), "valid_to": flow.get("validTo")})
    return unique(rows)

def wb_paginated(url, getter=json_fetch, page_size=500):
    page, pages, total, records = 1, None, None, []
    while pages is None or page <= pages:
        query = urllib.parse.urlencode({"format": "json", "per_page": page_size, "page": page})
        result = getter(url + "?" + query)
        if not isinstance(result, list) or len(result) != 2 or not isinstance(result[1], list):
            raise ValueError("Réponse Banque mondiale inattendue")
        meta, batch = result
        current, p, t = int(meta["page"]), int(meta["pages"]), int(meta["total"])
        if current != page or p < 1 or t < 1 or not batch:
            raise ValueError("Pagination invalide")
        if pages is not None and (p, t) != (pages, total):
            raise ValueError("Catalogue modifié pendant la pagination")
        pages, total = p, t
        records.extend(batch)
        page += 1
    if len(records) != total:
        raise ValueError("Nombre d'entrées différent du total annoncé")
    return records

def wb_indicators(records):
    return unique([{"id": str(r["source"]["id"]) + ":" + r["id"], "title": r.get("name", ""),
                    "source_id": r["source"]["id"], "source": r["source"].get("value"),
                    "unit": r.get("unit"), "topics": r.get("topics", [])}
                   for r in records])

def wb_countries(records):
    return unique([{"id": r["id"], "title": r.get("name"), "iso2": r.get("iso2Code"),
                    "region": r.get("region"), "income": r.get("incomeLevel"),
                    "aggregate": r.get("region", {}).get("value") == "Aggregates"}
                   for r in records])

def canonical(obj):
    return (json.dumps(obj, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode()

def atomic_write(path, data):
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)

def snapshot(folder, provider, rows):
    home = folder / provider
    home.mkdir(parents=True, exist_ok=True)
    data = canonical(rows)
    sha = hashlib.sha256(data).hexdigest()
    current = home / "latest.json"
    old = json.loads(current.read_bytes()) if current.exists() else []
    before = {r["id"]: r for r in old}
    after = {r["id"]: r for r in rows}
    changes = {"added": sorted(after.keys() - before.keys()),
               "removed": sorted(before.keys() - after.keys()),
               "changed": sorted(k for k in before.keys() & after.keys() if before[k] != after[k])}
    version = home / (sha + ".json")
    if not version.exists():
        atomic_write(version, data)
    if not current.exists() or current.read_bytes() != data:
        atomic_write(current, data)
    return {"count": len(rows), "sha256": sha, "changes": changes}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=pathlib.Path, required=True)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    jobs = {"insee-melodi": lambda: melodi(json_fetch(MELODI)),
            "eurostat-dataflows": lambda: eurostat(fetch(ESTAT, "application/vnd.sdmx.structure+xml;version=2.1")),
            "worldbank-indicators": lambda: wb_indicators(wb_paginated(WB)),
            "worldbank-geographies": lambda: wb_countries(wb_paginated(WB_COUNTRY))}
    report = {"checked_utc": dt.datetime.now(dt.timezone.utc).isoformat(), "providers": {}}
    for key, collect in jobs.items():
        try:
            result = snapshot(args.out, key, collect())
            report["providers"][key] = {"status": "ok", **result}
        except Exception as exc:
            report["providers"][key] = {"status": "error", "error": str(exc)}
    atomic_write(args.out / "last-run.json", canonical(report))
    print(json.dumps({k: {"status": v["status"], "count": v.get("count"), "error": v.get("error")}
                      for k, v in report["providers"].items()}, ensure_ascii=False))
    return int(any(v["status"] != "ok" for v in report["providers"].values()))

if __name__ == "__main__":
    raise SystemExit(main())
