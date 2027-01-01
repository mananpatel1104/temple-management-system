"""Synthetic browser checks for app launch and permanent creator credit."""
import os
import re
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

URL = os.getenv("TEMPLE_TEST_URL", "http://127.0.0.1:4182/temple-management-system/")
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH", "/usr/bin/chromium"), headless=True, args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    ctx.route("https://example.supabase.co/**", lambda r: r.fulfill(status=200, headers={"access-control-allow-origin":"*","access-control-allow-headers":"*"}, json={"success": True,"data":{"records":[],"total":0,"today":"2026-12-30"}}))
    page = ctx.new_page()
    page.goto(URL)
    intro = page.locator(".launch-intro")
    expect(intro).to_be_visible()
    expect(intro.get_by_text("Manan Patel", exact=True)).to_be_visible()
    expect(intro.get_by_text("Created by", exact=True)).to_be_visible()
    expect(intro.locator(".launch-intro__portrait")).to_have_attribute("src", re.compile(r"/splash/ghanshyam-animated\.webp$"))
    expect(intro.locator(".launch-intro__portrait")).to_be_visible()
    page.wait_for_function("document.querySelector('.launch-intro__portrait')?.naturalWidth === 720")
    assert intro.locator(".launch-intro__portrait").evaluate("(i)=>i.naturalHeight") == 900
    assert intro.locator(".launch-intro__scene").evaluate("(e)=>getComputedStyle(e).maskImage") == "none"
    expect(intro.locator("video")).to_have_count(0)
    page.wait_for_function("document.querySelector('.launch-intro audio')?.duration > 2")
    assert page.locator(".launch-intro audio").evaluate("(a)=>a.duration >= 2.3 && a.duration <= 2.7")
    assert intro.evaluate("(e)=>getComputedStyle(e).getPropertyValue('--intro-duration').trim()") == "3000ms"
    page.wait_for_timeout(800)
    if os.getenv("INTRO_SCREENSHOT_DIR"):
        page.screenshot(path=str(Path(os.environ["INTRO_SCREENSHOT_DIR"])/"intro-mobile.png"))
    page.wait_for_timeout(300)
    expect(intro).to_be_visible()
    expect(intro).to_have_count(0, timeout=6500)
    expect(page.get_by_role("radio", name="English", exact=True)).to_be_visible()
    page.reload()
    expect(intro).to_have_count(0)
    page.get_by_role("radio", name="English", exact=True).click()
    page.locator("button").last.click()
    expect(page).to_have_url(URL+"home")
    page.get_by_role("link", name="More", exact=True).last.click()
    expect(page.get_by_text("Manan Patel", exact=True)).to_be_visible()
    expect(page.locator("section[aria-labelledby=about-app-title] audio")).to_have_count(0)
    expect(page.locator("section[aria-labelledby=about-app-title] button")).to_have_count(0)
    page.get_by_role("button", name="Back", exact=True).click()
    expect(page).to_have_url(URL+"home")
    expect(intro).to_have_count(0)
    ctx.close()

    ctx = browser.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce")
    page = ctx.new_page()
    page.goto(URL)
    expect(page.locator(".launch-intro")).to_be_visible()
    assert page.locator(".launch-intro__scene").evaluate("(e)=>getComputedStyle(e).animationName") == "none"
    expect(page.locator(".launch-intro__portrait")).to_have_attribute("src", re.compile(r"/splash/ghanshyam-maharaj\.webp$"))
    expect(page.locator(".launch-intro audio")).to_have_count(1)
    page.wait_for_function("document.querySelector('.launch-intro audio')?.currentTime > 0.1")
    page.locator(".launch-intro__enable-motion").click()
    expect(page.locator(".launch-intro__portrait")).to_have_attribute("src", re.compile(r"/splash/ghanshyam-animated\.webp$"))
    assert page.evaluate("localStorage.getItem('ssm.intro.motion.v1')") == "animate"
    page.wait_for_function("document.querySelector('.launch-intro__portrait')?.naturalWidth === 720")
    # OS-reduced motion still disables CSS animation; the explicitly requested
    # WebP must itself change between rendered frames.
    first = page.locator(".launch-intro__portrait").screenshot()
    page.wait_for_timeout(480)
    second = page.locator(".launch-intro__portrait").screenshot()
    assert first != second
    page.locator(".launch-intro__skip").click()
    expect(page.locator(".launch-intro")).to_have_count(0)
    expect(page.get_by_role("radio", name="English", exact=True)).to_be_visible()
    ctx.close()

    ctx = browser.new_context(viewport={"width": 1280, "height": 900})
    # Explicitly simulate a browser requiring interaction for audible media.
    ctx.add_init_script("""const originalPlay = HTMLMediaElement.prototype.play;
    let clicked = false;
    document.addEventListener("click", () => { clicked = true; }, true);
    HTMLMediaElement.prototype.play = function() {
      if (!this.muted && !clicked)
        return Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError'));
      return originalPlay.call(this);
    };""")
    page = ctx.new_page()
    page.goto(URL)
    expect(page.locator(".launch-intro")).to_be_visible()
    page.wait_for_function("document.querySelector('.launch-intro__portrait')?.naturalWidth === 720")
    expect(page.locator(".launch-intro__sound")).to_be_visible()
    assert page.locator(".launch-intro audio").evaluate("(a)=>a.paused")
    page.locator(".launch-intro__sound").click()
    page.wait_for_function("document.querySelector('.launch-intro audio')?.currentTime > 0.15")
    expect(page.locator(".launch-intro--replay")).to_be_visible()
    page.wait_for_timeout(950)
    if os.getenv("INTRO_SCREENSHOT_DIR"):
        page.screenshot(path=str(Path(os.environ["INTRO_SCREENSHOT_DIR"])/"intro-desktop.png"))
    expect(page.locator(".launch-intro")).to_have_count(0, timeout=6500)
    ctx.close()

    # Slow first audio response: neither the normal visual nor the full greeting
    # should be abandoned at the former 550ms cutoff.
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    def delay_greeting(route):
        time.sleep(0.8)
        route.continue_()
    ctx.route("**/splash/ghanshyam-greeting.mp3", delay_greeting)
    page = ctx.new_page()
    page.goto(URL, wait_until="domcontentloaded")
    expect(page.locator(".launch-intro--replay")).to_be_visible(timeout=3000)
    page.wait_for_function("document.querySelector('.launch-intro audio')?.currentTime > 1.5")
    expect(page.locator(".launch-intro")).to_have_count(0, timeout=6500)
    ctx.close()

    # Missing asset cannot trap the user behind the splash.
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    ctx.route("**/splash/ghanshyam-greeting.mp3", lambda r: r.abort())
    page = ctx.new_page()
    page.goto(URL)
    expect(page.locator(".launch-intro")).to_have_count(0, timeout=6500)
    ctx.close()

    # Direct module entries / Auth redirects bypass the intro even on a fresh tab.
    ctx = browser.new_context()
    page = ctx.new_page()
    page.goto(URL+"register?recovery=1")
    expect(page.locator(".launch-intro")).to_have_count(0)
    browser.close()
print("Launch intro smoke passed: transparent animated WebP and still fallback, local audio, blocked-autoplay replay, auto-dismiss, skip, reduced motion with independent audio, slow and unavailable media, no replay on navigation/reload, permanent credits, and recovery deep link.")
