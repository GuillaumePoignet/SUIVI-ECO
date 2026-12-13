import tempfile
import unittest
from pathlib import Path
from catalogues import melodi, eurostat, wb_paginated, wb_indicators, wb_countries, snapshot

class Catalogues(unittest.TestCase):
    def test_melodi(self):
        rows = melodi([{"identifier":"A","title":[{"lang":"en","value":"English"},{"lang":"fr","value":"Français"}],"numObservations":50}])
        self.assertEqual(rows[0]["title"],"Français")
        with self.assertRaises(ValueError):
            melodi([{"identifier":"A"},{"identifier":"A"}])

    def test_eurostat(self):
        xml = b'<m:Structure xmlns:m="http://www.sdmx.org/resources/sdmxml/schemas/v2_1/message" xmlns:s="http://www.sdmx.org/resources/sdmxml/schemas/v2_1/structure" xmlns:c="http://www.sdmx.org/resources/sdmxml/schemas/v2_1/common"><s:Dataflow agencyID="ESTAT" id="GDP" version="1.0"><c:Name xml:lang="en">GDP</c:Name><c:Name xml:lang="fr">PIB</c:Name></s:Dataflow></m:Structure>'
        self.assertEqual(eurostat(xml)[0]["title"], "PIB")
        with self.assertRaises(ValueError):
            eurostat(b"<empty/>")

    def test_pagination(self):
        def fake(url):
            from urllib.parse import parse_qs, urlparse
            p = int(parse_qs(urlparse(url).query)["page"][0])
            return [{"page":p,"pages":2,"total":2}, [{"id":str(p)}]]
        self.assertEqual(len(wb_paginated("https://example.test",fake,1)),2)
        with self.assertRaises(ValueError):
            wb_paginated("https://example.test",lambda u:[{"page":1,"pages":1,"total":2},[{"id":"A"}]])

    def test_country_and_indicator(self):
        self.assertTrue(wb_countries([{"id":"WLD","region":{"value":"Aggregates"}}])[0]["aggregate"])
        self.assertEqual(wb_indicators([{"id":"A","source":{"id":"2"}}])[0]["id"],"2:A")

    def test_snapshot(self):
        with tempfile.TemporaryDirectory() as d:
            folder=Path(d)
            a=snapshot(folder,"test",[{"id":"A","title":"old"}])
            b=snapshot(folder,"test",[{"id":"A","title":"new"},{"id":"B"}])
            self.assertEqual(b["changes"]["changed"],["A"])
            self.assertEqual(b["changes"]["added"],["B"])
            self.assertTrue((folder/"test"/(a["sha256"]+".json")).exists())
            self.assertEqual(snapshot(folder,"test",[{"id":"A","title":"new"},{"id":"B"}])["changes"]["changed"],[])

if __name__ == "__main__":
    unittest.main()
