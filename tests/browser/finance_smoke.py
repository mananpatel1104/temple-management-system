"""Synthetic Money Manager UI regression; no real transactions, credentials, or data."""
import os,time,json,base64,copy,io,datetime,tempfile,zipfile
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright,expect
URL='http://127.0.0.1:4180/temple-management-system/'
TODAY='2026-12-30'
def session(suffix,name,aal):
    uid='00000000-0000-4000-8000-00000000000'+suffix
    user={'id':uid,'aud':'authenticated','role':'authenticated','email':name+'@example.test','email_confirmed_at':TODAY+'T00:00:00Z','created_at':TODAY+'T00:00:00Z','app_metadata':{},'user_metadata':{}}
    def seg(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
    token=seg({'alg':'HS256','typ':'JWT'})+'.'+seg({'sub':uid,'role':'authenticated','exp':int(time.time())+3600,'aal':aal})+'.synthetic'
    return {'access_token':token,'token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'refresh_token':'synthetic-'+uid,'user':user}
OWNER=session('1','owner','aal2');EDITOR=session('2','editor','aal1');ORDINARY=session('3','guest','aal1')
entries={};history=[];receipts={}
def total(rows):
    active=[r for r in rows if not r['voided']]
    opening=next((r for r in active if r['kind']=='opening'),None)
    income=sum(r['amount_paise'] for r in active if r['kind'] in ('income','daanpeti'))
    expense=sum(r['amount_paise'] for r in active if r['kind']=='expense')
    daan=sum(r['amount_paise'] for r in active if r['kind']=='daanpeti')
    initial=opening['amount_paise'] if opening else 0
    return {'initialized':bool(opening),'opening_date':opening['entry_date'] if opening else None,'opening_amount':initial,'before_balance':0,'period_opening':initial,'income':income,'daanpeti':daan,'expenses':expense,'closing_balance':initial+income-expense,'count':len(active)}
def mock(route):
    req=route.request
    headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, OPTIONS','cache-control':'no-store'}
    def respond(value=None,status=200,message='OK'):
        route.fulfill(status=status,headers=headers,content_type='application/json',body=json.dumps({'success':status==200,'data':value,'message':message,'error_code':str(status)}))
    if req.method=='OPTIONS':route.fulfill(status=204,headers=headers);return
    path=req.url.split('example.supabase.co/')[1]
    body=req.post_data_json if req.method=='POST' and req.post_data else {}
    bearer=req.headers.get('authorization')
    owner=bearer=='Bearer '+OWNER['access_token']
    editor=bearer=='Bearer '+EDITOR['access_token']
    actor='DEV-OWNER' if owner else 'DEV-EDITOR'
    if path=='auth/v1/user':
        route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps({**(OWNER if owner else EDITOR if editor else ORDINARY)['user'],'factors':[]}));return
    if path.startswith('auth/v1/logout'):
        route.fulfill(status=200,headers=headers,body='{}');return
    fn=path.split('/')[-1]
    if fn=='verified-account':respond({'profile':{'member_id':actor if owner or editor else 'DEV-TEST','full_name':'Test only','preferred_language':'en'}});return
    if fn=='owner-access':respond({'owner':owner,'googleSession':owner,'mfaVerified':owner});return
    if fn=='admin-permissions':respond({'permissions':['finance.manage'] if editor else []});return
    if fn=='thal':respond(status=403,message='Denied');return
    if fn=='gallery':respond({'albums':[],'photos':[],'total':0});return
    if fn=='announcements':respond({'announcements':[],'total':0});return
    if fn=='live-darshan':respond({'darshan':{'isLive':False}});return
    assert fn=='finance',path
    if not(owner or editor):respond(status=403,message='access_denied');return
    action=body['action']
    if action=='access':respond({'allowed':True});return
    if action in ('read','report'):
        report_rows=[r for r in entries.values() if (action=='read' or not r['voided']) and (not body.get('from') or r['entry_date']>=body['from']) and (not body.get('to') or r['entry_date']<=body['to'])]
        ordered=sorted(report_rows,key=lambda r:(r['entry_date'],r['entry_no']),reverse=action=='read')
        respond({'today':TODAY,'totals':total(report_rows),'all_time':total(entries.values()),'entries':ordered,'total':len(ordered),'from':body.get('from'),'to':body.get('to')});return
    if action=='history':
        filtered=[h for h in history if not body.get('entryId') or h['entry_id']==body['entryId']]
        respond({'entries':filtered,'total':len(filtered)});return
    if action=='receipt_get':
        asset=receipts.get((body['entryId'],body['revision']))
        if not asset:respond(status=409,message='no_receipt');return
        respond(asset);return
    assert action in ('create','correct','void','receipt_upload'),body
    key=body['entryId'];old=copy.deepcopy(entries.get(key))
    if action!='create' and (not old or old['revision']!=body['revision'] or old['voided']):respond(status=409,message='stale_entry');return
    if action in ('create','correct'):
        current={**(old or {'entry_id':key,'entry_no':len(entries)+1,'created_by':actor,'created_at':TODAY+'T00:00:00Z','revision':0,'voided':False,'has_receipt':False}),
          'kind':body['kind'],'category':body['category'],'entry_date':body['date'],'amount_paise':body['amountPaise'],
          'donor_name':body.get('donor') or None,'people_present':body.get('people') or None,'notes':body.get('notes') or None}
    else:
        current=copy.deepcopy(old)
        if action=='void':current['voided']=True
        else:current['has_receipt']=True
    current['revision']+=1;current['updated_by']=actor;current['updated_at']=TODAY+'T08:00:00Z'
    if total([v for k,v in entries.items() if k!=key]+[current])['closing_balance']<0:
        respond(status=409,message='negative_balance');return
    entries[key]=current
    if action=='receipt_upload':receipts[(key,current['revision'])]={'image':body['image'],'mime':body['mime']}
    elif old and old['has_receipt']:receipts[(key,current['revision'])]=receipts[(key,old['revision'])]
    history.insert(0,{'change_id':len(history)+1,'entry_id':key,'revision':current['revision'],'action':{'receipt_upload':'receipt'}.get(action,action),
      'actor_member_id':actor,'reason':body.get('reason'),'before':old,'after':copy.deepcopy(current),'changed_at':TODAY+'T08:00:00Z'})
    respond({'entry':current,'changed':True})

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'],headless=True,downloads_path=str(Path(os.getenv('FINANCE_TEST_OUTPUT',tempfile.mkdtemp(prefix='finance-download-'))).resolve()))
    def open_for(s,viewport):
        c=browser.new_context(viewport=viewport,accept_downloads=True);c.route('https://example.supabase.co/**',mock)
        page=c.new_page();page.goto(URL)
        page.get_by_role('radio',name='English',exact=True).click();page.locator('button').last.click()
        expect(page).to_have_url(URL+'home')
        page.evaluate('(s)=>localStorage.setItem("ssm.verified.auth.v1",JSON.stringify(s))',s)
        page.goto(URL+'money');return c,page
    ctx,page=open_for(OWNER,{'width':1280,'height':900})
    expect(page.get_by_role('heading',name='Money manager')).to_be_visible()
    def add(kind,value,notes='',donor='',people=''):
        page.get_by_role('button',name=kind,exact=True).click()
        page.get_by_label('Amount (₹)',exact=True).fill(value)
        if notes:
            page.get_by_label('Expense description' if kind=='Add expense' else 'Notes (optional)',exact=True).fill(notes)
        if donor:page.get_by_label('Donor name (optional)',exact=True).fill(donor)
        if people:page.get_by_label('People present',exact=True).fill(people)
        page.get_by_role('button',name='Save',exact=True).click()
    page.get_by_role('button',name='Transactions',exact=True).click()
    add('Set opening cash balance','1000')
    expect(page.get_by_role('button',name='Add income')).to_be_visible()
    add('Add income','500','Test gift','Test donor')
    expect(page.get_by_text('Test gift',exact=True)).to_be_visible()
    add('Add expense','100','Test utilities')
    expect(page.get_by_text('Test utilities',exact=True)).to_be_visible()
    add('Add Daanpeti','200','Test box',people='Test Person A, Test Person B')
    expect(page.get_by_text('Test box',exact=True)).to_be_visible()
    assert total(entries.values())['closing_balance']==160000
    add('Add expense','9999','Invalid negative')
    expect(page.get_by_role('alert')).to_contain_text('negative')
    assert len(entries)==4
    page.get_by_role('button',name='Cancel',exact=True).click()
    expense=page.locator('article').filter(has_text='Test utilities')
    expense.get_by_role('button',name='Correct entry').click()
    page.get_by_label('Amount (₹)',exact=True).fill('120')
    page.get_by_label('Reason for correction').fill('Test correction')
    page.get_by_role('button',name='Save',exact=True).click()
    expect(page.get_by_text('Saved successfully.',exact=True)).to_be_visible()
    assert total(entries.values())['closing_balance']==158000
    expense=page.locator('article').filter(has_text='Test utilities')
    expense.get_by_role('button',name='Attach receipt').click()
    img=io.BytesIO();Image.new('RGB',(120,80),'white').save(img,format='PNG')
    page.get_by_label('Receipt photo').set_input_files({'name':'test-only.png','mimeType':'image/png','buffer':img.getvalue()})
    page.get_by_role('button',name='Save',exact=True).click()
    expect(expense.get_by_role('button',name='View receipt')).to_be_visible()
    expense.get_by_role('button',name='View receipt').click()
    expect(page.get_by_role('img',name='Receipt photo')).to_be_visible()
    page.get_by_role('button',name='Cancel',exact=True).click()
    expense.get_by_role('button',name='Void entry').click()
    page.get_by_label('Reason for correction').fill('Test void')
    page.once('dialog',lambda d:d.accept())
    page.get_by_role('button',name='Void entry',exact=True).first.click()
    expect(expense.get_by_text('Voided',exact=False)).to_be_visible()
    assert total(entries.values())['closing_balance']==170000
    expense.get_by_role('button',name='Change history').click()
    expect(page.get_by_text('Test correction',exact=False).first).to_be_visible()
    expect(page.get_by_text('Test void',exact=False).first).to_be_visible()
    page.get_by_role('button',name='Back',exact=True).click()
    page.get_by_role('button',name='Reports',exact=True).click()
    page.get_by_role('button',name='All time',exact=True).click()
    page.get_by_role('button',name='Generate report').click()
    expect(page.get_by_role('button',name='Download Excel')).to_be_visible()
    out=Path(os.environ.get('FINANCE_TEST_OUTPUT',tempfile.mkdtemp(prefix='finance-report-')))
    out.mkdir(parents=True,exist_ok=True)
    # Capture the actual generated Blob on the download anchor. The sandboxed
    # Chromium cannot finish filesystem downloads, so validate bytes and filename
    # without relying on its download manager. No mock of the report generator.
    page.evaluate('''() => {
      const blobs=new Map(), orig=URL.createObjectURL;
      URL.createObjectURL=function(blob){const url=orig.call(URL,blob);blobs.set(url,blob);return url;};
      document.addEventListener('click',e=>{
        const a=e.target;
        if(a instanceof HTMLAnchorElement && a.download && blobs.has(a.href)){
          e.preventDefault();
          const blob=blobs.get(a.href);
          blob.arrayBuffer().then(b=>{window.testReport={filename:a.download,bytes:Array.from(new Uint8Array(b))};blobs.delete(a.href);});
        }
      },true);
    }''')
    for label,name in [('Download Excel','test-cash.xlsx'),('Download PDF','test-cash.pdf')]:
        page.evaluate('window.testReport=null')
        page.once('dialog',lambda d:d.accept())
        page.get_by_role('button',name=label).click()
        page.wait_for_function('window.testReport!==null')
        report=page.evaluate('window.testReport')
        assert report['filename'].endswith(Path(name).suffix)
        (out/name).write_bytes(bytes(report['bytes']))
        assert (out/name).stat().st_size>0
    with zipfile.ZipFile(out/'test-cash.xlsx') as z:
        assert z.testzip() is None and 'Test gift' in z.read('xl/worksheets/sheet1.xml').decode()
        assert 'Test utilities' not in z.read('xl/worksheets/sheet1.xml').decode()
    assert (out/'test-cash.pdf').read_bytes().startswith(b'%PDF-1.4')
    ed,ep=open_for(EDITOR,{'width':390,'height':844})
    ep.get_by_role('button',name='Transactions',exact=True).click()
    expect(ep.get_by_role('button',name='Add income')).to_be_visible()
    assert ep.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
    ep.goto(URL+'home');expect(ep.get_by_role('link',name='Money manager')).to_be_visible()
    ordinary,op=open_for(ORDINARY,{'width':390,'height':844})
    expect(op.get_by_role('alert')).to_contain_text('authorized finance editors')
    expect(op.get_by_text('Test gift',exact=True)).to_have_count(0)
    ep.goto(URL+'money?section=transactions');expect(ep.get_by_text('Test gift',exact=True)).to_be_visible()
    ep.evaluate("window.dispatchEvent(new Event('offline'))")
    expect(ep.get_by_text('Financial records are available only while online.')).to_be_visible()
    expect(ep.get_by_text('Test gift',exact=True)).to_have_count(0)
    ordinary.close();ed.close();ctx.close();browser.close()
print('PASS: opening balance, income, expenses, Daanpeti, rejection, correction history, private receipt, void, PDF/XLSX bytes, editor/guest, mobile, offline.')
