"""Owner preview browser smoke with synthetic Auth/Edge API responses (no real secrets)."""
import os, json, time, base64
from playwright.sync_api import sync_playwright, expect
URL='http://127.0.0.1:4180/temple-management-system/'
USER={'id':'00000000-0000-4000-8000-000000000001','aud':'authenticated','role':'authenticated','email':'owner@example.test','email_confirmed_at':'2026-12-29T00:00:00Z','created_at':'2026-12-29T00:00:00Z','app_metadata':{'provider':'google'},'user_metadata':{}}
def segment(obj):
    return base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip('=')
def token(aal):
    return segment({'alg':'HS256','typ':'JWT'})+'.'+segment({'sub':USER['id'],'role':'authenticated','exp':int(time.time())+3600,'aal':aal,'amr':[{'method':'oauth'}]+([{'method':'totp'}] if aal=='aal2' else [])})+'.synthetic'
AAL1,AAL2=token('aal1'),token('aal2')
factors=[]
calls=[]
def session(tok):
    return {'access_token':tok,'token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'refresh_token':'synthetic-refresh','user':dict(USER,factors=factors)}
def mock(route):
    req=route.request
    headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, PUT, DELETE, OPTIONS','cache-control':'no-store'}
    if req.method=='OPTIONS':
        route.fulfill(status=204,headers=headers); return
    path=req.url.split('example.supabase.co/')[1]
    body=req.post_data_json if req.method in ('POST','PUT') and req.post_data else {}
    bearer=req.headers.get('authorization')
    verified=bearer=='Bearer '+AAL2
    calls.append((path,body,verified))
    status=200
    if path=='auth/v1/user': data=dict(USER,factors=factors)
    elif path.startswith('auth/v1/logout'): data={}
    elif path=='auth/v1/factors':
        factor={'id':'factor-'+str(len(factors)+1),'status':'unverified','factor_type':'totp','friendly_name':'Test device'}
        factors.append(factor)
        data={'id':factor['id'],'type':'totp','totp':{'qr_code':'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"></svg>','secret':'SYNTHETIC-NOT-A-REAL-KEY','uri':'otpauth://totp/test?secret=synthetic'}}
    elif '/challenge' in path: data={'id':'challenge-1','type':'totp','expires_at':int(time.time())+60}
    elif '/verify' in path:
        if body.get('code')!='123456':
            status=400; data={'code':400,'msg':'Invalid code'}
        else:
            chosen=path.split('/')[-2]
            next(f for f in factors if f['id']==chosen)['status']='verified'
            data=session(AAL2)
    elif path.startswith('functions/v1/'):
        fn=path.split('/')[-1]
        if fn=='verified-account': value={'profile':{'member_id':'DEV-TEST','full_name':'Test Owner','preferred_language':'en'}}
        elif fn=='owner-access':
            if body.get('action')=='status': value={'owner':True,'googleSession':True,'mfaVerified':verified}
            elif body.get('action')=='check':
                assert verified, 'Protected request was attempted with AAL1'
                value={'accessGranted':True}
            else: raise AssertionError(body)
        elif fn=='admin-permissions':
            assert body=={'action':'mine'}
            value={'permissions':[]}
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
    context=browser.new_context(viewport={'width':390,'height':844})
    context.route('https://example.supabase.co/**',mock)
    page=context.new_page()
    page.goto(URL)
    page.get_by_role('radio',name='English',exact=True).click()
    page.locator('button').last.click()
    expect(page).to_have_url(URL+'home')
    page.evaluate('(s)=>localStorage.setItem("ssm.verified.auth.v1",JSON.stringify(s))',session(AAL1))
    page.goto(URL+'register')
    expect(page.get_by_role('heading',name='Administrator security preview')).to_be_visible()
    expect(page.get_by_role('button',name='Check administrator access')).to_have_count(0)
    page.get_by_role('button',name='Set up authenticator').click()
    expect(page.get_by_alt_text('Authenticator setup QR code')).to_be_visible()
    page.get_by_label('Six-digit authenticator code').fill('000000')
    page.get_by_role('button',name='Verify authenticator').click()
    expect(page.get_by_role('alert')).to_be_visible()
    expect(page.get_by_role('button',name='Check administrator access')).to_have_count(0)
    page.get_by_label('Six-digit authenticator code').fill('123456')
    page.get_by_role('button',name='Verify authenticator').click()
    expect(page.get_by_role('button',name='Check administrator access')).to_be_visible()
    expect(page.get_by_alt_text('Authenticator setup QR code')).to_have_count(0)
    page.get_by_role('button',name='Check administrator access').click()
    expect(page.get_by_text('The server confirmed your owner access.')).to_be_visible()
    expect(page.get_by_role('button',name='Add backup authenticator')).to_be_visible()
    page.get_by_role('button',name='Logout',exact=True).click()
    expect(page.get_by_role('heading',name='Administrator security preview')).to_have_count(0)
    browser.close()
print('PASS: owner preview requires simulated MFA, rejects invalid code, checks server authorization with AAL2, offers backup, clears panel on logout.')
