"""Mobile purchase with an interrupted first payment, run by payment.browser.ts."""
import os
from playwright.sync_api import sync_playwright, expect


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True,
                            is_mobile=True, reduced_motion="reduce", service_workers="block")
    page.set_default_timeout(10000)
    root = "http://127.0.0.1:" + os.environ["TEST_PORT"] + "/"
    bank = "https://gateway.zibal.ir/start/"
    errors, origins = [], []
    offline = False
    page.on("pageerror", lambda error: errors.append(str(error)))

    def route_request(route):
        url = route.request.url
        if url.startswith(root):
            if offline:
                route.abort()
            else:
                route.continue_()
        elif url.startswith(bank):
            origins.append(route.request.headers.get("referer"))
            route.fulfill(status=200, body="Local bank", content_type="text/html")
        else:
            route.abort()

    page.context.route("**/*", route_request)
    page.goto(root)
    q = page.locator
    q(".sp-plan-actions button").click()
    q(".sp-co-submit").last.click()

    def login():
        q("#av-login-email").fill("checkout@example.org")
        q("#av-login-password").fill(os.environ["TEST_PASSWORD"])
        q(".av-form[data-form=login] [type=submit]").click()

    login()
    total = q(".payTotal strong")
    assert "۱٬۷۹۰٬۰۰۰" in total.inner_text()
    pay = q(".payConfirm button.primary")
    assert pay.is_disabled()
    q(".payConfirm input").check()
    assert pay.is_enabled()
    q(".payFields input").fill("SALE")
    assert pay.is_disabled()
    for attempt in range(2):
        assert "۱٬۴۳۲٬۰۰۰" in total.inner_text()
        assert q(".payFields input").input_value() == "SALE"
        assert not q(".payConfirm input").is_checked()
        q(".payConfirm input").check()
        if attempt == 0:
            page.get_by_role("button", name="دریافت لینک مستقیم").click()
            recovery = q(".paymentRecovery")
            recovery.wait_for()
            target = recovery.locator("input").input_value()
            assert target.startswith(bank)
            offline = True
            with page.context.expect_page() as opened:
                recovery.get_by_role("link", name="باز کردن درگاه").click()
            popup = opened.value
            popup.wait_for_url(target)
            assert popup.locator("body").inner_text() == "Local bank"
            popup.close()
            offline = False
        else:
            pay.click()
            page.wait_for_url(bank + "**")
        if not attempt:
            # Age the original link beyond five minutes without a definitive
            # bank result, and reload the real app as a returning buyer.
            page.evaluate("fetch('/mock-expire')")
            page.reload()
            q(".payOffers").wait_for()
            q(".payPending").wait_for(state="hidden")
            assert "تعیین تکلیف" not in q(".moneyPage").inner_text()
            assert "منقضی" in q(".receipt").first.inner_text()
            assert not q(".payCart").count()
            os.makedirs("build/retry-qa",exist_ok=True)
            page.screenshot(path="build/retry-qa/expired-reset.png",full_page=True)
            q(".payOffers button").filter(has_text="همراه آزمون").click()
            q(".payFields input").fill("SALE")
            expect(total).to_contain_text("۱٬۴۳۲٬۰۰۰")
            page.screenshot(path="build/retry-qa/new-checkout.png",full_page=True)
        else:
            page.goto(root + "mock-return")
    q(".receipt button").first.wait_for()
    assert "873411" in q(".moneyPage").inner_text()
    assert "15966442233312" in q(".moneyPage").inner_text()
    assert not page.evaluate('sessionStorage.getItem("sampa.paymentDraft")')
    assert not q(".payCart").count()
    with page.expect_download() as downloaded:
        q(".receipt button").first.click()
    assert downloaded.value.path().read_bytes().startswith(b"%PDF")
    # A bank may return the user in a new tab without session storage.
    page.evaluate("sessionStorage.clear()")
    page.goto(root + "mock-return")
    login()
    q(".receipt button").first.wait_for()
    assert "873411" in q(".moneyPage").inner_text()
    assert "15966442233312" in q(".moneyPage").inner_text()
    assert origins == [root, root]
    assert not errors, errors
    browser.close()
    print("Mobile checkout, five-minute expiry without bank result, retry and invoice passed")
