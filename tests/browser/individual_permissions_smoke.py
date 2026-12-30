"""Mocked browser test for dedicated owner dashboard and delegate privacy."""
import os, json, time, base64
from playwright.sync_api import sync_playwright, expect
URL='http://127.0.0.1:4180/temple-management-system/'
def user(id,name):
    return {'id':id,'aud':'authenticated','role':'authenticated','email':name+'@example.test','email_confirmed_at':'2026-12-30T00:00:00Z','created_at':'2026-12-30T00:00:00Z','app_metadata':{},'user_metadata':{}}
OWNER=user('00000000-0000-4000-8000-000000000001','owner')
DELEGATE=user('00000000-0000-4000-8000-000000000002','devotee')
def segment(obj):
    return base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip('=')
def session(u,aal):
    token=segment({'alg':'HS256','typ':'JWT'})+'.'+segment({'sub':u['id'],'role':'authenticated','exp':int(time.time())+3600,'aal':aal})+'.synthetic'
    return {'access_token':token,'token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'refresh_token':'synthetic-'+u['id'],'user':u}
OWNER_SESSION=session(OWNER,'aal2')
DELEGATE_SESSION=session(DELEGATE,'aal1')
catalog=['thal.view','thal.manage','finance.manage','gallery.upload','gallery.manage','gallery.approve','yuva_sabha.view','yuva_sabha.manage','ladies_sabha.manage','calendar.manage','library.manage','announcements.manage','daily_darshan.manage']
grants=set()
history=[]
calls=[]
def mock(route):
    req=route.request
    headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, OPTIONS','cache-control':'no-store'}
    if req.method=='OPTIONS':
        route.fulfill(status=204,headers=headers);return
    path=req.url.split('example.supabase.co/')[1]
    body=req.post_data_json if req.method=='POST' and req.post_data else {}
    owner=req.headers.get('authorization')=='Bearer '+OWNER_SESSION['access_token']
    calls.append((path,body,owner))
    status=200
    if path=='auth/v1/user': data={**(OWNER if owner else DELEGATE),'factors':[]}
    elif path.startswith('auth/v1/logout'): data={}
    elif path.startswith('functions/v1/'):
        fn=path.split('/')[-1]
        if fn=='verified-account': value={'profile':{'member_id':'DEV-OWNER' if owner else 'DEV-TEST','full_name':'Test Owner' if owner else 'Test Devotee','preferred_language':'en'}}
        elif fn=='owner-access': value={'accessGranted':owner} if body.get('action')=='check' else {'owner':owner,'googleSession':owner,'mfaVerified':owner}
        elif fn=='admin-permissions':
            action=body['action']
            if action=='mine': value={'permissions':[] if owner else sorted(grants)}
            elif not owner:
                route.fulfill(status=403,headers=headers,content_type='application/json',body=json.dumps({'success':False,'message':'Denied','error_code':'403'}));return
            elif action=='directory':
                found=body.get('search','').lower() in 'test devotee dev-test'
                value={'members':[{'member_id':'DEV-TEST','full_name':'Test Devotee','account_status':'active','permissions':sorted(grants)}] if found else [],'total':int(found),'catalog':catalog}
            elif action=='set':
                assert body['memberId']=='DEV-TEST' and body['permission'] in catalog and 'actor' not in body
                p=body['permission'];enabled=body['enabled'];changed=(p in grants)!=enabled
                if enabled: grants.add(p)
                else: grants.discard(p)
                if changed: history.insert(0,{'change_id':len(history)+1,'actor_member_id':'DEV-OWNER','target_member_id':'DEV-TEST','permission_key':p,'action':'grant' if enabled else 'revoke','changed_at':'2026-12-30T08:00:00Z'})
                value={'changed':changed,'enabled':enabled}
            elif action=='history': value={'entries':history,'total':len(history)}
            else: raise AssertionError(body)
        elif fn in ('thal','finance'):
            assert body=={'action':'summary' if fn=='thal' else 'access'}
            route.fulfill(status=403,headers=headers,content_type='application/json',body=json.dumps({'success':False,'message':'Denied','error_code':'403'}));return
        elif fn=='gallery': value={'albums':[],'photos':[],'total':0}
        elif fn=='announcements': value={'announcements':[],'total':0}
        elif fn=='live-darshan': value={'darshan':{'isLive':False}}
        else: raise AssertionError(path)
        data={'success':True,'message':'OK','data':value}
    else: raise AssertionError(path)
    route.fulfill(status=status,headers=headers,content_type='application/json',body=json.dumps(data))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'],headless=True)
    def open_for(s,viewport):
        context=browser.new_context(viewport=viewport)
        context.route('https://example.supabase.co/**',mock)
        page=context.new_page()
        page.goto(URL)
        page.get_by_role('radio',name='English',exact=True).click()
        page.locator('button').last.click()
        expect(page).to_have_url(URL+'home')
        page.evaluate('(s)=>localStorage.setItem("ssm.verified.auth.v1",JSON.stringify(s))',s)
        page.goto(URL+'register')
        return context,page
    owner_ctx,page=open_for(OWNER_SESSION,{'width':1280,'height':900})
    page.get_by_role('link',name='Open administration').click()
    expect(page).to_have_url(URL+'administrator')
    expect(page.get_by_role('heading',name='Temple administration')).to_be_visible()
    page.get_by_role('link',name='Members & permissions',exact=True).click()
    expect(page).to_have_url(URL+'administrator/permissions')
    page.get_by_role('button',name='Test Devotee',exact=False).click()
    finance=page.get_by_role('checkbox',name='Finance — view and manage cash records')
    expect(finance).not_to_be_checked()
    if os.getenv('ADMIN_SCREENSHOT_DIR'):
        page.screenshot(path=os.path.join(os.environ['ADMIN_SCREENSHOT_DIR'],'permissions-desktop.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    expect(finance).to_be_visible()
    if os.getenv('ADMIN_SCREENSHOT_DIR'):
        page.screenshot(path=os.path.join(os.environ['ADMIN_SCREENSHOT_DIR'],'permissions-mobile.png'),full_page=True)
    page.set_viewport_size({'width':1280,'height':900})
    page.once('dialog',lambda dialog:dialog.accept())
    finance.click()
    expect(page.get_by_text('Permission saved and history recorded.')).to_be_visible()
    expect(finance).to_be_checked()
    assert 'finance.manage' in grants
    # Ordinary user can see only own grants; direct admin URL denied.
    devotee_ctx,devotee=open_for(DELEGATE_SESSION,{'width':390,'height':844})
    expect(devotee.get_by_role('heading',name='Your assigned permissions')).to_be_visible()
    expect(devotee.get_by_text('Finance — view and manage cash records',exact=True)).to_be_visible()
    expect(devotee.get_by_role('link',name='Open administration')).to_have_count(0)
    devotee.goto(URL+'administrator')
    expect(devotee.get_by_role('alert')).to_contain_text('Administrator access requires')
    expect(devotee.get_by_role('button',name='Test Devotee',exact=False)).to_have_count(0)
    page.once('dialog',lambda dialog:dialog.accept())
    finance.click()
    expect(finance).not_to_be_checked()
    page.get_by_role('button',name='Permission history').click()
    expect(page.get_by_text('Revoked · Finance — view and manage cash records')).to_be_visible()
    expect(page.get_by_text('Granted · Finance — view and manage cash records')).to_be_visible()
    devotee.goto(URL+'register')
    expect(devotee.get_by_role('heading',name='Your assigned permissions')).to_have_count(0)
    # Offline event removes permission history from the visible UI.
    page.evaluate("window.dispatchEvent(new Event('offline'))")
    expect(page.get_by_text('Administration requires an internet connection.')).to_be_visible()
    expect(page.get_by_text('Revoked · Finance — view and manage cash records')).to_have_count(0)
    devotee_ctx.close();owner_ctx.close();browser.close()
print('PASS: owner directory, grant/revoke, audit history, ordinary account denied, own grant summary and offline clearing.')
