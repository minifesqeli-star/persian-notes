import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = "http://127.0.0.1:" + os.environ["TEST_PORT"] + "/"
out = Path("build/study-policy-qa")
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    for width,height in [(1366,900),(390,844)]:
        page=browser.new_page(viewport={"width":width,"height":height}, has_touch=width<500,is_mobile=width<500,reduced_motion="reduce",service_workers="block")
        page.set_default_timeout(12000)
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.route("**/*",lambda route:route.continue_() if route.request.url.startswith(root) else route.abort())
        def open_student(sid):
            page.goto(root)
            page.evaluate("({token,coach,sid})=>{sessionStorage.setItem('sampa.consult.token',token);history.replaceState({desk:coach,page:'برنامه',sid},'')}",{"token":os.environ["TEST_COACH_TOKEN"],"coach":os.environ["TEST_COACH_ID"],"sid":sid})
            page.reload()
            page.get_by_role("button",name="ابزارها",exact=True).click()
            page.locator('[data-tool="دستیار برنامه‌ساز"]').click()
            return page.get_by_role("region",name="دستیار داخلی برنامه")
        region=open_student(os.environ["TEST_FRESH_ID" if width==1366 else "TEST_FRESH_MOBILE_ID"])
        region.get_by_role("button",name="ابتدا پارت‌بندی را تعیین کن").click()
        page.locator('input[name="n"]').fill("4")
        page.locator('input[name="minutes"]').fill("60")
        page.get_by_role("button",name="ساخت پارت‌ها",exact=True).click()
        page.get_by_role("button",name="ابزارها",exact=True).click()
        page.locator('[data-tool="دستیار برنامه‌ساز"]').click()
        region=page.get_by_role("region",name="دستیار داخلی برنامه")
        assert region.get_by_role("button",name="ساخت پیش‌نویس پیشنهادی").is_disabled()
        region.get_by_label("محدوده پیشنهاد").select_option("week")
        region.get_by_label("سطح دانش‌آموز").select_option("weak")
        region.get_by_label("مبحث یا عنوان آزمون").fill("مبحث نمونه")
        region.get_by_label("دقیقه آموزش/مرور").fill("60")
        region.get_by_label("تعداد تست موجود در مبحث (تأیید مشاور)").fill("45")
        region.get_by_role("button",name="ساخت پیش‌نویس پیشنهادی").click()
        region.get_by_text("پیش‌نمایش",exact=False).first.wait_for()
        assert region.get_by_role("button",name="اعمال به پیش‌نویس برنامه").is_visible()
        page.screenshot(path=str(out / f"fresh-week-{width}.png"))
        region.get_by_role("button",name="رد پیشنهاد").click()
        # Existing draft begins today: one-part then one-day review and explicit draft apply.
        region=open_student(os.environ["TEST_LEGACY_ID"])
        region.get_by_label("محدوده پیشنهاد").select_option("part")
        region.get_by_label("سطح دانش‌آموز").select_option("weak")
        region.get_by_label("مبحث یا عنوان آزمون").fill("مبحث نمونه")
        region.get_by_label("تعداد تست موجود در مبحث (تأیید مشاور)").fill("45")
        region.get_by_role("button",name="ساخت پیش‌نویس پیشنهادی").click()
        region.get_by_text("پیش‌نمایش",exact=False).first.wait_for()
        page.screenshot(path=str(out / f"existing-part-{width}.png"))
        region.get_by_role("button",name="رد پیشنهاد").click()
        region.get_by_label("محدوده پیشنهاد").select_option("day")
        region.get_by_label("دقیقه آموزش/مرور").fill("60")
        region.get_by_role("button",name="ساخت پیش‌نویس پیشنهادی").click()
        region.get_by_text("پیش‌نمایش",exact=False).first.wait_for()
        page.screenshot(path=str(out / f"existing-day-{width}.png"))
        # Only one viewport writes after explicit apply, preserving second scenario fixture.
        if width==390:
            with page.expect_response(lambda r:r.url.endswith("/plan") and r.request.method=="POST") as saved:
                region.get_by_role("button",name="اعمال به پیش‌نویس برنامه").click()
            assert saved.value.status==200
        else:
            region.get_by_role("button",name="رد پیشنهاد").click()
        if width==1366:
            region=open_student(os.environ["TEST_HISTORY_ID"])
            region.get_by_label("سطح دانش‌آموز").select_option("weak")
            region.get_by_label("مبحث یا عنوان آزمون").fill("مبحث سابقه")
            region.get_by_label("تعداد تست موجود در مبحث (تأیید مشاور)").fill("15")
            region.get_by_text("منبع و مهلت (اختیاری)",exact=True).click()
            region.get_by_label("منبع یا ویرایش مورد تأیید مشاور").fill("کتاب مشاور")
            region.get_by_role("button",name="ساخت پیش‌نویس پیشنهادی").click()
            region.get_by_text("پیش‌نمایش",exact=False).first.wait_for()
            region.get_by_text("شواهد پرونده و منبع برنامه",exact=True).click()
            region.get_by_text("گزارش صریح کار ناتمام",exact=False).wait_for()
            page.screenshot(path=str(out / "history-evidence.png"))
            region.get_by_role("button",name="رد پیشنهاد").click()
            region.get_by_label("شناسه کتاب کنکور ۱۴۰۶ (موقت)").select_option("experimental:10:110216")
            region.get_by_label("تطابق این مبحث و چاپ را تایید می‌کنم",exact=False).check()
            region.get_by_role("button",name="ساخت پیش‌نویس پیشنهادی").click()
            region.get_by_text("پیش‌نمایش",exact=False).first.wait_for()
            page.screenshot(path=str(out / "approved-provisional-scope.png"))
            region.get_by_role("button",name="رد پیشنهاد").click()
        assert not errors,errors
        page.close()
    browser.close()
    print("Real coach UI: blank setup and weekly plus existing part/day scopes, desktop and mobile, preview then draft only")
