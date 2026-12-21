"""Run only from economy.browser.ts against its local, disposable replica set."""
import os
from playwright.sync_api import sync_playwright


def verify(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height},
                            service_workers="block")
    page.set_default_timeout(8500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    q = page.locator
    try:
        page.goto("http://127.0.0.1:" + os.environ["TEST_PORT"] + "/#/login")
        q('input[type=email]').fill("economy@example.org")
        q('input[type=password]').fill(os.environ["TEST_PASSWORD"])
        q('#auth-form [type=submit]').click()
        q('.body main').wait_for()
        if q('.mobile-tabs:visible button').filter(has_text='بیشتر').count():
            q('.mobile-tabs:visible button').filter(has_text='بیشتر').click()
        page.get_by_role('button', name='اقتصاد سمپا', exact=True).first.click()
        q('.ecoHead').wait_for()
        page.evaluate("document.fonts.ready")

        def tab(name):
            if q('.ecoPicker:visible').count():
                q('.ecoPicker select').select_option(label=name)
            else:
                q('.ecoTabs button').filter(has_text=name).click()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')

        def capture(tag):
            folder = os.environ.get('TEST_SCREENSHOTS')
            if folder:
                page.screenshot(path=f"{folder}/eco{width}{tag}.png")

        tab("نرخ‌نامه")
        capture("rates")
        q('.ecoContent .ecoLine button').first.click()
        q('dialog select[name=unit]').select_option('item')
        q('dialog input[name=rule]').fill('پذیرش کار نهایی')
        q('dialog input[name=exclusion]').fill('خروجی یکتا')
        q('dialog input[name=effective]').fill("2027-01-01T10:30")
        q('dialog input[name=reason]').fill('آزمون رابط کاربری')
        page.wait_for_timeout(340)
        assert q('dialog .ecoForm').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
        capture("drawer")
        q('dialog .primary:visible').click()
        q('dialog .ecoConfirm').wait_for()
        q('dialog .ecoConfirm .primary').click()
        q('dialog').wait_for(state='detached')
        q('.ecoContent summary').filter(has_text='آزمون رابط کاربری').first.wait_for()
        tab("خزانه")
        assert not q('.ecoContent button:visible').count()
        tab("شبیه‌ساز")
        q(".ecoContent button.primary").click()
        page.get_by_text("نتیجهٔ شبیه‌سازی").wait_for()
        capture("simulation")
        tab("حسابرسی")
        q('.ecoContent button').filter(has_text='اجرای تطبیق').click()
        q('dialog input[name=reason]').fill('بررسی آزمایشی')
        q('dialog .primary:visible').click()
        q('dialog .ecoConfirm .primary').click()
        page.get_by_text('تطبیق موفق').first.wait_for()
        assert not errors, errors
        print("Browser passed", width)
    except Exception:
        print(errors, page.locator("body").inner_text()[-450:])
        if os.environ.get('TEST_SCREENSHOTS'):
            page.screenshot(path=os.environ['TEST_SCREENSHOTS']+f'/eco{width}error.png')
        raise
    finally:
        page.close()


with sync_playwright() as pw:
    with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH')) as browser:
        for viewport in [(390, 844), (820, 1112), (1360, 895)]:
            verify(browser, *viewport)
