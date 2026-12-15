from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import secrets, re, os

failures = []
# Use a disposable local database with test registration and a production client build.
base = "http://127.0.0.1:" + str(int(os.getenv("QA_LOCAL_PORT", "4143")))


def check(name, value):
    if not value:
        failures.append(name)
    print("PASS" if value else "FAIL", name)


def identity(c, i):
    d = {
        "email": secrets.token_hex(10) + "@example.org",
        "name": "Sample " + i,
        "password": secrets.token_urlsafe(24) + "Aa1",
        "acceptTerms": True,
    }
    r = c.request.post("/api/auth/register", data=d)
    assert r.status == 201, r.status
    title = "یادداشت اختصاصی " + secrets.token_hex(6)
    r = c.request.post(
        "/api/notes",
        data={"title": title},
        headers={"Authorization": "Bearer " + r.json()["token"]},
    )
    assert r.status == 201
    return d, title


def login(p, account):
    p.goto("/login")
    check(
        "password masked",
        p.locator("input[type=password]").first.is_visible()
        or p.locator("input[type=password]").first.wait_for() is None,
    )
    for k in ["email", "password"]:
        p.locator("input[type=" + k + "]").first.fill(account[k])
    p.locator("button[type=submit]").first.click()
    p.wait_for_url("**/")
    p.goto("/notes")


def visible(p, title):
    p.get_by_text(title, exact=True).first.wait_for()


def routes(route):
    if route.request.url.startswith(base + "/"):
        route.continue_()
    else:
        route.abort()


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium")
    c = b.new_context(
        base_url=base, viewport={"width": 1366, "height": 920}, service_workers="block"
    )
    c.set_default_timeout(25000)
    c.route("**/*", routes)
    p = c.new_page()
    for path in ["/", "/login", "/notes", "/help", "/blog", "/api/health"]:
        r = c.request.get(path)
        check(
            "anti-framing " + path,
            "frame-ancestors 'self'" in r.headers.get("content-security-policy", "")
            and r.headers.get("x-frame-options") == "SAMEORIGIN",
        )
        check(
            "content type " + path, r.headers.get("x-content-type-options") == "nosniff"
        )
        check(
            "referrer " + path,
            r.headers.get("referrer-policy") == "strict-origin-when-cross-origin",
        )
        if path in ["/login", "/notes"]:
            check(
                "private HTML " + path,
                "no-store" in r.headers.get("cache-control", "")
                and "noindex" in r.headers.get("x-robots-tag", ""),
            )
    for path in ["/notes", "/settings", "/ai-notes"]:
        p.goto(path)
        p.wait_for_url(re.compile("/login"))
        check("guest " + path, "/login" in p.url)
    a, first = identity(c, "A")
    d, second = identity(c, "B")
    responses = []
    p.on(
        "response",
        lambda r: responses.append(r) if r.url.startswith(base + "/api/") else None,
    )
    login(p, a)
    visible(p, first)
    check("separate account A", second not in p.locator("body").inner_text())
    check(
        "private API no-store",
        any(
            "no-store" in r.headers.get("cache-control", "")
            for r in responses
            if r.url.startswith(base + "/api/notes")
        ),
    )
    check(
        "no session in browser URL",
        not any(i in p.url for i in [a["email"], a["password"], "token="]),
    )
    check(
        "no password persisted",
        not p.evaluate(
            "(pw)=>[localStorage,sessionStorage].some(s=>JSON.stringify(s).includes(pw))",
            a["password"],
        ),
    )
    print(
        "persistent login storage present",
        p.evaluate('!!localStorage.getItem("pn_token")'),
    )
    other = c.new_page()
    other.goto("/notes")
    visible(other, first)
    p.bring_to_front()
    with p.expect_response("**/api/auth/logout") as l:
        p.get_by_label("خروج از حساب", exact=True).first.click()
    check("logout HTTP success", l.value.ok)
    p.wait_for_url(re.compile("/login"))
    check("login state cleared", p.evaluate('!localStorage.getItem("pn_token")'))
    other.bring_to_front()
    other.wait_for_timeout(3000)
    check(
        "second tab hides previous notes after logout",
        first not in other.locator("body").inner_text(),
    )
    p.bring_to_front()
    p.go_back()
    p.wait_for_timeout(1500)
    check(
        "back after logout",
        first not in p.locator("body").inner_text() and "/login" in p.url,
    )
    login(p, d)
    visible(p, second)
    check("separate account B", first not in p.locator("body").inner_text())
    other.bring_to_front()
    other.wait_for_timeout(2500)
    check(
        "old tab after account switch", first not in other.locator("body").inner_text()
    )
    check(
        "old UI unmounted",
        other.locator("main [role=status]").count() > 0
        or other.locator("h1[role=status]").count() > 0,
    )
    other.reload()
    other.wait_for_timeout(2000)
    check("old tab refresh", first not in other.locator("body").inner_text())
    p.goto("/admin")
    p.wait_for_timeout(1800)
    check(
        "ordinary account redirected away from admin", urlparse(p.url).path != "/admin"
    )
    c.close()
    mobile = b.new_context(
        base_url=base,
        viewport={"width": 390, "height": 844},
        has_touch=True,
        is_mobile=True,
    )
    mobile.route("**/*", routes)
    p = mobile.new_page()
    p.goto("/notes")
    p.wait_for_url(re.compile("/login"))
    check("mobile guest", "/login" in p.url)
    login(p, d)
    visible(p, second)
    check("mobile B sees own notes only", first not in p.locator("body").inner_text())
    b.close()
print("Failed checks", failures)
if failures:
    raise SystemExit(1)
