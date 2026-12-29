"""Guest and protected-route smoke test against a synthetic backend, no live Supabase."""
import os, json
from playwright.sync_api import sync_playwright, expect
URL='http://127.0.0.1:4180/temple-management-system/'
requests=[]
def mock(route):
    req=route.request
    headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, OPTIONS','cache-control':'no-store'}
    if req.method=='OPTIONS':
        route.fulfill(status=204,headers=headers); return
    body=req.post_data_json or {}
    fn=req.url.rsplit('/',1)[-1]
    requests.append((fn,body.get('action')))
    data={}
    if fn=='gallery': data={'albums':[],'photos':[],'total':0}
    elif fn=='announcements': data={'announcements':[],'total':0}
    elif fn=='live-darshan': data={'darshan':{'isLive':True,'streamUrl':'https://example.invalid/darshan','updatedAt':None}, 'katha':{'isLive':True,'streamUrl':'https://example.invalid/private-katha','title':'Synthetic private title','speakerName':None,'kathaDate':None,'kathaTime':None,'updatedAt':None}}
    route.fulfill(status=200, headers=headers, content_type='application/json',body=json.dumps({'success':True,'message':'OK','data':data}))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'],headless=True)
    context=browser.new_context(viewport={'width':390,'height':844})
    context.route('https://example.supabase.co/functions/v1/**',mock)
    page=context.new_page()
    page.goto(URL)
    page.get_by_role('radio',name='English',exact=True).click()
    page.locator('button').last.click()
    expect(page).to_have_url(URL+'home')
    expect(page.get_by_role('heading',name='Jay Swaminarayan',exact=True)).to_be_visible()
    assert page.evaluate("localStorage.getItem('ssm.member')") is None
    expect(page.get_by_role('button',name='Membership',exact=True)).to_be_visible()
    expect(page.get_by_role('heading',name="Today's Thal",exact=True)).to_have_count(0)
    page.get_by_role('link',name='Announcements',exact=True).click()
    expect(page).to_have_url(URL+'announcements')
    page.get_by_role('link',name='Gallery',exact=True).click()
    expect(page).to_have_url(URL+'gallery')
    page.get_by_role('link',name='Library',exact=True).click()
    expect(page).to_have_url(URL+'library')
    page.goto(URL+'live-darshan')
    expect(page.get_by_text('Synthetic private title',exact=True)).to_have_count(0)
    expect(page.get_by_text('Legacy Katha recordings are being reviewed for privacy.',exact=False)).to_be_visible()
    assert ('live-darshan','listArchive') not in requests
    for path in ['notifications','member-management','audit-log','editor-login']:
        page.goto(URL+path)
        expect(page).to_have_url(URL+'register')
        page.get_by_role('button',name='Continue as guest',exact=True).click()
        expect(page).to_have_url(URL+'home')
    assert not any(fn in ['notifications','member-management','audit-log','auth-register','auth-login'] for fn,_ in requests)
    # Local member role is not a trusted editor session.
    page.evaluate("""localStorage.setItem('ssm.member',JSON.stringify({memberId:'FAKE',fullName:'Synthetic user',role:'supreme_administrator',preferredLanguage:'en',registrationDate:'2026-12-29',mobileNumber:null}))""")
    page.goto(URL+'member-management')
    expect(page).to_have_url(URL+'home')
    page.goto(URL+'more')
    expect(page.get_by_role('button',name='Member Management',exact=True)).to_have_count(0)
    page.get_by_role('button',name='Logout',exact=True).click()
    expect(page).to_have_url(URL+'home')
    assert page.evaluate("localStorage.getItem('ssm.member')") is None
    print('PASS: real guest onboarding, all five tabs, guest notifications/admin route protection, private Katha not rendered/requested, forged role denied and logout to guest homepage.')
    browser.close()
