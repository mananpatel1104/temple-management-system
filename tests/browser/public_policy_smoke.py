"""Read public policy documents on a built Pages-base app; no live backend."""
import os
from playwright.sync_api import sync_playwright, expect

URL = os.getenv('TEMPLE_TEST_URL', 'http://127.0.0.1:4185/temple-management-system/')
EMAIL = 'laxminarayantempleheranj@gmail.com'

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH', '/usr/bin/chromium'), args=['--no-sandbox'])
    # Legal pages must be readable, even without JavaScript or a session.
    context = browser.new_context(java_script_enabled=False, viewport={'width': 390, 'height': 844})
    page = context.new_page()
    for path, title in [('privacy-policy.html', 'Privacy Policy'), ('terms-of-service.html', 'Terms of Service')]:
        response = page.goto(URL + path)
        assert response and response.status == 200
        expect(page.get_by_role('heading', name=title, exact=True)).to_be_visible()
        expect(page.locator('#gu')).to_be_visible()
        expect(page.locator('#hi')).to_be_visible()
        expect(page.locator('a[href="mailto:' + EMAIL + '"]').first).to_be_visible()
    page.goto(URL)
    expect(page.get_by_role('link', name='Privacy Policy', exact=True)).to_have_attribute('href', '/temple-management-system/privacy-policy.html')
    context.close()

    context = browser.new_context(viewport={'width': 390, 'height': 844})
    # Prevent any real network traffic; the frontend uses an intentionally fake Supabase URL.
    context.route('https://**/*', lambda route: route.abort())
    page = context.new_page()
    page.goto(URL)
    page.get_by_role('radio', name='English', exact=True).click(timeout=15000)
    page.get_by_role('button', name='Continue', exact=True).click()
    expect(page).to_have_url(URL + 'home')
    expect(page.get_by_role('link', name='Privacy Policy', exact=True)).to_be_visible()
    # Wait for the production service worker so that navigation is actually controlled.
    page.evaluate('navigator.serviceWorker.ready')
    page.wait_for_function('!!navigator.serviceWorker.controller')
    page.get_by_role('link', name='Privacy Policy', exact=True).click()
    expect(page).to_have_url(URL + 'privacy-policy.html')
    expect(page.get_by_role('heading', name='Privacy Policy', exact=True)).to_be_visible()
    # Legal pages are public static files in the shell precache, not the SPA fallback.
    context.set_offline(True)
    page.goto(URL + 'terms-of-service.html')
    expect(page.get_by_role('heading', name='Terms of Service', exact=True)).to_be_visible()
    context.set_offline(False)
    page.goto(URL + 'register')
    expect(page.get_by_role('link', name='Privacy Policy', exact=True)).to_be_visible()
    page.goto(URL + 'more')
    expect(page.get_by_role('link', name='Privacy Policy', exact=True)).to_be_visible()
    expect(page.get_by_role('link', name=EMAIL, exact=True)).to_be_visible()
    print('PASS: static policies without JavaScript, signed-out app links, Pages subpath, controlling service worker, offline policy navigation, account and More.')
    browser.close()
