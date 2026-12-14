"""Playwright on a local test instance with offline AI and test registration.
Run with BASE_URL=http://localhost:5173 python scripts/check-design-roundtrip.py.
"""
import os
import secrets
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

BASE = os.getenv('BASE_URL', 'http://localhost:5173')
assert urlparse(BASE).hostname in ('localhost', '127.0.0.1')
LESSON = ('فتوسنتز فرایندی است که در گیاهان سبز انجام می‌شود. در این فرایند نور خورشید به انرژی شیمیایی تبدیل می‌شود.\n\n'
          'کلروفیل رنگدانه سبز گیاهان است. برگ‌ها با جذب نور خورشید آب و کربن دی‌اکسید را به قند و اکسیژن تبدیل می‌کنند.\n\n'
          'نکته مهم: در مرحله نوری، انرژی خورشید در مولکول‌های حامل انرژی ذخیره می‌شود. در مرحله بعد، گیاه از این انرژی برای تولید قند استفاده می‌کند.\n\n') * 5


def snapshot(page, selector):
    sheets = page.locator(selector)
    sheets.first.locator('.ProseMirror').wait_for()
    page.evaluate('document.fonts.ready')
    return sheets.evaluate_all("""sheets => sheets.map(sheet => {
        const pm = sheet.querySelector('.ProseMirror'), style = getComputedStyle(pm);
        const box = sheet.querySelector('.pn-editor-wrap');
        if (box.scrollWidth > box.clientWidth + 2 || box.scrollHeight > box.clientHeight + 2)
            throw Error('Overflow');
        return [sheet.offsetWidth, sheet.offsetHeight, style.fontFamily, style.fontSize,
                style.lineHeight, pm.textContent];
    })""")


def exercise(browser, width):
    page = browser.new_page(base_url=BASE, viewport={'width': width, 'height': 910})
    data = dict(name='Design QA', email=secrets.token_hex(8) + '@example.org',
                password=secrets.token_urlsafe(24) + '1Aa')
    assert page.request.post('/api/auth/register', data=data).status == 201
    page.goto('/login')
    for field in ('email', 'password'):
        page.locator(f'input[type={field}]').first.fill(data[field])
    page.locator('button[type=submit]').first.click()
    page.wait_for_url('**/')
    page.goto('/ai-notes')

    def click(text):
        page.get_by_text(text, exact=True).filter(visible=True).first.click()

    page.locator('textarea:visible').first.fill(LESSON)
    click('ادامه: طراحی و ظاهر')
    click('A5')
    click('امتحانی')
    if width < 768:
        click('افقی')
    click('تأیید و تولید پیش‌نویس')
    page.wait_for_function("""() => [...document.querySelectorAll('button')]
        .some(b => b.innerText.trim() === 'ذخیرهٔ جزوه' && !b.disabled && b.offsetWidth)""")
    before = snapshot(page, '.pn-ai-sheet:visible')
    assert len(before) > 1
    assert before[0][:2] == ([794, 559] if width < 768 else [559, 794])
    click('ذخیرهٔ جزوه')
    click('باز کردن در ویرایشگر')
    page.wait_for_url('**/editor/*')
    for reload in (False, True):
        if reload:
            page.reload()
        assert snapshot(page, '.document-pages > .page-paper') == before
    print(width, len(before), 'sheets verified')
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
    for viewport in (1366, 390):
        exercise(browser, viewport)
    browser.close()
