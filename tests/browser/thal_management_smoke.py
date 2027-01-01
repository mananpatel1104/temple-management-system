"""Synthetic API browser smoke. No real people, numbers or credentials."""
import os,json,time,base64,calendar,datetime
from playwright.sync_api import sync_playwright,expect
URL='http://127.0.0.1:4180/temple-management-system/'
TODAY=datetime.date(2026,12,30)
def session(suffix,name,aal):
    uid='00000000-0000-4000-8000-00000000000'+suffix
    user={'id':uid,'aud':'authenticated','role':'authenticated','email':name+'@example.test','email_confirmed_at':'2026-12-30T00:00:00Z','created_at':'2026-12-30T00:00:00Z','app_metadata':{},'user_metadata':{}}
    def seg(value):return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')
    tok=seg({'alg':'HS256','typ':'JWT'})+'.'+seg({'sub':uid,'role':'authenticated','exp':int(time.time())+3600,'aal':aal})+'.synthetic'
    return {'access_token':tok,'token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'refresh_token':'synthetic-'+uid,'user':user}
OWNER=session('1','owner','aal2');FAMILY=session('2','family','aal1');ORDINARY=session('3','ordinary','aal1');VOLUNTEER=session('4','volunteer','aal1')
families={};slots={};overrides={};links=[];history=[]
def mock(route):
    req=route.request
    headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, OPTIONS','cache-control':'no-store'}
    if req.method=='OPTIONS':route.fulfill(status=204,headers=headers);return
    path=req.url.split('example.supabase.co/')[1]
    body=req.post_data_json if req.method=='POST' and req.post_data else {}
    bearer=req.headers.get('authorization')
    owner=bearer=='Bearer '+OWNER['access_token']
    participant=bearer=='Bearer '+FAMILY['access_token'] and bool(links)
    volunteer=bearer=='Bearer '+VOLUNTEER['access_token']
    if path=='auth/v1/user':data={**(OWNER if owner else FAMILY if bearer=='Bearer '+FAMILY['access_token'] else ORDINARY)['user'],'factors':[]}
    elif path.startswith('auth/v1/logout'):data={}
    elif path.startswith('functions/v1/'):
        fn=path.split('/')[-1]
        if fn=='verified-account':value={'profile':{'member_id':'DEV-OWNER' if owner else 'DEV-FAMILY','full_name':'Test Owner' if owner else 'Test Devotee','preferred_language':'en'}}
        elif fn=='owner-access':value={'owner':owner,'googleSession':owner,'mfaVerified':owner}
        elif fn=='admin-permissions':
            assert body=={'action':'mine'}
            value={'permissions':[]}
        elif fn=='thal':
            if not (owner or participant or volunteer):
                route.fulfill(status=403,headers=headers,content_type='application/json',body=json.dumps({'success':False,'message':'Denied','error_code':'403'}));return
            action=body['action']
            def day(d):
                f=families.get(slots.get(d.day))
                a={'family_id':f['family_id'],'name':f['family_name'],'display_name':f.get('display_name'),'contact':f['contact_name'],'mobile':f['mobile'],'alternate_mobile':f['alternate_mobile']} if f else None
                mine=bool(f and d>=TODAY and participant and any(l['family_id']==f['family_id'] for l in links))
                return {'date':d.isoformat(),'assigned':a if d>=TODAY else None,'planned':a if d<TODAY and d.year==TODAY.year and d.month==TODAY.month else None,
                  'morning_replacement':overrides.get((d.isoformat(),'morning')),'evening_replacement':overrides.get((d.isoformat(),'evening')),
                  'my_turn':mine,'can_replace':d>=TODAY and (owner or mine)}
            if action in ('read','summary'):
                value={'today':TODAY.isoformat(),'previous':day(TODAY-datetime.timedelta(days=1)),
                       'current':day(TODAY),'next':day(TODAY+datetime.timedelta(days=1))}
                if action=='read':
                    m=datetime.date.fromisoformat(body.get('month','2026-12-01'))
                    value.update({'month':m.isoformat(),'can_manage':owner,'is_owner':owner,'fresh_owner':owner,
                      'days':[day(m.replace(day=d)) for d in range(1,calendar.monthrange(m.year,m.month)[1]+1)]})
                    if owner:value.update({'families':list(families.values()),'slots':[{'day':d,'family_id':slots.get(d)} for d in range(1,32)],'links':links})
            elif action=='history':
                assert owner;value={'entries':history,'total':len(history)}
            elif action in ('family_save','assignment','link','unlink','replacement','clear_replacement','record_yesterday'):
                if action=='family_save':
                    assert owner
                    fid=body.get('familyId') or '00000000-0000-4000-8000-'+str(len(families)+10).zfill(12)
                    families[fid]={'family_id':fid,'family_name':body['familyName'],'display_name':body.get('displayName'),'contact_name':body['contactName'],'mobile':body['mobile'],'alternate_mobile':body['alternateMobile'] or None,'active':body['active'],'effective_from':TODAY.isoformat()}
                elif action=='assignment':
                    assert owner and 1<=body['day']<=31
                    slots[body['day']]=body['familyId']
                elif action=='link':
                    assert owner;links.append({'family_id':body['familyId'],'member_id':body['memberId'],'full_name':'Test Devotee'})
                elif action=='unlink':
                    assert owner;links[:]=[l for l in links if not(l['family_id']==body['familyId'] and l['member_id']==body['memberId'])]
                elif action in ('replacement','record_yesterday'):
                    if not owner:assert day(datetime.date.fromisoformat(body['date']))['my_turn']
                    for meal in (['morning','evening'] if body['offering']=='both' else [body['offering']]):
                        overrides[(body['date'],meal)]={'name':body['name'],'display_name':body.get('displayName'),'mobile':body['mobile'] or None,'kind':'recorded' if action=='record_yesterday' else 'replacement'}
                else:
                    assert owner or day(datetime.date.fromisoformat(body['date']))['my_turn']
                    for meal in (['morning','evening'] if body['offering']=='both' else [body['offering']]):
                        overrides.pop((body['date'],meal),None)
                history.insert(0,{'change_id':len(history)+1,'actor_member_id':'DEV-OWNER' if owner else 'DEV-FAMILY','actor_name':'Test Owner' if owner else 'Test Devotee','action':action,'family_id':body.get('familyId'),'day_of_month':body.get('day'),'thal_date':body.get('date'),'offering':body.get('offering'),'target_member_id':body.get('memberId'),'changed_at':'2026-12-30T08:00:00Z'})
                value={'changed':True}
            else:raise AssertionError(body)
        elif fn=='finance':
            route.fulfill(status=403,headers=headers,content_type='application/json',body=json.dumps({'success':False,'message':'Denied','error_code':'403'}));return
        elif fn=='gallery':value={'albums':[],'photos':[],'total':0}
        elif fn=='announcements':value={'announcements':[],'total':0}
        elif fn=='live-darshan':value={'darshan':{'isLive':False}}
        else:raise AssertionError(path)
        data={'success':True,'message':'OK','data':value}
    else:raise AssertionError(path)
    route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps(data))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'],headless=True)
    def open_for(s,viewport):
        c=browser.new_context(viewport=viewport);c.route('https://example.supabase.co/**',mock)
        page=c.new_page();page.goto(URL)
        page.get_by_role('radio',name='English',exact=True).click();page.locator('button').last.click()
        expect(page).to_have_url(URL+'home')
        page.evaluate('(s)=>localStorage.setItem("ssm.verified.auth.v1",JSON.stringify(s))',s)
        page.goto(URL+'thal');return c,page
    owner,page=open_for(OWNER,{'width':1280,'height':900})
    expect(page.get_by_role('heading',name='Thal management')).to_be_visible()
    page.get_by_role('button',name='Family directory').click()
    page.get_by_role('button',name='Add family').click()
    page.get_by_label('Family name',exact=True).fill('Test family')
    page.get_by_label('Contact person',exact=True).fill('Test Contact')
    page.get_by_label('Familiar name (optional)',exact=False).fill('Known family')
    page.get_by_label('Primary mobile number').fill('0000000000')
    page.get_by_role('button',name='Save',exact=True).click()
    expect(page.get_by_role('heading',name='Test family')).to_be_visible()
    page.get_by_label('Verified member ID').fill('DEV-FAMILY')
    page.once('dialog',lambda d:d.accept());page.get_by_role('button',name='Link',exact=True).click()
    expect(page.get_by_text('Test Devotee · DEV-FAMILY')).to_be_visible()
    page.get_by_role('button',name='Back',exact=True).click()
    page.get_by_role('button',name='Fixed monthly roster').click()
    fid=next(iter(families))
    for d in [29,30,31]:
        select=page.get_by_label(f'Calendar date {d}',exact=True);select.select_option(fid)
        page.once('dialog',lambda d:d.accept());select.locator('xpath=ancestor::form').get_by_role('button',name='Save').click()
        expect(page.get_by_label(f'Calendar date {d}',exact=True)).to_have_value(fid)
    page.get_by_role('button',name='Back',exact=True).click()
    page.get_by_role('button',name='Schedule',exact=True).click()
    d29=page.locator('[data-date="2026-12-29"]')
    expect(d29.locator('summary').get_by_text('Known family',exact=True).first).to_be_visible()
    expect(d29.get_by_text('Planned roster only; actual family not recorded.').first).to_be_visible()
    page.get_by_role('button',name='Next month',exact=True).click()
    expect(page.get_by_label('Month',exact=True)).to_have_value('2027-01')
    expect(page.locator('[data-date="2027-01-29"] summary').get_by_text('Known family',exact=True).first).to_be_visible()
    page.get_by_role('button',name='Previous month',exact=True).click()
    expect(page.get_by_label('Month',exact=True)).to_have_value('2026-12')
    # Planned family is not automatically used for a tiffin handoff.
    tiffin=page.get_by_role('heading',name='Tiffin handoff').locator('xpath=ancestor::section[1]')
    expect(tiffin.locator('summary').get_by_text('No recorded family',exact=True).first).to_be_visible()
    page.locator('[data-quick-date="2026-12-29"] summary').click()
    page.get_by_role('button',name='Record yesterday’s actual family').click()
    page.get_by_label('Which Thal?').select_option('evening')
    page.get_by_label('Replacement person or family').fill('Yesterday test family')
    page.get_by_role('button',name='Save',exact=True).click()
    expect(tiffin.locator('summary').get_by_text('Yesterday test family',exact=True)).to_be_visible()
    page.locator('[data-quick-date="2026-12-30"] summary').click()
    page.locator('[data-quick-date="2026-12-30"]').get_by_role('button',name='Set replacement',exact=True).click()
    page.get_by_label('Which Thal?').select_option('morning')
    page.get_by_label('Replacement person or family').fill('Replacement test family')
    page.get_by_role('button',name='Save',exact=True).click()
    expect(page.locator('[data-quick-date="2026-12-30"] summary').get_by_text('Replacement test family',exact=True).first).to_be_visible()
    assert slots[30]==fid and overrides[(TODAY.isoformat(),'morning')]['name']=='Replacement test family'
    assert (TODAY.isoformat(),'evening') not in overrides
    expect(tiffin.locator('summary').get_by_text('Replacement test family',exact=True)).to_have_count(2)
    expect(tiffin.locator('summary').get_by_text('Known family',exact=True)).to_have_count(1)
    expect(page.locator('[data-date="2026-12-31"] summary').get_by_text('Known family',exact=True)).to_have_count(2)
    # Both offers then clear only the evening, keeping the morning replacement.
    page.locator('[data-quick-date="2026-12-30"] summary').click()
    page.locator('[data-quick-date="2026-12-30"]').get_by_role('button',name='Edit replacement',exact=True).click()
    page.get_by_label('Which Thal?').select_option('both')
    page.get_by_label('Replacement person or family').fill('Replacement test family')
    page.get_by_role('button',name='Save',exact=True).click()
    assert overrides[(TODAY.isoformat(),'evening')]['name']=='Replacement test family'
    page.locator('[data-quick-date="2026-12-30"] summary').click()
    page.locator('[data-quick-date="2026-12-30"]').get_by_role('button',name='Edit replacement',exact=True).click()
    page.get_by_label('Which Thal?').select_option('evening')
    page.once('dialog',lambda d:d.accept());page.get_by_role('button',name='Remove replacement').click()
    expect(tiffin.locator('summary').get_by_text('Known family',exact=True)).to_have_count(1)
    assert (TODAY.isoformat(),'evening') not in overrides and (TODAY.isoformat(),'morning') in overrides
    # Assert February only has 28 actual dates, while fixed 31st remains configured.
    page.get_by_label('Month',exact=True).fill('2027-02')
    expect(page.get_by_label('Month',exact=True)).to_have_value('2027-02')
    expect(page.get_by_role('heading',name='Monthly schedule')).to_be_visible()
    assert page.locator('article').count()==31
    page.get_by_role('button',name='Back',exact=True).click()
    page.get_by_role('button',name='Fixed monthly roster').click()
    expect(page.get_by_label('Calendar date 31',exact=True)).to_have_value(fid)
    page.get_by_role('button',name='Back',exact=True).click()
    page.get_by_role('button',name='Thal change history').click()
    expect(page.get_by_text('Replacement recorded',exact=True).first).to_be_visible()
    expect(page.get_by_text('Test Owner',exact=False).first).to_be_visible()
    # Active linked family can see contacts and replace its date, not manage the roster.
    fc,fp=open_for(FAMILY,{'width':390,'height':844})
    expect(fp.get_by_role('heading',name='Thal management')).to_be_visible()
    expect(fp.get_by_role('button',name='Family directory')).to_have_count(0)
    expect(fp.locator('[data-quick-date="2026-12-30"] summary').get_by_text('Replacement test family',exact=True).first).to_be_visible()
    fp.locator('[data-quick-date="2026-12-30"] summary').click()
    expect(fp.locator('[data-quick-date="2026-12-30"]').get_by_role('link',name='Call 0000000000').first).to_have_attribute('href','tel:0000000000')
    fp.locator('[data-quick-date="2026-12-30"]').get_by_role('button',name='Edit replacement',exact=True).click()
    fp.get_by_label('Replacement person or family').fill('Linked family replacement')
    fp.get_by_role('button',name='Save',exact=True).click()
    expect(fp.locator('[data-quick-date="2026-12-30"] summary').get_by_text('Linked family replacement',exact=True).first).to_be_visible()
    assert fp.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
    vc,vp=open_for(VOLUNTEER,{'width':390,'height':844})
    expect(vp.locator('[data-quick-date="2026-12-30"] summary').get_by_text('Linked family replacement',exact=True).first).to_be_visible()
    expect(vp.get_by_role('button',name='Family directory')).to_have_count(0)
    expect(vp.get_by_role('button',name='Edit replacement',exact=True)).to_have_count(0)
    vp.goto(URL+'home')
    expect(vp.get_by_role('link',name='Full schedule')).to_be_visible()
    ordinary,op=open_for(ORDINARY,{'width':390,'height':844})
    expect(op.get_by_role('alert')).to_contain_text('Thal is private')
    expect(op.get_by_text('Test family',exact=True)).to_have_count(0)
    fp.evaluate("window.dispatchEvent(new Event('offline'))")
    expect(fp.get_by_text('Thal contact details and changes require an internet connection.')).to_be_visible()
    expect(fp.get_by_text('Linked family replacement',exact=True)).to_have_count(0)
    vc.close();ordinary.close();fc.close();owner.close();browser.close()
print('PASS: initial-month plans, December to January rollover, February, meal-specific replacements, selective clear, two tiffin handoffs, participant/volunteer permissions, offline clearing.')
