"""Focused wizard checks. Run against npm run dev -w client with Python Playwright and Chromium."""
import io
import shutil
import wave

from playwright.sync_api import expect, sync_playwright


SOURCE = "این متن برای امتحان درس زیست شناسی و تنظیم جزوه است."
BASE = "http://localhost:5173"


def sample_audio():
    data = io.BytesIO()
    with wave.open(data, "wb") as stream:
        stream.setparams((1, 2, 16000, 0, "NONE", ""))
        stream.writeframes(bytes(160000))
    return {"name": "lesson.wav", "mimeType": "audio/wav", "buffer": data.getvalue()}


def check_design(page):
    presets = page.locator(".luna-layout:visible .luna-preset")
    expect(presets).to_have_count(6)
    for index in [0, 1, 2, 4, 5, 3]:
        presets.nth(index).click()
        expect(presets.nth(index)).to_have_attribute("aria-pressed", "true")

    def field(name):
        return page.get_by_label(name, exact=True).filter(visible=True)

    for size in ["A5", "Letter", "A4", "سفارشی"]:
        page.get_by_role("button", name=size, exact=True).click()
    field("عرض (میلی‌متر)").fill("160")
    field("ارتفاع (میلی‌متر)").fill("220")
    page.get_by_role("button", name="افقی").click()
    page.get_by_text("حاشیه‌ها (میلی‌متر)", exact=True).filter(visible=True).click()
    confirm = page.get_by_role("button", name="تأیید و تولید پیش‌نویس")
    field("بالا").fill("999")
    expect(confirm).to_be_disabled()
    for i, key in enumerate(["بالا", "پایین", "راست", "چپ"]):
        field(key).fill(str(11 + i))
    page.get_by_text("ستون‌ها (خواندن راست‌به‌چپ)").filter(visible=True).click()
    page.get_by_role("button", name="۳ ستون").click()
    field("فاصلهٔ ستون (میلی‌متر)").fill("4")
    field("خط جداکنندهٔ ستون‌ها").check()
    page.get_by_text("سربرگ، پابرگ و شمارهٔ صفحه").filter(visible=True).click()
    for key in ["سربرگ", "پابرگ"]:
        field(key + " فعال باشد").check()
        field("متن " + key).fill(key + " تست")
    page.get_by_role("combobox", name="قالب رقم").select_option("latin")
    page.get_by_role("combobox", name="جای شماره").select_option("end")
    expect(confirm).to_be_enabled()
    page.set_viewport_size({"width": 390, "height": 844})
    page.locator(".luna-inspect:visible").tap()
    dialog = page.get_by_role("dialog")
    expect(dialog.locator(".pn-sheet-preview")).to_be_visible()
    expect(dialog.locator('[style*="grid-template-columns: repeat(3"] > div')).to_have_count(3)
    dialog.get_by_label("بستن").tap()
    for width in [320, 390, 768, 1024, 1440]:
        page.set_viewport_size({"width": width, "height": 880})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.locator("main").evaluate("el => el.scrollWidth <= el.clientWidth")
        assert page.locator(".luna-studio").evaluate("el => el.scrollWidth <= el.clientWidth")


def check_wizard(page):
    requests = []

    def fixture(route):
        url = route.request.url
        if "/ai/notes/generate" in url:
            requests.append(route.request.post_data_json)
            return route.fulfill(status=400, json={"message": "تلاش دوباره"})
        if "/ai/voice/estimate" in url:
            return route.fulfill(json=dict(
                billing=dict(planName="آزمایشی", monthlyRemaining=90, monthlyLimit=100, coinBalance=70),
                totalTokens=120, totalUsd=0.01, totalCoinsNeeded=3, quotaPercent=10,
                projectedQuotaPercent=11, canAfford=True, steps=[],
            ))
        if "capabilities" in url:
            return route.fulfill(status=503, json={})
        return route.fulfill(json=dict(
            user=dict(_id="1", name="Test", email="test@example.org"),
            subjects=[dict(_id="2", name="زیست")], tags=[], templates=[], settings={},
            notes=[], groups=[], items=[], products=[], ownedProducts=[], owned=[], categories=[],
        ))

    def click(label):
        page.get_by_text(label, exact=True).filter(visible=True).first.click()

    def generate():
        with page.expect_response("**/api/ai/notes/generate"):
            click("تأیید و تولید پیش‌نویس")
        expect(page.get_by_role("button", name="تأیید و تولید پیش‌نویس")).to_be_enabled()

    page.set_default_timeout(20000)
    page.add_init_script("localStorage.setItem('pn_token','fixture')")
    page.route(BASE + "/api/**", fixture)
    page.goto(BASE + "/ai-notes")
    expect(page.locator(".luna-modes:visible button").first).to_have_attribute("aria-pressed", "true")
    page.locator(".luna-import input").set_input_files(
        dict(name="lesson.txt", mimeType="text/plain", buffer=SOURCE.encode()))
    expect(page.locator("textarea:visible").first).to_have_value(SOURCE)
    page.locator("input[placeholder*=فیزیولوژی]").fill("زیست")
    page.locator("select:visible").first.select_option("2")
    click("خلاصه مرور سریع")
    click("ادامه: طراحی و ظاهر")
    check_design(page)
    click("بازگشت به متن")
    expect(page.locator("textarea:visible").first).to_have_value(SOURCE)
    expect(page.locator("select:visible").first).to_have_value("2")
    click("ادامه: طراحی و ظاهر")
    generate()
    generate()
    assert requests[0] == requests[1]
    assert requests[0]["title"] == "زیست" and requests[0]["noteType"] == "summary"
    design = requests[0]["noteDesign"]
    assert design["preset"] == "exam"
    layout = design["layout"]
    assert layout["size"] == dict(preset="custom", widthMm=160, heightMm=220)
    assert layout["orientation"] == "landscape"
    assert layout["margins"] == dict(top=11, bottom=12, right=13, left=14)
    assert layout["columns"] == dict(count=3, gapMm=4, separator=True)
    assert layout["pageNumbers"] == dict(enabled=True, position="end", format="latin")
    assert layout["header"]["text"] == "سربرگ تست" and layout["footer"]["text"] == "پابرگ تست"

    click("بازگشت به متن")
    click("از صدا")
    expect(page.locator(".luna-cost summary")).to_contain_text("۳ کوین")
    page.locator("input[accept*=audio]").first.set_input_files(sample_audio())
    page.locator("input[type=range]:visible").first.fill("1")
    click("نگه‌داشتن بازه")
    click("جزوهٔ امتحانی")
    click("ادامه و بازبینی متن")
    click("متن ویراسته‌شده")
    page.locator("textarea:visible").first.fill("این متن از تب غیرفعال نباید برای تولید ارسال شود.")
    click("متن اولیه")
    page.locator("textarea:visible").first.fill(SOURCE)
    click("طراحی و ظاهر جزوه")
    check_design(page)
    generate()
    assert requests[2]["noteType"] == "exam"
    assert requests[2]["noteDesign"] == design and requests[2]["text"] == SOURCE
    page.get_by_title("بارگذاری و برش صدا").filter(visible=True).click()
    expect(page.locator("input[type=range]:visible").last).to_have_value("4")

    page.reload()
    click("از صدا")
    click("ضبط صدا")
    page.wait_for_timeout(1300)  # Record enough synthetic audio for decoding.
    click("توقف ضبط")
    expect(page.locator("input[type=range]:visible").first).to_be_visible()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=shutil.which("chromium"),
            args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
        )
        check_wizard(browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True))
        browser.close()
        print("AI note wizard checks passed")
