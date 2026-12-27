"""Read-only live contract for the dedicated Pro QA Worker. Never follows redirects."""
import urllib.error
import urllib.request

HOST = "https://temporu-pro-test.memopelayo.workers.dev"
QA_PROJECT = b"rtvtfhdwfemyjfqjpnrm"
PROD_PROJECT = b"akykvhposjgtfuferewp"

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def fetch(path, method="GET"):
    if not path.startswith("/") or path.startswith("//"):
        raise ValueError("Expected local path")
    opener = urllib.request.build_opener(NoRedirect())
    req = urllib.request.Request(HOST + path, method=method, headers={"Accept": "*/*", "User-Agent": "Temporu-QA-Smoke/1"})
    try:
        res = opener.open(req, timeout=25)
    except urllib.error.HTTPError as err:
        res = err
    with res:
        return res.code, {k.lower(): v for k, v in res.headers.items()}, res.read(2_000_000)

def ensure(condition, label):
    if not condition:
        raise AssertionError(label)

def check(fetcher=fetch):
    pages = ("/app/", "/alta/recuperar.html", "/alta/confirmacion.html",
             "/negocios/qa-fixture", "/negocios/qa-fixture/centro",
             "/reservar.html?n=qa-fixture&s=centro", "/cita.html")
    for path in pages:
        status, headers, body = fetcher(path)
        ensure(status == 200 and "text/html" in headers.get("content-type", ""), "HTML shell: " + path)
        ensure("noindex" in headers.get("x-robots-tag", "") and "no-store" in headers.get("cache-control", ""), "QA headers: " + path)
        ensure("www-authenticate" not in headers, "Unexpected HTTP Basic: " + path)
        ensure(PROD_PROJECT not in body, "Production target: " + path)
    status, headers, body = fetcher("/app", "GET")
    ensure(status == 302 and headers.get("location") == "/app/", "App canonical redirect")
    status, headers, body = fetcher("/app/", "HEAD")
    ensure(status == 200 and not body, "HEAD app")
    for path in ("/salud/qa-fixture", "/negocios/qa-fixture/centro/extra", "/negocios/qa-fixture/%2f"):
        status, headers, _ = fetcher(path)
        ensure(status == 404, "Reserved/invalid route: " + path)
    ensure(fetcher("/app/", "POST")[0] == 405, "Static Worker must reject mutation")
    status, headers, body = fetcher("/app/js/data/config.js")
    ensure(status == 200 and QA_PROJECT in body and PROD_PROJECT not in body, "Supabase project isolation")
    ensure(b"sb_publishable_" in body and b"sb_secret_" not in body, "Publishable browser key only")
    ensure("no-store" in headers.get("cache-control", ""), "Config no-store")
    status, _, body = fetcher("/app/js/paths.js")
    ensure(status == 200 and HOST.encode() in body and b"CLEAN_BOOKING_URLS_ENABLED=true" in body, "Pro canonical links")
    status, _, body = fetcher("/robots.txt")
    ensure(status == 200 and b"Disallow: /" in body, "QA robots")
    print("Pro QA live contract: PASS (static shell only; no logins, messages, or bookings).")

if __name__ == "__main__":
    check()
