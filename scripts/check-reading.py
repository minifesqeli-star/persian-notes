"""Public reading and landing regression checks against a built local Express app."""
import json
import os
import shutil
import xml.etree.ElementTree as ET
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:" + os.environ.get("PORT", "3000")


def fits(page, width):
    page.set_viewport_size({"width": width, "height": 824})
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (page.url, width)


def backlinks(page):
    sitemap = ET.fromstring(page.request.get(BASE + "/sitemap.xml").body())
    paths = [urlparse(loc.text).path for loc in sitemap.findall(".//{*}loc")]
    assert len(set(paths)) == len(paths)
    posts = {path for path in paths if path.startswith("/blog/")}
    guides = {path for path in paths if path.startswith("/help/")}
    assert len(posts) >= 6 and len(guides) >= 15
    assert {"/blog", "/help"} <= set(paths)
    links = {}
    for path in paths:
        response = page.goto(BASE + path)
        assert response.status == 200 and page.url == BASE + path, path
        links[path] = set(page.locator("a[href]").evaluate_all(
            "nodes => nodes.filter(a => a.origin === location.origin).map(a => a.pathname + a.search)"
        ))
        for target in links[path]:
            assert not target.startswith(("/wiki", "/guide", "/settings?tab=guide")), (path, target)
            if target.startswith(("/help", "/blog")):
                assert target in paths, (path, target)
        if path == "/":
            continue
        expect(page.locator("h1")).to_have_count(1)
        expect(page.locator(".pn-reading .r-bar")).to_be_visible()
        assert {"/help", "/blog"} <= links[path], path
        assert page.locator("link[rel=canonical]").get_attribute("href") == "https://sampanote.ir" + path
        if path in guides:
            expect(page.locator(".g-step").first).to_be_visible()
            assert not page.locator(".g-player button:visible").count()
        fits(page, 320)
    assert guides <= links["/help"] and posts <= links["/blog"]
    for post in posts:
        related = guides & links[post]
        assert related and all(post in links[path] for path in related), (post, related)
    redirects = {
        "/settings?tab=guide": "/help",
        "/settings?tab=guide&category=write&q=pdf": "/help?q=pdf&category=write",
        "/guide/editor": "/help/editor",
        "/wiki": "/help",
        "/blog/index.html": "/blog",
        "/help.html": "/help",
        "/help?topic=privacy": "/help/privacy",
        "/blog/?topic=ai": "/blog?topic=ai",
    }
    redirects.update({"/settings?tab=guide&topic=" + path.split("/")[-1]: path for path in guides})
    for old, new in redirects.items():
        response = page.request.get(BASE + old, max_redirects=0)
        assert response.status == 301 and response.headers["location"] == new, (old, response.status)
    print(len(paths), "public URLs,", len(redirects), "permanent redirects and reciprocal links OK")


def archive(page):
    sprite = ET.fromstring(page.request.get(BASE + "/reading/marks.svg").body())
    symbols = {symbol.get("id") for symbol in sprite}
    page.goto(BASE + "/blog")
    links = page.locator(".r-story-link").evaluate_all("a => a.map(x => x.pathname)")
    assert len(set(links)) >= 6
    for route in ["/blog", *links]:
        response = page.goto(BASE + route)
        assert response.status == 200
        expect(page.locator("h1")).to_have_count(1)
        canonical = page.locator("link[rel=canonical]").get_attribute("href")
        assert urlparse(canonical).path == route
        graph = json.loads(page.locator('script[type="application/ld+json"]').first.text_content())
        assert graph["@graph"]
        glyphs = page.locator("svg use").evaluate_all("uses => uses.map(u => u.getAttribute('href').split('#').pop())")
        assert set(glyphs) <= symbols, set(glyphs) - symbols
        if route != "/blog":
            assert page.locator(".r-toc a").count() > 0
            assert page.locator(".r-toc a").evaluate_all("links => links.every(a => document.querySelector(a.hash))")
            expect(page.locator(".r-prose section").first).to_be_visible()
        for width in [320, 390, 768, 1366]:
            fits(page, width)
    print("Blog archive, metadata and", len(links), "articles with JavaScript off OK")


def guide(page):
    page.goto(BASE + "/help")
    expect(page.locator(".g-group")).to_have_count(6)
    links = page.locator(".g-group a").evaluate_all("links => links.map(a => a.pathname)")
    assert len(set(links)) >= 15
    for width in [320, 360, 390, 768, 1024, 1366]:
        fits(page, width)
        if width < 768:
            assert page.locator(".g-quick").evaluate("e => e.offsetHeight <= 46"), width
    for url in links:
        page.goto(BASE + url)
        expect(page.locator(".g-step").first).to_be_visible()
        expect(page.locator(".r-article h1")).to_have_count(1)
        assert page.locator(".g-step").count() == page.locator(".r-toc a").count()
        for width in [1366, 768, 320]:
            fits(page, width)
    print("Guide index and", len(links), "tutorials OK")


def interaction(page):
    for slug, trigger, query, result in [
        ("/blog", ".r-search-trigger", "كلاس", ".r-stories article:visible"),
        ("/help", ".pn-search-trigger", "پيش نمايش", ".g-results > a"),
    ]:
        page.goto(BASE + slug)
        fits(page, 390)
        page.locator(trigger).click()
        field = page.locator(".r-search input")
        expect(field).to_be_focused()
        field.fill("ناموجودxyz")
        expect(page.locator(result)).to_have_count(0)
        field.fill(query)
        field.press("Enter")
        expect(field).to_be_hidden()
        assert page.locator(result).count() >= 1
        page.locator(".r-match button").click()
        page.locator(".r-filters button").nth(1).click()
        expect(page.locator(".r-filters button").nth(1)).to_have_attribute("aria-pressed", "true")
        assert page.locator(result).count() in (1, 2)
        page.locator(".r-filters button").first.click()
        fits(page, 1200)
        page.keyboard.press("/")
        expect(field).to_be_focused()
        field.fill(query)
        field.press("Escape")
        expect(field).to_have_value("")
    fits(page, 390)
    page.locator('.r-filters button').nth(2).click()
    page.locator('a[href="/help/ai"]').last.click()
    expect(page.locator(".g-step").first).to_be_visible()
    page.locator(".r-crumb a").click()
    expect(page.locator(".r-filters button").nth(2)).to_have_attribute("aria-pressed", "true")
    page.locator('a[href="/help/ai"]').last.click()
    page.locator(".g-track button").last.click()
    expect(page.locator(".gm-stage")).to_have_attribute("data-step", "2")
    expect(page.locator(".gm-stage")).to_have_attribute("data-paused", "true")
    page.locator(".g-play").click()
    expect(page.locator(".gm-stage")).to_have_attribute("data-step", "0", timeout=8000)
    page.locator(".g-play").click()
    expect(page.locator(".gm-stage")).to_have_attribute("data-paused", "true")
    for route in ["/help/ai", "/blog/tabdil-seda-be-jozve"]:
        page.goto(BASE + route)
        toc = page.locator(".r-toc")
        toc.locator("summary").click()
        target = toc.locator("a").nth(1)
        anchor = target.get_attribute("href")
        target.click()
        expect(page.locator(anchor)).to_be_in_viewport()
        assert page.url.endswith(anchor)
        assert not toc.evaluate("e => e.open")
        page.locator(".r-copy").click()
        expect(page.locator(".r-copy")).to_contain_text("کپی شد")
    page.emulate_media(reduced_motion="reduce")
    page.goto(BASE + "/help/editor")
    expect(page.locator(".gm-stage")).to_be_visible()
    expect(page.locator(".g-play")).to_have_count(0)
    page.locator(".g-track button").nth(1).click()
    expect(page.locator(".gm-stage")).to_have_attribute("data-step", "1")
    print("Search, mobile navigation, anchors, copy, motion controls and reduced motion OK")


def mascot(page):
    page.goto(BASE + "/")
    stage = page.locator(".pn-scene-stage")
    noti = stage.locator(".pn-sheet-front > .pn-hero-noti")
    expect(noti).to_be_visible()
    page.evaluate("document.fonts.ready")
    assert noti.evaluate("""e => e.naturalWidth > 0 && e.previousElementSibling.matches('.pn-sheet-main')
        && e.offsetLeft + e.offsetWidth / 2 > e.parentElement.offsetWidth / 2
        && e.offsetTop + e.offsetHeight > 0""")
    for width in [768, 820, 1023]:
        fits(page, width)
        page.wait_for_timeout(300)
        intro = page.locator(".pn-intro").bounding_box()
        # The WebP has a transparent top margin above the raised hand.
        box = noti.bounding_box()
        assert box["y"] + box["height"] * 0.1 >= intro["y"] + intro["height"], width
    fits(page, 1366)
    page.wait_for_timeout(300)
    scene = stage.bounding_box()
    coords = []
    for side in [0.1, 0.9]:
        page.mouse.move(scene["x"] + scene["width"] * side, scene["y"] + scene["height"] * side)
        page.wait_for_timeout(800)
        boxes = [noti.bounding_box(), page.locator(".pn-sheet-main").bounding_box()]
        # A rotating bounding box also changes width. Compare projected centers.
        coords.append([b["x"] + b["width"] / 2 for b in boxes])
        assert boxes[0]["y"] + boxes[0]["height"] > boxes[1]["y"]
        assert noti.evaluate("e => getComputedStyle(e).transform === 'none'")
    assert all(abs(a - b) > 1 for a, b in zip(*coords)), coords
    print("Shared mascot and sheet mouse tilt OK")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for check in [backlinks, archive, guide, interaction, mascot]:
        errors = []
        context = browser.new_context(viewport=dict(width=1366, height=920), java_script_enabled=check not in (archive, backlinks),
                                      permissions=["clipboard-write"], has_touch=check == interaction)
        context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(BASE + "/") else route.abort())
        page = context.new_page()
        page.set_default_timeout(10000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        check(page)
        assert not errors, errors
        context.close()
    browser.close()
