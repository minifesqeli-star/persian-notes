"""Playwright integration test for an isolated local server on port 3000.
Creates one throwaway account and note. Requires local registration without email verification.
"""
import secrets
import shutil

from playwright.sync_api import expect, sync_playwright


def check(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    email = f"touch-{secrets.token_hex(8)}@example.com"
    password = secrets.token_urlsafe(24) + "aA1!"
    response = page.request.post("/api/auth/register", data=dict(
        email=email, password=password, name="آزمایش رابط",
    ))
    assert response.ok, response.status
    page.goto("/login")
    page.locator("input[type=email]").first.fill(email)
    page.locator("input[type=password]").first.fill(password)
    page.locator("button[type=submit]").first.tap()
    page.wait_for_url("**/")
    page.locator(".pn-dash-actions button").last.tap()
    modal = page.locator(".pn-modal")
    modal.locator("input").first.fill("آزمون جابه‌جایی")
    modal.get_by_text("ساخت جزوه", exact=True).tap()
    page.wait_for_url("**/editor/*")

    editors = page.locator(".document-pages .ProseMirror[contenteditable=true]")
    mobile = page.locator(".pn-editor-mobilebar")
    dots = page.locator(".pn-page-dots")

    quick = page.locator(".pn-writing-quick")
    tray = page.locator("#pn-phone-tools")
    expect(quick).to_be_visible()
    expect(page.locator(".pn-editor-title, .pn-editor-header, .pn-pen-rail")).to_have_count(0)
    quick.get_by_text("فایل", exact=True).tap()
    page.get_by_text("تغییر نام جزوه", exact=True).tap()
    page.get_by_label("نام جزوه", exact=True).fill("درس فارسی")
    page.get_by_text("ثبت نام جزوه", exact=True).tap()
    mobile.get_by_label("صفحه‌ها").tap()
    expect(dots.first).to_be_visible()
    expect(page.locator(".pn-page-thumb")).to_have_count(0)
    dots.first.tap()
    mobile.get_by_label("بازگشت", exact=True).tap()
    expect(page.locator(".pn-page-actions")).to_have_count(0)
    expect(dots.first).to_be_visible()
    mobile.get_by_label("دستیار هوش مصنوعی").tap()
    expect(page.locator(".pn-pages-sidebar[data-ai-open=true]")).to_be_visible()
    mobile.get_by_label("بازگشت", exact=True).tap()
    expect(page.locator(".pn-phone-drawer")).to_have_count(0)
    mobile.get_by_label("ابزارها", exact=True).tap()
    expect(tray).to_be_visible()
    for width, height in [(320, 640), (580, 360), (390, 800)]:
        page.set_viewport_size(dict(width=width, height=height))
        for tab in ["متن", "طراحی", "مراجع", "بازبینی", "افزودن"]:
            tray.locator(".pn-tray-tabs").get_by_text(tab, exact=True).tap()
            for area in [quick, tray.locator(".pn-tray-content")]:
                assert area.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (width, tab)
    tray.get_by_title("درج جدول", exact=True).tap()
    rows = page.get_by_label("تعداد ردیف", exact=True)
    rows.tap()
    rows.fill("4")
    expect(rows).to_have_value("4")
    page.keyboard.press("Escape")
    expect(tray).to_be_visible()
    tray.get_by_title("بستن فهرست ابزارها").tap()
    expect(tray).to_have_count(0)

    def open_pages():
        mobile.get_by_label("صفحه‌ها").tap()
        expect(dots.first).to_be_visible()

    for index in range(3):
        if index:
            open_pages()
            dots.last.tap()
            page.get_by_text("افزودن صفحه بعد", exact=True).tap()
            expect(page.locator(".pn-editor-scrim")).to_have_count(0)
        editors.nth(index).tap()
        page.keyboard.insert_text(f"درس شماره {index}")
        expect(editors.nth(index)).to_have_text(f"درس شماره {index}")

    page.keyboard.press("Control+a")
    mobile.get_by_label("ابزارها", exact=True).tap()
    tray.locator(".pn-tray-tabs").get_by_text("متن", exact=True).tap()
    tray.get_by_title("بولد (Ctrl+B)", exact=True).tap()
    expect(editors.last.locator("strong").first).to_be_visible()
    tray.get_by_title("بستن فهرست ابزارها").tap()
    open_pages()
    dots.first.tap()
    page.get_by_text("انتقال به پایین", exact=True).tap()
    order = ["درس شماره 1", "درس شماره 0", "درس شماره 2"]
    expect(editors).to_have_text(order)
    page.locator(".pn-phone-page-link").first.tap()
    expect(page.locator(".pn-editor-scrim")).to_have_count(0)
    mobile.get_by_label("ذخیره").tap()
    page.wait_for_timeout(2000)  # allow the local save queue to flush
    page.reload()
    expect(editors).to_have_text(order, timeout=15000)

    quick.get_by_text("فایل", exact=True).tap()
    expect(page.get_by_text("درس فارسی", exact=True)).to_be_visible()
    mobile.get_by_label("بازگشت", exact=True).tap()
    expect(page.locator("[data-phone-picker]")).to_have_count(0)
    page.locator("[data-pen-trigger]").tap()
    rail = page.locator(".pn-pen-rail")
    expect(rail).to_be_visible()
    rail.get_by_label("تنظیمات قلم", exact=True).tap()
    expect(page.locator(".pn-pages-sidebar.is-panel")).to_be_visible()
    mobile.get_by_label("ابزارها", exact=True).tap()
    expect(rail).to_have_count(0)
    expect(tray).to_be_visible()
    mobile.get_by_label("بازگشت", exact=True).tap()
    expect(tray).to_have_count(0)
    page.locator("[data-pen-trigger]").tap()
    expect(rail).to_be_visible()
    for width, height in [(320, 640), (768, 1024), (844, 390), (390, 844)]:
        page.set_viewport_size(dict(width=width, height=height))
        expect(mobile).to_have_count(int(width < 768))
        expect(quick).to_have_count(int(width < 768))
        assert page.locator("main").evaluate("el => el.scrollWidth <= el.clientWidth")
        if width < 768:
            assert rail.evaluate("el => el.getBoundingClientRect().bottom") <= mobile.bounding_box()["y"]

    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check(browser.new_page(base_url="http://127.0.0.1:3000", is_mobile=True, has_touch=True,
                               viewport=dict(width=390, height=800)))
        browser.close()
        print("Touch editing, saved page order and pen rail checks passed")
