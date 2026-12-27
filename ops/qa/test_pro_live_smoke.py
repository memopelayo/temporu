import unittest
from pro_live_smoke import check, QA_PROJECT, PROD_PROJECT, HOST

class SmokeContract(unittest.TestCase):
    def fake(self, path, method="GET"):
        headers = {"content-type":"text/html", "x-robots-tag":"noindex, nofollow", "cache-control":"private, no-store"}
        if method == "POST": return 405, {}, b""
        if method == "HEAD": return 200, headers, b""
        if path == "/app": return 302, {"location":"/app/"}, b""
        if path.startswith("/salud/") or path.endswith("/extra") or path.endswith("/%2f"): return 404, headers, b""
        if path.endswith("config.js"): return 200, headers, QA_PROJECT+b" sb_publishable_fake"
        if path.endswith("paths.js"): return 200, headers, HOST.encode()+b" CLEAN_BOOKING_URLS_ENABLED=true"
        if path == "/robots.txt": return 200, headers, b"Disallow: /"
        return 200, headers, b"<html>QA</html>"
    def test_expected_contract(self):
        check(self.fake)
    def test_production_key_is_rejected(self):
        def bad(path, method="GET"):
            if path.endswith("config.js"):
                return 200, {"cache-control":"no-store"}, QA_PROJECT+PROD_PROJECT+b" sb_publishable_fake"
            return self.fake(path,method)
        with self.assertRaises(AssertionError): check(bad)
    def test_redirect_and_basic_auth_rejected(self):
        for response in [(302, {"location":"https://temporu.com"}, b""),(401, {"www-authenticate":"Basic"},b"")]:
            def bad(path,method="GET"):
                return response if path=="/app/" else self.fake(path,method)
            with self.assertRaises(AssertionError): check(bad)
