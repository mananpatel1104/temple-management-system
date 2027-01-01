"""Optional local Chromium acceptance test; uses a simulated backend, never live Supabase.
Build with VITE_SUPABASE_URL=https://example.supabase.co, VITE_SUPABASE_ANON_KEY=test-only
and VITE_BASE_PATH=/temple-management-system/. Preview with that base on port 4180.
"""
import json
import os
from playwright.sync_api import sync_playwright, expect

URL = 'http://127.0.0.1:4180/temple-management-system/'
ALBUM = {'album_id':'synthetic-darshan','album_name':'Synthetic Darshan album','album_type':'daily_darshan',
         'album_date':None,'cover_image_url':None,'photo_count':2,'created_at':'2026-12-28T09:00:00Z','is_archived':False}
# This existing icon is an explicit TEST FIXTURE only; the production UI
# uses the actual signed photo URL returned by Gallery.
PHOTO = {'photo_id':'synthetic-latest','album_id':ALBUM['album_id'],'caption':'Synthetic test photo',
         'uploaded_by_name':'Synthetic uploader','upload_time':'2026-12-29T09:00:00Z','photo_url':URL+'icons/temple-logo.png'}
ANNOUNCEMENT = {'announcement_id':'synthetic-announcement','title':'Synthetic important announcement','description':'Synthetic test only.',
                'category':'general','priority':'high','visibility_scope':None,'attachment_type':None,'attachment_url':None,
                'external_link':None,'created_by':None,'created_by_name':None,'created_at':'2026-12-29T09:00:00Z',
                'updated_at':'2026-12-29T09:00:00Z','publish_at':'2026-12-29T09:00:00Z','expiry_date':None,'status':'published','is_archived':False}
calls = []
def mock(route):
    request = route.request
    headers = {'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, OPTIONS','cache-control':'no-store'}
    if request.method == 'OPTIONS':
        route.fulfill(status=204,headers=headers); return
    body = request.post_data_json or {}
    fn = request.url.rsplit('/',1)[-1]
    calls.append((fn,body))
    action=body.get('action')
    if fn=='gallery' and action=='listAlbums': data={'albums':[ALBUM]}
    elif fn=='gallery' and action=='getAlbum': data=ALBUM
    elif fn=='gallery' and action=='listPhotos': data={'photos':[PHOTO] if body.get('limit')==1 else [PHOTO,{**PHOTO,'photo_id':'synthetic-older','caption':'Synthetic older photo'}],'total':2}
    elif fn=='announcements' and action=='list': data={'announcements':[ANNOUNCEMENT],'total':1}
    elif fn=='announcements' and action=='get': data=ANNOUNCEMENT
    elif fn=='notifications': data={'notifications':[],'total':0,'unread_count':0}
    elif fn=='live-darshan': data={'darshan':{'isLive':True,'streamUrl':'https://example.invalid/live','updatedAt':None},'katha':{'isLive':False,'streamUrl':None,'title':None,'speakerName':None,'kathaDate':None,'kathaTime':None,'updatedAt':None}}
    else: data={}
    route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps({'success':True,'message':'OK','data':data}))

def assert_fits(page):
    page.wait_for_timeout(150)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f"horizontal overflow at {page.viewport_size}"

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'],headless=True)
    context=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1)
    context.route('https://example.supabase.co/functions/v1/**',mock)
    page=context.new_page()
    page.goto(URL,wait_until='domcontentloaded')
    page.evaluate("""() => {
      localStorage.setItem('ssm.language','en'); localStorage.setItem('ssm.language.confirmed','1');
      localStorage.setItem('ssm.theme','light');
      localStorage.setItem('ssm.member', JSON.stringify({memberId:'DEV-TEST',fullName:'Synthetic member',mobileNumber:null,preferredLanguage:'en',role:'devotee',registrationDate:'2026-12-29',notificationCredential:'a'.repeat(64)}));
    }""")
    page.goto(URL+'home',wait_until='domcontentloaded')
    expect(page.get_by_role('button',name='View full photo')).to_be_visible(timeout=20000)
    expect(page.get_by_text('Synthetic important announcement',exact=True)).to_be_visible()
    expect(page.get_by_text('Live now',exact=True)).to_be_visible()
    assert any(fn=='gallery' and data.get('action')=='listAlbums' and data.get('albumType')=='daily_darshan' for fn,data in calls)
    assert any(fn=='gallery' and data.get('action')=='listPhotos' and data.get('albumId')==ALBUM['album_id'] and data.get('limit')==1 for fn,data in calls)
    assert_fits(page)
    page.get_by_role('button',name='View full photo').click()
    expect(page.get_by_role('dialog',name=PHOTO['caption'])).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.get_by_role('dialog')).to_have_count(0)
    if os.getenv('PREVIEW_DIR'):
        page.screenshot(path=os.path.join(os.environ['PREVIEW_DIR'],'phase1-mobile.png'),full_page=True)
    page.get_by_role('link',name='Open Darshan gallery').click()
    expect(page.get_by_role('heading',name=ALBUM['album_name'])).to_be_visible()
    assert any(fn=='gallery' and data.get('action')=='listPhotos' and data.get('limit') is None for fn,data in calls)
    page.get_by_role('link',name='Home',exact=True).click()
    expect(page.get_by_role('link',name='Synthetic important announcement',exact=False)).to_be_visible()
    page.get_by_role('link',name='Synthetic important announcement',exact=False).click()
    expect(page).to_have_url(URL+'announcements/'+ANNOUNCEMENT['announcement_id'])
    page.get_by_role('link',name='More',exact=True).click()
    page.get_by_role('button',name='Dark',exact=True).click()
    assert page.evaluate("document.documentElement.dataset.theme === 'dark'")
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_role('button',name='Dark',exact=True)).to_have_attribute('aria-pressed','true')
    page.get_by_role('button',name='Light',exact=True).click()
    page.get_by_role('button',name='Very large',exact=True).click()
    expect(page.locator('html')).to_have_attribute('data-font-scale','xl')
    expect(page.get_by_role('button',name='Very large',exact=True)).to_have_attribute('aria-pressed','true')
    page.reload()
    expect(page.locator('html')).to_have_attribute('data-font-scale','xl')
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    page.get_by_role('button',name='Normal',exact=True).click()
    expect(page.locator('html')).to_have_attribute('data-font-scale','base')
    page.get_by_role('link',name='Home',exact=True).click()
    for lang in ['en','gu','hi']:
        page.evaluate("(lang)=>localStorage.setItem('ssm.language',lang)",lang)
        page.reload(wait_until='domcontentloaded')
        for width in [320,390,768,1440]:
            page.set_viewport_size({'width':width,'height':900 if width>=768 else 844})
            page.wait_for_timeout(150)
            assert_fits(page)
            nav=page.locator('nav').first
            assert nav.evaluate("(el)=>getComputedStyle(el).position") == ('sticky' if width>=1024 else 'fixed')
    page.evaluate("localStorage.setItem('ssm.language','en')")
    page.reload(wait_until='domcontentloaded')
    if os.getenv('PREVIEW_DIR'):
        page.screenshot(path=os.path.join(os.environ['PREVIEW_DIR'],'phase1-desktop.png'),full_page=True)
    print('PASS: Daily Darshan latest API, fullscreen viewer, gallery, announcement deep link, theme persistence, responsive navigation across 12 language/width combinations.')
    b.close()
