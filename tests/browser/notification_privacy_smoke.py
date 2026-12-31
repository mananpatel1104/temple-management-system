"""Optional Chromium smoke test against an isolated production build.

Build with VITE_SUPABASE_URL=https://example.supabase.co, VITE_SUPABASE_ANON_KEY=test-only
and VITE_BASE_PATH=/temple-management-system/. Serve via vite preview on 4180 with
the same base path. Requires Python playwright and Chromium, never uses live data.
"""
import json
import os
from playwright.sync_api import sync_playwright, expect

URL = "http://127.0.0.1:4180/temple-management-system/"
TITLE = "Synthetic private notification 987654"
PASSPHRASE = "synthetic only offline passphrase"

def route_api(route):
    req = route.request
    headers = {"access-control-allow-origin": "*", "access-control-allow-headers": "*",
               "access-control-allow-methods": "POST, OPTIONS", "cache-control": "no-store"}
    if req.method == "OPTIONS":
        route.fulfill(status=204, headers=headers)
        return
    body = req.post_data_json or {}
    fn = req.url.rsplit("/", 1)[-1]
    if fn == "notifications" and body.get("action") == "list":
        assert body.get("notificationCredential") == "a" * 64
        data = {"notifications": [{"notification_id": "synthetic-id", "title": TITLE,
                "reference_type": "announcement", "reference_id": "synthetic-announcement",
                "is_read": False, "created_at": "2026-12-29T00:00:00Z"}], "total": 1, "unread_count": 1}
    elif fn == "announcements":
        data = {"announcements": [], "total": 0}
    elif fn == "gallery":
        data = {"albums": [], "total": 0}
    else:
        data = {}
    route.fulfill(status=200, headers=headers, content_type="application/json",
                  body=json.dumps({"success": True, "message": "OK", "data": data}))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH", "/usr/bin/chromium"),
                                 args=["--no-sandbox"], headless=True)
    context = browser.new_context()
    context.route("https://example.supabase.co/functions/v1/**", route_api)
    page = context.new_page()
    page.goto(URL)
    page.evaluate("""async () => {
      localStorage.setItem('ssm.language','en');
      localStorage.setItem('ssm.language.confirmed','1');
      localStorage.setItem('ssm.member',JSON.stringify({
        memberId:'DEV-TEST',fullName:'Synthetic member',mobileNumber:null,
        preferredLanguage:'en',role:'devotee',registrationDate:'2026-12-29',
        notificationCredential:'a'.repeat(64)
      }));
      const old=await caches.open('notifications-metadata-cache-v1');
      await old.put('/old', new Response('synthetic old plaintext'));
    }""")
    page.goto(URL + "notifications")
    expect(page.get_by_text(TITLE, exact=True)).to_be_visible(timeout=20000)
    page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=20000)
    assert not page.evaluate("caches.has('notifications-metadata-cache-v1')")
    page.get_by_label("Offline passphrase", exact=True).fill(PASSPHRASE)
    page.get_by_label("Confirm offline passphrase", exact=True).fill(PASSPHRASE)
    page.get_by_role("button", name="Save encrypted offline copy").click()
    expect(page.get_by_text("Encrypted copy saved.")).to_be_visible(timeout=15000)
    envelope = page.evaluate("localStorage.getItem('ssm.notifications.vault.v1')")
    assert envelope and TITLE not in envelope and PASSPHRASE not in envelope
    context.set_offline(True)
    page.reload(wait_until="domcontentloaded")
    expect(page.get_by_text("Unlock offline notifications", exact=True).first).to_be_visible(timeout=20000)
    expect(page.get_by_text(TITLE, exact=True)).to_have_count(0)
    page.get_by_label("Offline passphrase", exact=True).fill("wrong synthetic passphrase")
    page.get_by_role("button", name="Unlock offline notifications").click()
    expect(page.get_by_text("Unable to save or unlock the copy.", exact=False)).to_be_visible(timeout=15000)
    expect(page.get_by_text(TITLE, exact=True)).to_have_count(0)
    page.get_by_label("Offline passphrase", exact=True).fill(PASSPHRASE)
    page.get_by_role("button", name="Unlock offline notifications").click()
    expect(page.get_by_text(TITLE, exact=True)).to_be_visible(timeout=15000)
    expect(page.get_by_role("button", name=TITLE)).to_be_disabled()
    page.get_by_role("button", name="Lock offline notifications").click()
    expect(page.get_by_text(TITLE, exact=True)).to_have_count(0)
    page.get_by_role("button", name="Delete offline copy").click()
    assert page.evaluate("localStorage.getItem('ssm.notifications.vault.v1')") is None
    expect(page.get_by_text("No unexpired offline copy is saved.", exact=False)).to_be_visible()
    # Save again, then exercise the actual logout UI offline. The
    # expired/other member scope cannot reuse the old snapshot even if
    # ciphertext was copied elsewhere (covered by the unit tests).
    context.set_offline(False)
    expect(page.get_by_text(TITLE, exact=True)).to_be_visible(timeout=20000)
    page.get_by_label("Offline passphrase", exact=True).fill(PASSPHRASE)
    page.get_by_label("Confirm offline passphrase", exact=True).fill(PASSPHRASE)
    page.get_by_role("button", name="Save encrypted offline copy").click()
    expect(page.get_by_text("Encrypted copy saved.")).to_be_visible(timeout=15000)
    context.set_offline(True)
    page.goto(URL + "more", wait_until="domcontentloaded")
    page.get_by_role("button", name="Logout", exact=True).click()
    expect(page).to_have_url(URL + "home", timeout=15000)
    expect(page.get_by_role("button", name="Membership", exact=True)).to_be_visible(timeout=15000)
    assert page.evaluate("localStorage.getItem('ssm.notifications.vault.v1')") is None
    assert page.evaluate("localStorage.getItem('ssm.member')") is None
    print("PASS: chromium online save, legacy purge, offline reload, wrong passphrase rejection, correct unlock, read-only, lock, delete and logout.")
    browser.close()
