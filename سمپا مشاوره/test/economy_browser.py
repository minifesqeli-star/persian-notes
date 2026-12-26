"""Run only from economy.browser.ts against its local, disposable replica set."""
import os
from playwright.sync_api import sync_playwright


def verify(browser, width, height, coach=False):
    page = browser.new_page(viewport={"width": width, "height": height},
                            has_touch=width <= 820, service_workers="block")
    page.set_default_timeout(8500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    q = page.locator
    try:
        page.goto("http://127.0.0.1:" + os.environ["TEST_PORT"] + "/#/login")
        q('#av-login-email').fill("mentor@example.org" if coach else "economy@example.org")
        q('#av-login-password').fill(os.environ["TEST_PASSWORD"])
        q('.av-form[data-form=login] [type=submit]').click()
        q('.body main' if coach else '.adminTabs').wait_for()
        if q('.mobile-tabs:visible button').filter(has_text='بیشتر').count():
            q('.mobile-tabs:visible button').filter(has_text='بیشتر').click()
        target = q('.adminTabs') if not coach else q('.mobile-tabs:visible, .body aside:visible')
        target.get_by_role('button',name="امور مالی",exact=True).first.click()
        base = os.environ.get('TEST_BASE') == '1'
        # Wait for the account snapshot before inspecting computed disclosure styles.
        if os.environ.get('TEST_DONUT') == '1':
            q('.scmMarket').wait_for()
        elif not base:
            q('.scmNone').filter(has_text='راه‌اندازی نشده').wait_for()
        q('.finIncome').wait_for()
        assert q('.finReload:visible').count() == 1
        assert not q('.adminHero:visible').count()
        assert q('.finIncome summary').evaluate("e => getComputedStyle(e, '::after').content === 'none'")
        assert not q('.finOrder').count()
        assert not page.get_by_role("button", name="اقتصاد سمپا").count()
        page.evaluate("document.fonts.ready")

        def tab(name):
            q('.finMenuButton').click()
            q('dialog .finTools').get_by_role("button",name=name,exact=True).click()
            q('.finTool h3').first.wait_for()
            assert q('.finTool h3').first.inner_text()==name
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')

        def capture(tag):
            folder = os.environ.get('TEST_SCREENSHOTS')
            if folder:
                page.wait_for_timeout(280)
                page.screenshot(path=f"{folder}/eco{width}{tag}.png")

        role = 'coach' if coach else 'manager'
        if os.environ.get("TEST_DONUT") == "1":
            q('.scmGraph polyline').wait_for()
            q('.scmMini svg').wait_for()
            preview = q('.scmMini svg').bounding_box()
            assert abs(preview['width'] - preview['height']) < 1
            assert not q('.scmChart').is_visible()
            assert not q('.finIncome .finBreak').is_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
            assert '۱٬۲۵۰٫۳۷۵' in q('.scmUnit').inner_text()
            assert ('۲۴۷٫۵' if coach else '۸۵') in q('.scmHolding .finValue').inner_text()
            capture(role+'market')
            q('.finIncome summary').click()
            q('.finIncome .finBreak').wait_for()
            q('.finIncome summary').press('Enter')
            q('.scmTrendHead select').select_option('7')
            assert q('.scmTrendHead select').input_value() == '7'
            q('.scmGraph input').press("ArrowLeft")
            assert 'تومان' in q('.scmAxis').inner_text()
            q('.scmBlock summary').click()
            q('.scmChart').wait_for()
            q('.scmBlock').evaluate('(e)=>e.scrollIntoView({block:"center",behavior:"instant"})')
            capture(role+'donut')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
            assert q('.scmRing circle[stroke-dasharray]').count() == (2 if coach else 5)
            # The first arc spans the upper right quadrant for both test accounts.
            chart = q('.scmRing svg').bounding_box()
            x = chart['x'] + chart['width'] * .79
            y = chart['y'] + chart['height'] * .21
            if width <= 820:
                page.touchscreen.tap(x, y)
            else:
                page.mouse.click(x, y)
            first = q('.scmLegend .scmEntry').first
            q('.scmLegend .scmEntry[aria-pressed=true]').wait_for()
            assert first.get_attribute('aria-pressed') == 'true'
            first.press('Enter')
            q('.scmCenter').get_by_text('۱٬۰۰۰',exact=True).wait_for()
            if coach:
                assert '۲۴۷٫۵' in q('.scmLegend').inner_text()
                assert 'نیلوفر' not in q('.scmBlock').inner_text()
                assert not q('.scmMore').count()
                q('.scmLegend button').first.click()
                assert '۲۴۷٫۵' in q('.scmCenter').inner_text()
            else:
                q('.scmMore').click()
                page.get_by_role('searchbox', name='جست‌وجوی عضو').fill("آریا")
                capture('members')
                assert q('.scmDirectory .scmEntry').count()==1
                q('.scmDirectory .scmEntry').click()
                assert '۴۶' in q('.scmCenter').inner_text()
            q('.scmBlock select').select_option("recent")
            q('.scmCenter').get_by_text('۲۵۰',exact=True).wait_for()
            q('.scmBlock select').select_option("earlier")
            q('.scmCenter').get_by_text('۷۵۰',exact=True).wait_for()
            q('.scmBlock select').select_option("")
            q('.scmCenter').get_by_text('۱٬۰۰۰',exact=True).wait_for()
            assert not errors,errors
            q('.scmBlock summary').press("Enter")
            assert not q('.scmChart').is_visible()
            if width == 390:
                tab("کیف پول" if coach else "خزانه")
                q('.ecoLead').wait_for()
                assert q('.finHub button[aria-label^="به‌روزرسانی"]').count() == 1
                assert q('.scmAmount small').evaluate("e => getComputedStyle(e).display === 'inline'")
                capture(role+'coinTool')
                assert not q('.ecoChart').is_visible()
                q('.ecoContent summary').filter(has_text='تاریخچهٔ قیمت و پشتوانه').click()
                q('.ecoChart svg').wait_for()
                q('.finTop nav').get_by_text('خلاصه',exact=True).click()
            q('.finQueue').click()
            assert not q('.scmInput').count()
            assert q('.finOrder').count() == 1
            q('.finMethods button').first.click()
            q('.scmInput').wait_for()
            q('.finTop nav').get_by_text('خلاصه',exact=True).click()
            q('.scmHolding button').click()
            assert not q('.finOrder').count()
            field = q('.scmInput input')
            field.fill('۲٫۵')
            assert '۳٬۱۲۵' in q('.scmResult output').inner_text()
            capture(role+'settlement')
            if coach and width == 390:
                page.context.set_offline(True)
                q('#scmHelp').get_by_text('نرخ زنده', exact=False).wait_for()
                assert q('.scmProceed button').is_disabled()
                page.context.set_offline(False)
                q('.scmProceed button:enabled').wait_for()
                assert field.input_value() == '۲٫۵'
            field.fill('۰٫۱۲۳۴۵۶۷')
            assert q('.scmProceed button').is_disabled()
            field.fill('۱۰۰۰')
            assert 'بیشتر' in q('#scmHelp').inner_text()
            assert q('.scmProceed button').is_disabled()
            q('.scmFraction button').last.click()
            assert field.input_value() == ('247.5' if coach else '85')
            field.fill('٢٫٥')
            q('.scmProceed button').click()
            q('dialog .scmConfirm').wait_for()
            assert '۳٬۱۲۵' in q('dialog .scmConfirm').inner_text()
            assert not q('dialog .scmReason input').is_visible()
            capture(role+'review')
            q('.scmReason summary').click()
            q('.scmReason input').fill("تسویهٔ آزمایشی")
            if coach and width==1360:
                q('.scmConfirm input[type=checkbox]').check()
                q('.scmConfirm button[type=submit]').click()
                q('.scmSettle [role=status]').wait_for()
                q('.scmSettle .finTitle').get_by_text('۲۴۵ SCM',exact=True).wait_for()
            else:
                page.keyboard.press('Escape')
            assert not errors,errors
            print("SCM passed",role,width,flush=True)
            return
        if not base:
            q('.finMenuButton').wait_for()
        q('.scmNone').wait_for()
        assert q('.scmNone').count() == 1
        assert not q('.scmMarket').count()
        assert not q('.scmBlock').count()
        assert ('فعال نیست' if base else 'راه‌اندازی نشده') in q('.scmNone').inner_text()
        capture(role)
        if q('.finMenuButton').count():
            q('.finMenuButton').click()
            q('dialog .finTools').wait_for()
            capture(role+'menu')
            page.keyboard.press('Escape')
            q('dialog').wait_for(state="detached")
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        q('.finQueue').click()
        assert q('.finOrder').count() == 1
        capture(role+'queue')
        if not coach:
            q('.finOrder').click()
            q('.taskPage input[name=receipt]').wait_for()
            assert 'تاریخ درخواست تسویه' in q('.taskPage').inner_text()
            q('.taskPage .taskHeading button').click()
            assert q('.finOrder').count() == 1
            with page.expect_download() as download:
                q('.finTitle button').filter(has_text="CSV").click()
            assert download.value.suggested_filename == "sampa-finance.csv"
            with open(download.value.path(),encoding='utf-8-sig') as file:
                rows = file.read().splitlines()
            assert len(rows) == 2 and 'آریا صادقی' in rows[1]
        q('.finTop nav').get_by_text('تراکنش‌ها',exact=True).click()
        assert not q('.finFilters select').count()
        q('.finFilterToggle').click()
        q('.finFilters select').last.select_option("30")
        q('.finFilterToggle').click()
        assert q('.finFilterToggle').get_attribute('data-set') == 'true'
        q('.finCaption button').click()
        q('input[type=search]:visible').fill("نیلوفر")
        assert q('.finOrder').count() == 1
        if coach:
            q('.finOrder').click()
            q('dialog .finBreak').wait_for()
            capture(role+'details')
            assert q('dialog button.primary').evaluate('e => e.offsetHeight >= 44 && getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)"')
            if width==1360:
                q('dialog').get_by_role('button',name="درخواست تسویه").click()
                q('.finSuccess').wait_for()
            else:
                page.keyboard.press("Escape")
            q('dialog').wait_for(state="detached")
            if base:
                assert not q('.finMenuButton').count()
            else:
                tab("کیف پول")
                assert 'هنوز راه‌اندازی نشده' in q('.ecoContent').inner_text()
                q('.finMenuButton').click()
                assert not q('dialog .finTools').get_by_text('حسابرسی').count()
            assert not errors, errors
            print("Coach passed",width,flush=True)
            return
        tab("فروش و هزینه‌ها")
        q('.finOffice').wait_for()
        if base:
            tab("شبیه‌ساز")
            q(".ecoContent button.primary").click()
            page.get_by_text("نتیجهٔ شبیه‌سازی").wait_for()
            assert not errors, errors
            print("Browser passed", width, flush=True)
            return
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
            verify(browser, *viewport, coach=True)
