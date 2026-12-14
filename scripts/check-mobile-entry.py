"""Public mobile journey. Run via Playwright against the local dev or built client.
Email delivery, OTP proof and account creation are simulated. No live credentials.
"""
import os
import shutil
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


BASE = "http://localhost:" + os.environ.get("PORT", "5173")


def check(page):
    errors, proofs, registrations = [], [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.set_default_timeout(7000)
    verify = True
    fail_delivery = False

    def serve(route):
        path = urlparse(route.request.url).path
        if not route.request.url.startswith(BASE + "/"):
            return route.abort()
        if path == "/api/auth/features":
            if verify is None:
                return route.fulfill(status=503, json=dict(error="تعویق آزمایشی"))
            return route.fulfill(json=dict(emailVerification=verify, googleClientId=None))
        if path == "/api/auth/email/start" and fail_delivery:
            return route.fulfill(status=503, json=dict(error="ارسال آزمایشی ناموفق بود"))
        if path in ["/api/auth/email/start", "/api/auth/password/forgot"]:
            return route.fulfill(json=dict(ok=True))
        if path == "/api/auth/email/confirm":
            proofs.append(route.request.post_data_json["code"])
            return route.fulfill(json=dict(emailProof="test"))
        if path == "/api/auth/register":
            registrations.append(route.request.post_data_json)
            return route.fulfill(status=400, json=dict(message="خطای آزمایشی"))
        if path.startswith("/api/"):
            return route.fulfill(json={})
        return route.continue_()

    page.route("**/*", serve)
    locate = page.locator
    submit = locate("button[type=submit]")
    otp = locate('input[autocomplete=one-time-code]')

    def resize(width, height):
        page.set_viewport_size(dict(width=width, height=height))

    def fits(selector):
        assert locate(selector).evaluate("e => e.scrollWidth <= e.clientWidth + 1"), selector
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    def snapshot(name):
        if os.environ.get("SCREENSHOTS"):
            page.wait_for_timeout(240)
            page.screenshot(path="/tmp/pn-entry-" + name + ".png")

    def hint(field):
        expect(field).to_be_empty()
        expect(field).to_have_css("text-align", "right")
        assert field.evaluate("e => getComputedStyle(e, '::placeholder').textAlign === 'right'")

    page.goto(BASE + "/")
    expect(locate(".pn-phone-hero")).to_be_visible(timeout=20000)
    page.evaluate("document.fonts.ready")
    intro = locate(".pn-hero .pn-intro")
    copy = intro.text_content()
    expect(intro.locator("h1")).to_have_text("بنویس، مرتب کن، راحت پیدا کن.")
    for w in [320, 360, 390, 430, 600, 767, 768, 1366]:
        resize(w, 720)
        expect(locate(".pn-phone-hero")).to_have_count(int(w < 768))
        fits(".pn-landing-v2")
        assert intro.text_content() == copy
        expect(locate(".pn-scene-stage .pn-sheet")).to_have_count(3)
        if w < 768:
            for part in [".pn-toolbar", ".pn-ai-card", ".pn-export-chips", ".pn-hero-noti"]:
                box = locate(".pn-scene " + part).bounding_box()
                assert box["x"] >= 0 and box["x"] + box["width"] <= w, (w, part, box)
            assert locate(".pn-scene .pn-tool-btn").evaluate_all("""buttons => buttons.every(b =>
              b.querySelector('svg').getBoundingClientRect().width <= b.getBoundingClientRect().width + 1
            )""")
            for link in locate(".pn-intro-links a").all():
                assert link.bounding_box()["height"] >= 44
    resize(390, 844)
    expect(locate(".pn-phone-hero")).to_be_visible()
    stage = locate(".pn-scene-stage")
    expect(stage).to_have_css("transform-style", "preserve-3d")
    expect(stage).to_have_css("animation-name", "pn-desk-tilt")
    expect(locate(".pn-scene .pn-ai-card")).to_have_css("animation-name", "pnFloat")
    page.emulate_media(reduced_motion="reduce")
    assert stage.evaluate("e => parseFloat(getComputedStyle(e).animationDuration) < .001")
    page.emulate_media(reduced_motion="no-preference")
    snapshot("hero")
    locate(".pn-intro-links a").last.tap()
    expect(locate("#workspace")).to_be_in_viewport()
    for tab in ["ai", "collab", "export", "write"]:
        button = locate("#pn-tab-" + tab)
        button.tap()
        expect(button).to_have_attribute("aria-selected", "true")
        if tab == "ai":
            locate("#workspace .pn-demo-btn--primary").tap()
            expect(locate("#workspace .pn-ai-highlight")).to_contain_text("به سراسر بدن")
            locate("#workspace .pn-panel-reset").tap()
            expect(locate("#workspace .pn-ai-highlight")).not_to_contain_text("به سراسر بدن")
    for i in [1, 2, 0]:
        locate(".pn-lab-choices button").nth(i).tap()
        expect(locate(".pn-lab-card:visible")).to_have_count(1)
        expect(locate(".pn-lab-card").nth(i)).to_be_visible()
    locate("#faq summary").first.tap()
    expect(locate("#faq details[open]").first).to_be_visible()
    assert abs(locate("header").bounding_box()["y"]) < 1
    locate('header a[href="/signup"]').tap()
    name = locate("#auth-name")
    email = locate("#auth-email")
    username = locate("#auth-username")
    password = locate("#auth-password")
    expect(name).to_be_visible()
    expect(locate('label[for="auth-name"]')).to_be_visible()
    expect(name).not_to_be_focused()
    expect(username).to_have_count(0)
    submit.tap()
    expect(name).to_be_focused()
    expect(name).to_have_attribute("aria-invalid", "true")
    hint(name)
    name.fill("کاربر تست")
    locate(".pn-add-username").tap()
    expect(username).to_be_focused()
    hint(username)
    username.fill("SARA_1")
    name.press("Enter")
    expect(username).to_be_focused()
    username.press("Enter")
    expect(email).to_be_visible()
    hint(email)
    expect(otp).to_be_disabled()
    expect(locate("[inputmode=numeric]")).to_have_count(6)
    snapshot("email")
    email.fill("test@example.com")
    expect(email).to_have_css("direction", "ltr")
    fail_delivery = True
    submit.tap()
    expect(page.get_by_text("ارسال آزمایشی ناموفق بود")).to_be_visible()
    expect(password).to_have_count(0)
    expect(otp).to_be_disabled()
    fail_delivery = False
    submit.tap()
    expect(otp).to_be_focused()
    expect(locate(".pn-code-email")).to_have_text("test@example.com")
    page.get_by_text("تغییر ایمیل", exact=True).tap()
    expect(email).to_be_focused()
    submit.tap()
    expect(otp).to_be_focused()
    resize(320, 568)
    fits(".pn-phone-auth")
    snapshot("code")
    expect(submit).to_be_in_viewport(ratio=1)
    locate('[inputmode=numeric]').last.fill("۴")
    expect(password).to_have_count(0)
    assert not proofs
    otp.fill("۱۲۳۴۵۶")
    expect(password).to_be_visible()
    assert proofs == ["123456"]
    fits(".pn-phone-auth")
    snapshot("password")
    expect(submit).to_be_in_viewport(ratio=1)
    hint(password)
    hint(locate("#auth-confirm"))
    password.fill("Test-sample9")
    password.press("Enter")
    confirm = locate("#auth-confirm")
    expect(confirm).to_be_focused()
    confirm.fill("Test-sample9")
    submit.tap()
    expect(locate("#auth-consent-err")).to_be_visible()
    assert not registrations
    page.get_by_text('قوانین و شرایط استفاده', exact=True).tap()
    expect(locate("#auth-marketing")).not_to_be_checked()
    submit.tap()
    expect(locate("form [role=alert]").first).to_be_visible()
    assert len(registrations) == 1 and registrations[0].get("username") == "sara_1"
    locate(".pn-auth-steps button").first.tap()
    expect(username).to_have_value("sara_1")

    # A missing capability response must never be treated as an explicit opt-out.
    for width in [390, 1366]:
        verify = None
        resize(width, 840)
        page.goto(BASE + "/signup")
        name.fill("کاربر تست")
        submit.tap()
        expect(submit).to_have_text("تلاش دوباره")
        email.fill("test@example.com")
        verify = True
        submit.tap()
        expect(otp).to_be_disabled()
        expect(submit).to_have_text("دریافت کد")
        expect(password).to_have_count(0)
        fail_delivery = True
        submit.tap()
        expect(page.get_by_text("ارسال آزمایشی ناموفق بود")).to_be_visible()
        expect(password).to_have_count(0)
        fail_delivery = False
        submit.tap()
        expect(otp).to_be_focused()
        snapshot("verify-" + str(width))
        otp.fill("۶۵۴۳۲۱")
        expect(password).to_be_visible()
        assert proofs[-1] == "654321"

    # With mail disabled the optional username and code must never block signup.
    verify = False
    resize(390, 844)
    page.goto(BASE + "/")
    locate(".pn-intro-links a").first.tap()
    name.fill("کاربر تست")
    name.press("Enter")
    email.fill("test@example.com")
    submit.tap()
    expect(password).to_be_visible()
    expect(otp).to_have_count(0)
    snapshot("password-lg")
    page.get_by_role("button", name="ورود", exact=True).tap()
    expect(password).to_have_attribute("autocomplete", "current-password")
    for w in [320, 375, 430, 600, 767, 768, 1366, 390]:
        resize(w, 740)
        expect(locate(".pn-phone-auth")).to_have_count(int(w < 768))
        fits(".pn-phone-auth" if w < 768 else ".pn-auth-v2")
        if w < 768:
            assert email.evaluate("e => parseFloat(getComputedStyle(e).fontSize)") >= 16
            assert submit.bounding_box()["height"] >= 44
    email.fill("")
    hint(email)
    hint(password)
    email.fill("test@example.com")
    email.press("Enter")
    expect(password).to_be_focused()
    password.fill("example")
    page.evaluate("document.documentElement.style.setProperty('--pn-visible-height', '285px')")
    expect(password).to_be_in_viewport()
    page.wait_for_function("""() => {
      const field = document.getElementById('auth-password').getBoundingClientRect();
      return field.top >= 0 && field.bottom <= 285;
    }""")
    snapshot("keyboard")
    fits(".pn-phone-auth")
    page.evaluate("document.documentElement.style.removeProperty('--pn-visible-height')")
    locate("button[aria-controls=auth-password]").tap()
    expect(password).to_have_attribute("type", "text")
    page.get_by_text("فراموشی رمز عبور؟").tap()
    expect(locate("#auth-reset-email")).to_have_value("test@example.com")
    expect(otp).to_have_count(0)
    submit.tap()
    expect(otp).to_be_focused()
    snapshot("reset")
    page.evaluate("""() => {
        const data = new DataTransfer();
        data.setData("text/plain", "١٢٣ ٤٥٦");
        document.activeElement.dispatchEvent(new ClipboardEvent("paste",
            {clipboardData:data, bubbles:true, cancelable:true}));
    }""")
    submit.tap()
    expect(locate("#auth-reset-password")).to_be_visible()
    hint(locate("#auth-reset-password"))
    page.get_by_text("بازگشت به ورود", exact=True).tap()
    expect(password).to_have_value("")
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check(browser.new_page(is_mobile=True, has_touch=True, viewport=dict(width=390, height=844)))
        browser.close()
        print("Mobile landing, signup, login and password recovery passed")
