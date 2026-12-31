"""Local verified-account preview only, using mocked Auth and Edge APIs."""
import os, json, time, base64
from playwright.sync_api import sync_playwright, expect
URL='http://127.0.0.1:4180/temple-management-system/'
USER={'id':'00000000-0000-4000-8000-000000000001','aud':'authenticated','role':'authenticated','email':'test@example.test','email_confirmed_at':'2026-12-29T00:00:00Z','created_at':'2026-12-29T00:00:00Z','app_metadata':{},'user_metadata':{}}
def segment(obj):
    return base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip('=')
TOKEN=segment({'alg':'HS256','typ':'JWT'})+'.'+segment({'sub':USER['id'],'role':'authenticated','exp':int(time.time())+3600})+'.synthetic'
SESSION={'access_token':TOKEN,'token_type':'bearer','expires_in':3600,'refresh_token':'test-only-refresh','user':USER}
calls=[]
profile=None
def mock(route):
    global profile
    req=route.request
    headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, PUT, OPTIONS','cache-control':'no-store'}
    if req.method=='OPTIONS':
        route.fulfill(status=204,headers=headers); return
    path=req.url.split('example.supabase.co/')[1]
    body=req.post_data_json if req.method in ('POST','PUT') and req.post_data else {}
    calls.append((path,body))
    if path.startswith('auth/v1/signup'): data={**USER,'email_confirmed_at':None}
    elif path.startswith('auth/v1/token'): data=SESSION
    elif path.startswith('auth/v1/recover'): data={}
    elif path.startswith('auth/v1/logout'): data={}
    elif path.startswith('auth/v1/user'): data=USER
    elif path.startswith('auth/v1/authorize'):
        route.fulfill(status=200,headers=headers,body='Mock Google authorization'); return
    elif path.startswith('functions/v1/'):
        fn=path.split('/')[-1]
        if fn=='verified-account':
            assert req.headers.get('authorization')=='Bearer '+TOKEN
            if body.get('action')=='create':
                assert body['fullName']=='Test Devotee' and 'role' not in body and 'member_id' not in body
                profile={'member_id':'DEV-TEST','full_name':'Test Devotee','preferred_language':'en'}
            value={'profile':profile}
        elif fn=='owner-access':
            assert req.headers.get('authorization')=='Bearer '+TOKEN and body=={'action':'status'}
            value={'owner':False,'googleSession':False,'mfaVerified':False}
        elif fn=='admin-permissions':
            assert body=={'action':'mine'}
            value={'permissions':[]}
        elif fn in ('thal','finance'):
            assert body=={'action':'summary' if fn=='thal' else 'access'}
            route.fulfill(status=403,headers=headers,content_type='application/json',body=json.dumps({'success':False,'message':'Denied','error_code':'403'}));return
        elif fn=='gallery': value={'albums':[],'photos':[],'total':0}
        elif fn=='announcements': value={'announcements':[],'total':0}
        elif fn=='live-darshan': value={'darshan':{'isLive':False}}
        else: raise AssertionError('Unexpected private function: '+fn)
        data={'success':True,'message':'OK','data':value}
    else: raise AssertionError('Unexpected request: '+path)
    route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps(data))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'],headless=True)
    context=browser.new_context(viewport={'width':390,'height':844})
    context.route('https://example.supabase.co/**',mock)
    page=context.new_page()
    page.goto(URL)
    page.get_by_role('radio',name='English',exact=True).click()
    page.locator('button').last.click()
    expect(page).to_have_url(URL+'home')
    page.get_by_role('button',name='Membership',exact=True).click()
    expect(page.get_by_role('heading',name='Devotee account')).to_be_visible()
    page.get_by_role('button',name='Create account',exact=True).click()
    page.get_by_label('Email address').fill(USER['email'])
    page.get_by_label('Password',exact=True).fill('synthetic-test-password')
    page.get_by_role('button',name='Create account',exact=True).click()
    expect(page.get_by_text('If eligible, check your email',exact=False)).to_be_visible()
    assert not any('verified-account' in path for path,_ in calls)
    page.get_by_role('button',name='Sign in',exact=True).click()
    page.get_by_role('button',name='Forgot password?',exact=True).click()
    page.get_by_role('button',name='Send email link',exact=True).click()
    expect(page.get_by_text('If eligible, check your email',exact=False)).to_be_visible()
    page.get_by_role('button',name='Sign in',exact=True).click()
    page.get_by_label('Password',exact=True).fill('synthetic-test-password')
    page.get_by_role('button',name='Sign in',exact=True).click()
    expect(page.get_by_role('heading',name='Complete your profile')).to_be_visible()
    page.get_by_label('Full name').fill('Test Devotee')
    page.get_by_role('button',name='Save',exact=True).click()
    expect(page.get_by_text('DEV-TEST',exact=True)).to_be_visible()
    expect(page.get_by_role('heading',name='Administrator security preview')).to_have_count(0)
    # A real verified session has no old PIN/editor privilege in the preview.
    page.evaluate("localStorage.setItem('ssm.member',JSON.stringify({memberId:'FAKE',role:'supreme_administrator'}))")
    for path in ['notifications','member-management','audit-log','editor-login']:
        page.goto(URL+path)
        expect(page).to_have_url(URL+'register')
        expect(page.get_by_text('DEV-TEST',exact=True)).to_be_visible()
    page.get_by_role('button',name='Logout',exact=True).click()
    expect(page.get_by_role('button',name='Sign in',exact=True)).to_be_visible()
    assert page.evaluate("localStorage.getItem('ssm.member')") is None
    assert page.evaluate("localStorage.getItem('ssm.verified.auth.v1')") is None
    # A fresh recovery link exercises PKCE exchange and requires a recovery event.
    page.get_by_role('button',name='Forgot password?',exact=True).click()
    page.get_by_label('Email address').fill(USER['email'])
    page.get_by_role('button',name='Send email link',exact=True).click()
    expect(page.get_by_text('If eligible, check your email',exact=False)).to_be_visible()
    page.goto(URL+'register?recovery=1&code=synthetic-code')
    expect(page.get_by_label('New password',exact=False)).to_be_visible()
    page.get_by_label('New password',exact=False).fill('new-synthetic-test-password')
    page.get_by_role('button',name='Save',exact=True).click()
    expect(page.get_by_text('Password updated. Please sign in again.',exact=True)).to_be_visible()
    assert any('grant_type=pkce' in path for path,_ in calls)
    assert any(path=='auth/v1/user' and body.get('password')=='new-synthetic-test-password' for path,body in calls)
    # A URL query by itself is not an authorized password recovery.
    page.goto(URL+'register?recovery=1')
    expect(page.get_by_text('This recovery link is not valid',exact=False)).to_be_visible()
    expect(page.get_by_label('New password',exact=False)).to_have_count(0)
    page.get_by_role('button',name='Sign in',exact=True).click()
    page.get_by_role('button',name='Continue with Google',exact=True).click()
    expect(page).to_have_url(__import__('re').compile(r'https://example\.supabase\.co/auth/v1/authorize.*provider=google'))
    assert any('auth/v1/recover' in path for path,_ in calls)
    print('PASS: signup requires email confirmation, reset link request, password login, verified profile creation, legacy route denial, logout, PKCE recovery, invalid recovery denial and Google OAuth redirect.')
    browser.close()
