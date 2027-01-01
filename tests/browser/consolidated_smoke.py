"""Synthetic consolidated content/inbox UI smoke test. No live Supabase or real records."""
import os, time, json, base64, uuid, re
from playwright.sync_api import sync_playwright, expect
URL=os.getenv('TEMPLE_TEST_URL','http://127.0.0.1:4182/temple-management-system/')
TODAY='2026-12-30'
def session(n):
    uid=f'00000000-0000-4000-8000-00000000000{n}'
    user={'id':uid,'aud':'authenticated','role':'authenticated','email':f'test{n}@example.test','email_confirmed_at':TODAY+'T00:00:00Z','created_at':TODAY+'T00:00:00Z','app_metadata':{},'user_metadata':{}}
    def seg(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
    token=seg({'alg':'HS256','typ':'JWT'})+'.'+seg({'sub':uid,'role':'authenticated','exp':int(time.time())+3600,'aal':'aal2' if n==1 else 'aal1'})+'.synthetic'
    return {'access_token':token,'token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'refresh_token':'synthetic-'+uid,'user':user}
OWNER=session(1);DEV=session(2);VOLUNTEER=session(3)
def item(kind,title,date=TODAY,details=None,parent=None,has_asset=False):
    return dict(id=str(uuid.uuid4()),kind=kind,title=title,content_date=date,details=details or {},parent_id=parent,has_asset=has_asset,asset_mime='image/png' if has_asset else None,asset_bytes=100 if has_asset else None,revision=1,state='published',created_at=TODAY+'T00:00:00Z',updated_at=TODAY+'T00:00:00Z')
album=item('album','Synthetic festival album')
records=[album,item('photo','Synthetic photo',parent=album['id'],has_asset=True,details={'download':True}),item('darshan','Synthetic Darshan',has_asset=True),item('ladies','Synthetic ladies gathering',details={'time':'17:00','location':'Test hall','weekly':True}),item('yuva','Restricted test meeting',date='2027-01-02',details={'time':'19:00','weekly':True,'url':'https://meet.google.com/abc-defg-hij'}),item('panchang','Synthetic Panchang',details={'source':'test only','tithi':'Test tithi','paksha':'Test paksha','maas':'Test month'}),item('announcement','Synthetic announcement',details={'body':'Test announcement details'}),item('library','Synthetic devotional text',details={'category':'granths','language':'original','source':'test only','body':'Sample testing text'})]
records.append(item('event','Synthetic calendar event',date='2027-01-19',details={'time':'17:00','location':'Test hall','body':'Test calendar event body'}))
prefs={'categories':['festival','thal','sabha','announcements'],'quiet_start':'22:00:00','quiet_end':'07:00:00','push_enabled':False}
notice={'id':str(uuid.uuid4()),'category':'thal','event_key':'private-test-marker','target_date':TODAY,'created_at':TODAY+'T00:00:00Z','read_at':None}
PIXEL='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ncX8AAAAASUVORK5CYII='
def mock(route):
    req=route.request;headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, OPTIONS','cache-control':'no-store'}
    def send(value=None,status=200):
        route.fulfill(status=status,headers=headers,content_type='application/json',body=json.dumps({'success':status==200,'data':value,'message':'OK' if status==200 else 'access_denied','error_code':str(status)}))
    if req.method=='OPTIONS':route.fulfill(status=204,headers=headers);return
    path=req.url.split('example.supabase.co/')[1]; body=req.post_data_json if req.method=='POST' and req.post_data else {};bearer=req.headers.get('authorization');owner=bearer=='Bearer '+OWNER['access_token'];dev=bearer=='Bearer '+DEV['access_token'];volunteer=bearer=='Bearer '+VOLUNTEER['access_token']
    if path=='auth/v1/user':route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps({**(OWNER if owner else VOLUNTEER if volunteer else DEV)['user'],'factors':[]}));return
    if path.startswith('auth/v1/logout'):route.fulfill(status=200,headers=headers,body='{}');return
    if path=='pixel.png':route.fulfill(status=200,headers=headers,content_type='image/png',body=base64.b64decode(PIXEL));return
    fn=path.split('/')[-1];action=body.get('action');kind=body.get('kind')
    if fn=='verified-account':send({'profile':{'member_id':'DEV-TEST','full_name':'Test only','preferred_language':'en'}});return
    if fn=='owner-access':send({'accessGranted':owner} if action=='check' else {'owner':owner,'googleSession':owner,'mfaVerified':owner});return
    if fn=='admin-permissions':send({'permissions':['thal.view'] if volunteer else []});return
    if fn=='thal' and (owner or volunteer) and action in ('summary','read'):
        def day(date,name):
            return {'date':date,'assigned':{'family_id':'family-test','name':name,'contact':'Test contact','mobile':'1234567890','alternate_mobile':None},'planned':None,'morning_replacement':None,'evening_replacement':None,'my_turn':False,'can_replace':False}
        previous=day('2026-12-29','Yesterday test family');current=day(TODAY,'Today test family');current['evening_replacement']={'name':'Evening test replacement','mobile':None,'kind':'replacement'}
        send({'today':TODAY,'previous':previous,'current':current,'next':day('2026-12-31','Tomorrow test family'),'month':'2026-12-01','days':[previous,current],'can_manage':owner,'is_owner':owner,'fresh_owner':owner});return
    if fn=='temple-content':
        if action=='access':send({'owner':owner,'permissions':[]});return
        if action=='asset':send({'url':'https://example.supabase.co/pixel.png','mime':'image/png'});return
        if (kind in ('yuva','yuva_recording') or action!='list') and not owner:send(status=403);return
        if action in ('list','manage_list'):
            rows=[r for r in records if r['kind']==kind and (action=='manage_list' or r['state']=='published') and (not body.get('parentId') or r['parent_id']==body['parentId'])]
            if action=='manage_list':
                if body.get('state')=='active':rows=[r for r in rows if r['state']!='archived']
                if body.get('state')=='archived':rows=[r for r in rows if r['state']=='archived']
                rows=[{**r,'created_by_name':'Test Owner','updated_by_name':'Test Owner','can_edit':True} for r in rows]
            if body.get('category'):rows=[r for r in rows if r['details'].get('category')==body['category']]
            if body.get('search'):
                q=body['search'].lower()
                rows=[r for r in rows if q in r['title'].lower() or q in r['details'].get('body','').lower()]
            if body.get('from'):rows=[r for r in rows if r['content_date']>=body['from']]
            if body.get('to'):rows=[r for r in rows if r['content_date']<=body['to']]
            send({'records':rows,'total':len(rows),'today':TODAY});return
        if action=='history':send({'total':1,'entries':[{'change_id':1,'action':'create','actor_name':'Test Owner','changed_at':TODAY+'T00:00:00Z'}]});return
        if action=='manage_asset':send({'url':'https://example.supabase.co/pixel.png','mime':'image/png'});return
        if action=='usage':send({'storedBytes':1024,'budgetBytes':734003200});return
        if action=='create':
            r=item(kind,body['title'],body['date'],body['details']);r['id']=body['id'];records.append(r);send({'record':r});return
        if action in ('archive','restore'):
            r=next(r for r in records if r['id']==body['id']);r['state']='archived' if action=='archive' else 'published';r['revision']+=1;send({'record':r});return
    if fn=='temple-notify' and (owner or dev):
        if action=='inbox':send({'notifications':[notice]});return
        if action=='preferences':send(prefs);return
        if action=='save_preferences':
            prefs.update(categories=body['categories'],quiet_start=body['quietStart'],quiet_end=body['quietEnd'],push_enabled=body['pushEnabled']);send({'saved':True});return
        if action=='read':notice['read_at']=TODAY+'T01:00:00Z';send({'saved':True});return
    send(status=403)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'],headless=True)
    def open_for(s=None,mobile=False):
        ctx=browser.new_context(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 900});ctx.route('https://example.supabase.co/**',mock)
        page=ctx.new_page();page.add_init_script("sessionStorage.setItem('ssm.intro.seen.v1', '1')");page.goto(URL);page.get_by_role('radio',name='English',exact=True).click();page.locator('button').last.click();expect(page).to_have_url(URL+'home')
        if s:page.evaluate('(s)=>localStorage.setItem("ssm.verified.auth.v1",JSON.stringify(s))',s)
        return ctx,page
    guest,page=open_for(mobile=True)
    expect(page.get_by_text('Synthetic Darshan',exact=False)).to_be_visible()
    assert page.get_by_text('Today test family',exact=True).count()==0
    if os.getenv('UI_SCREENSHOT_DIR'):page.screenshot(path=os.path.join(os.environ['UI_SCREENSHOT_DIR'],'guest-home.png'))
    page.get_by_role('link',name='Gallery',exact=True).click()
    expect(page.get_by_text('Synthetic festival album')).to_be_visible()
    page.get_by_label('Year',exact=True).select_option('2026')
    page.get_by_role('link',name='Open album').click();expect(page.get_by_text('Synthetic photo',exact=True)).to_be_visible()
    page.get_by_role('button',name='View photo: Synthetic photo').click();expect(page).to_have_url(re.compile('view='))
    page.get_by_role('button',name='Back',exact=True).click();expect(page).to_have_url(URL+'memories/'+album['id'])
    page.get_by_role('button',name='Back',exact=True).click();expect(page.get_by_label('Year',exact=True)).to_have_value('2026')
    page.get_by_role('button',name='Back',exact=True).click();expect(page).to_have_url(URL+'home')
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    page.goto(URL+'darshan');page.get_by_role('button',name=TODAY,exact=True).click()
    expect(page).to_have_url(re.compile('date='+TODAY))
    page.get_by_role('button',name='View photo: Synthetic Darshan').click()
    expect(page).to_have_url(re.compile('view='))
    page.get_by_role('button',name='Back',exact=True).click();expect(page).to_have_url(re.compile('date='+TODAY+'$'))
    page.get_by_role('button',name='Back',exact=True).click();expect(page).to_have_url(URL+'darshan')
    page.goto(URL+'announcements');assert page.get_by_text('Test announcement details').count()==0
    page.get_by_role('button',name=re.compile('Synthetic announcement')).click();expect(page.get_by_text('Test announcement details')).to_be_visible()
    page.get_by_role('button',name='Back',exact=True).click();assert page.get_by_text('Test announcement details').count()==0
    page.goto(URL+'calendar?month=2027-01&date=2027-01-19');expect(page.locator('article[aria-label="Daily Panchang"]').get_by_text('પુત્રદા એકાદશી',exact=True)).to_be_visible()
    expect(page.get_by_test_id('nirnay-date-2027-01-01').get_by_test_id('calendar-tithi')).to_have_text('વદ ૯')
    expect(page.get_by_test_id('nirnay-date-2027-01-03').get_by_test_id('calendar-observance')).to_have_text('સફલા એકાદશી')
    expect(page.get_by_test_id('nirnay-date-2027-01-19').get_by_test_id('calendar-local-event')).to_contain_text('Synthetic calendar event')
    expect(page.get_by_text('Test calendar event body')).to_be_visible()
    expect(page.get_by_role('link',name='Add event on this date')).to_have_count(0)
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    page.get_by_role('link',name='Festivals & vrats').click();expect(page.get_by_role('heading',name='Festivals & vrats')).to_be_visible()
    page.goto(URL+'calendar?tab=local_panchang');expect(page.get_by_text('Synthetic Panchang')).to_be_visible()
    page.goto(URL+'sabha');expect(page.get_by_text('Synthetic ladies gathering')).to_be_visible();page.get_by_role('button',name='Yuvamandal Sabha',exact=True).click();expect(page.get_by_text('Only selected members',exact=False)).to_be_visible();assert page.get_by_text('Restricted test meeting').count()==0
    page.goto(URL+'library');page.get_by_role('searchbox',name='Search all readings').fill('Synthetic devotional');page.get_by_role('button',name=re.compile('Synthetic devotional text')).click();expect(page.get_by_text('Sample testing text')).to_be_visible();page.get_by_role('button',name='Save offline',exact=True).click();page.evaluate("window.dispatchEvent(new Event('offline'))");expect(page.get_by_text('Sample testing text')).to_be_visible()
    # Original Gujarati readings are public and bundled, even after going offline.
    page.goto(URL+'devotional-library?category=aarti');expect(page).to_have_url(URL+'library/aarti')
    for category,count in [('aarti',1),('ram-krishna-govind',1),('nitya-niyam',6),('janmangal',2)]:
        page.goto(URL+'library/'+category)
        links=page.locator('a[href*="/library/'+category+'/"]')
        expect(links).to_have_count(count)
        assert page.locator('article[lang=gu]').count()==0
        links.first.click()
        expect(page.locator('article[lang=gu]')).to_have_count(1)
        reading=page.locator('article[lang=gu] p').first
        if not page.get_by_role('button',name='Larger text').is_enabled():page.get_by_role('button',name='Smaller text').click()
        size=reading.evaluate("(e)=>parseFloat(getComputedStyle(e).fontSize)")
        page.get_by_role('button',name='Larger text').click()
        assert reading.evaluate("(e)=>parseFloat(getComputedStyle(e).fontSize)")>size
        page.get_by_role('button',name='Back',exact=True).click()
        expect(page).to_have_url(URL+'library/'+category)
        expect(links).to_have_count(count)
    links.first.click()
    page.evaluate("window.dispatchEvent(new Event('offline'))");expect(page.locator('article[lang=gu]')).to_have_count(1)
    page.goto(URL+'library');expect(page.get_by_role('button',name=re.compile('Aarti'))).to_be_visible()
    page.get_by_role('button',name=re.compile('Nitya Niyam')).click()
    expect(page).to_have_url(URL+'library/nitya-niyam')
    assert page.get_by_text(re.compile(r'\.(txt|docx)$')).count()==0
    page.locator('a[href*="/library/nitya-niyam/"]').first.click()
    page.get_by_role('link',name='Nirnay',exact=True).click()
    page.get_by_role('link',name='Library',exact=True).click()
    page.get_by_role('button',name='Back',exact=True).click();expect(page).to_have_url(URL+'home')
    page.goto(URL+'library/granths');expect(page.locator('a[href="https://www.vadtalmandir.org/vachnamrut/vachnamrut_book/"]')).to_be_visible()
    page.goto(URL+'gallery');assert page.get_by_role('button',name='Daily Darshan',exact=True).count()==0
    page.goto(URL+'gallery?tab=darshan');expect(page).to_have_url(URL+'darshan')
    if os.getenv('PRODUCTION_RELEASE_SMOKE')=='1':
        for legacy,destination in [('editor-login','register'),('devotional-library?category=granths','library/granths'),('gallery/album/old-id','gallery'),('announcements/old-id','announcements'),('live-darshan','darshan?tab=live_darshan'),('notifications','temple-inbox')]:
            page.goto(URL+legacy);expect(page).to_have_url(URL+destination)
        page.goto(URL+'register');expect(page.get_by_text('Sign in to access your devotee account and assigned features.')).to_be_visible()
        expect(page.get_by_role('button',name='Continue with Google')).to_be_visible()
    page.goto(URL+'calendar?tab=choghadiya&solarDate=2027-01-01&fromDate=2027-01-01')
    expect(page.get_by_test_id('choghadiya-screen')).to_be_visible()
    expect(page.get_by_test_id('choghadiya-day-period')).to_have_count(8)
    expect(page.get_by_test_id('choghadiya-night-period')).to_have_count(8)
    expect(page.get_by_label('Location')).to_have_value('heranj')
    page.get_by_role('button',name='Next date').click()
    expect(page.get_by_label('Select date')).to_have_value('2027-01-02')
    page.get_by_role('link',name='Original printed Choghadiya table').click()
    expect(page.get_by_role('heading',name='Original printed Choghadiya table')).to_be_visible()
    page.get_by_role('button',name='Back',exact=True).click()
    expect(page.get_by_label('Select date')).to_have_value('2027-01-02')
    page.get_by_role('button',name='Back',exact=True).click()
    expect(page).to_have_url(URL+'calendar?month=2027-01&date=2027-01-01')
    page.goto(URL+'calendar?tab=choghadiya')
    expect(page.get_by_test_id('current-choghadiya')).to_be_visible()
    page.get_by_label('Location').select_option('custom')
    page.get_by_label('Latitude (°N)').fill('23.03')
    page.get_by_label('Longitude (°E)').fill('72.58')
    page.get_by_role('button',name='Apply location').click()
    expect(page.get_by_test_id('choghadiya-day-period')).to_have_count(8)
    guest.close()
    volunteer_ctx,page=open_for(VOLUNTEER,mobile=True);page.goto(URL+'home')
    expect(page.get_by_role('heading',name='Today’s Thal')).to_be_visible()
    expect(page.get_by_role('link',name='Thal management')).to_have_count(0)
    assert page.get_by_role('link',name='Money manager').count()==0
    expect(page.get_by_text('Today test family',exact=True).first).to_be_visible()
    expect(page.get_by_text('Evening test replacement',exact=True)).to_be_visible()
    expect(page.get_by_text('Yesterday test family',exact=False)).to_be_visible()
    assert page.get_by_role('heading',name='Today’s Thal').bounding_box()['y']<300
    if os.getenv('UI_SCREENSHOT_DIR'):page.screenshot(path=os.path.join(os.environ['UI_SCREENSHOT_DIR'],'volunteer-home.png'))
    page.get_by_role('link',name='Full schedule',exact=True).click();expect(page).to_have_url(URL+'thal')
    page.get_by_role('button',name='Back',exact=True).click();expect(page).to_have_url(URL+'home')
    page.evaluate("window.dispatchEvent(new Event('offline'))");expect(page.get_by_role('heading',name='Today’s Thal')).to_have_count(0)
    volunteer_ctx.close()
    ordinary,page=open_for(DEV)
    page.goto(URL+'home');expect(page.get_by_text('Synthetic Darshan',exact=False)).to_be_visible();expect(page.get_by_role('heading',name='Today’s Thal')).to_have_count(0);expect(page.get_by_role('link',name='Thal management')).to_have_count(0)
    page.goto(URL+'content-admin?kind=event&calendarDate=2027-01-19');expect(page.get_by_text('Your account does not have permission',exact=False)).to_be_visible()
    page.goto(URL+'sabha');page.get_by_role('button',name='Yuvamandal Sabha',exact=True).click();expect(page.get_by_text('Unable to load records',exact=False)).to_be_visible();assert page.get_by_text('Restricted test meeting').count()==0
    ordinary.close()
    ctx,page=open_for(OWNER)
    page.goto(URL+'calendar?month=2027-01&date=2027-01-19')
    page.get_by_role('link',name='Add event on this date').click()
    expect(page.get_by_label('Date',exact=True)).to_have_value('2027-01-19')
    page.get_by_label('Title',exact=True).fill('Synthetic event added from calendar')
    page.get_by_label('Location',exact=True).fill('Test hall')
    page.get_by_label('Time (India)',exact=True).fill('19:30')
    page.get_by_role('button',name='Save',exact=True).click()
    expect(page).to_have_url(URL+'calendar?month=2027-01&date=2027-01-19')
    expect(page.get_by_role('heading',name='Synthetic event added from calendar')).to_be_visible()
    page.goto(URL+'sabha');page.get_by_role('button',name='Yuvamandal Sabha',exact=True).click();page.get_by_role('button',name=re.compile('Restricted test meeting')).click();expect(page.get_by_role('link',name='Join Google Meet')).to_be_visible();assert 'view=private' in page.url
    page.goto(URL+'administrator');expect(page.get_by_role('link',name='Members & permissions')).to_be_visible()
    if os.getenv('UI_SCREENSHOT_DIR'):page.screenshot(path=os.path.join(os.environ['UI_SCREENSHOT_DIR'],'admin-desktop.png'))
    page.get_by_role('link',name='Manage temple content',exact=True).click();page.get_by_role('link',name='Heranj events',exact=True).click();expect(page.get_by_text('Storage usage',exact=False)).to_be_visible()
    page.get_by_role('button',name='Add record').click();page.get_by_label('Title',exact=True).fill('Synthetic new event')
    page.once('dialog',lambda d:d.dismiss());page.get_by_role('button',name='Back',exact=True).click()
    expect(page.get_by_label('Title',exact=True)).to_have_value('Synthetic new event')
    page.get_by_label('Location',exact=True).fill('Test hall');page.get_by_label('Time (India)',exact=True).fill('18:00');page.get_by_role('button',name='Save',exact=True).click()
    expect(page.get_by_text('Synthetic new event')).to_be_visible()
    record=page.locator('article').filter(has=page.get_by_role('heading',name='Synthetic new event',exact=True))
    expect(record.get_by_text('Created / uploaded by: Test Owner')).to_be_visible()
    page.once('dialog',lambda d:d.accept());record.get_by_role('button',name='Delete',exact=True).click()
    expect(record).to_have_count(0)
    page.get_by_role('button',name='Deleted items',exact=True).click()
    expect(record.get_by_role('button',name='Restore',exact=True)).to_be_visible()
    record.get_by_role('button',name='Change history',exact=True).click()
    expect(record.get_by_text('Created · Test Owner')).to_be_visible()
    page.once('dialog',lambda d:d.accept());record.get_by_role('button',name='Restore',exact=True).click()
    expect(record).to_have_count(0)
    page.get_by_role('button',name='Active items',exact=True).click();expect(record).to_be_visible()
    page.goto(URL+'temple-inbox');expect(page.get_by_text('Your Thal reminder')).to_be_visible();page.get_by_role('button',name='Notification preferences').click();page.get_by_label('Daily Darshan update').check();page.get_by_role('button',name='Save',exact=True).click();expect(page.get_by_text('Saved successfully.')).to_be_visible();assert 'darshan' in prefs['categories']
    page.locator('section').get_by_role('button',name='Notifications',exact=True).click();page.get_by_label('Private passphrase',exact=True).fill('test-only-passphrase');page.get_by_label('Confirm passphrase').fill('test-only-passphrase');page.get_by_role('button',name='Save offline',exact=True).click();expect(page.get_by_text('Encrypted copy saved.')).to_be_visible()
    saved=page.evaluate("localStorage.getItem('ssm.verified.inbox.v1')");assert saved and 'private-test-marker' not in saved
    page.evaluate("window.dispatchEvent(new Event('offline'))");expect(page.get_by_text('Unlock your saved encrypted notification copy',exact=False)).to_be_visible();assert page.get_by_text('Your Thal reminder').count()==0
    page.get_by_label('Private passphrase').fill('test-only-passphrase');page.get_by_role('button',name='Unlock',exact=True).click();expect(page.get_by_text('Your Thal reminder')).to_be_visible()
    browser.close()
print('Synthetic browser smoke passed: compact Home, authorized Thal, sequential Back, public filters, private Sabha, admin, draft guard and encrypted offline inbox.')
