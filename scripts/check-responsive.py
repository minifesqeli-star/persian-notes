"""Run with Python Playwright and Chromium against npm run dev -w client."""
import shutil

from playwright.sync_api import expect, sync_playwright

BASE = "http://localhost:5173"
DATE = "2026-01-01T00:00:00Z"


def fixture(route):
    route.fulfill(json=dict(
        user=dict(_id="1", name="Test", email="test@example.org"),
        subjects=[dict(_id="2", name="زیست شناسی و آزمایشگاه " * 4)],
        notes=[dict(_id=str(i), title="درس " + str(i) + " متن طولانی" * 10,
                    subjectId="2", wordCount=321, tags=[], updatedAt=DATE, createdAt=DATE)
               for i in range(4)],
        settings={}, tags=[], templates=[], items=[], groups=[], owned=[], products=[], ownedProducts=[], categories=[],
    ))


def check(page):
    page.set_default_timeout(8000)
    page.add_init_script("localStorage.setItem('pn_token','fixture')")
    page.route(BASE + "/api/**", fixture)
    page.goto(BASE + "/notes")
    manage = page.locator(".pn-note-manage").first
    expect(manage).to_be_visible(timeout=20000)
    more = page.locator(".pn-mobile-tabs button")
    more.tap()
    expect(page.locator("main")).to_have_count(1)
    expect(page.locator("[inert] main")).to_have_count(1)
    page.keyboard.press("Escape")
    expect(more).to_be_focused()

    for width, height in [(320, 640), (390, 844), (600, 900), (768, 1024),
                          (844, 390), (1024, 768), (1180, 820), (1440, 900)]:
        page.set_viewport_size(dict(width=width, height=height))
        expect(more).to_have_count(int(width < 768))
        expect(manage).to_have_css("opacity", "1")
        assert manage.bounding_box()["height"] >= 44
        assert page.locator("main,.pn-note-filters,.pn-note-body").evaluate_all(
            "els => els.every(el => el.scrollWidth <= el.clientWidth + 1)"
        ), width
        if width < 768:
            assert page.locator("main").bounding_box()["height"] <= more.bounding_box()["y"]
    page.get_by_label("فیلتر سریع").fill("درس 2")
    expect(page.locator(".pn-note-card")).to_have_count(1)


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check(browser.new_page(has_touch=True, is_mobile=True, viewport=dict(width=390, height=844)))
        browser.close()
        print("Responsive navigation and notes checks passed")
