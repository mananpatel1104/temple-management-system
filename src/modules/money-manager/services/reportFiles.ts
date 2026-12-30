// Dependency-free downloads. XLSX uses OOXML + uncompressed ZIP; PDF embeds rendered pages.
const encoder=new TextEncoder();
const utf8=(s:string)=>encoder.encode(s);
function combine(parts:Uint8Array[]) {
 const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
 let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;
}
function crc32(bytes:Uint8Array) {
 let crc=0xffffffff;
 for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 return (crc^0xffffffff)>>>0;
}
function header(size:number,values:[number,number,2|4][]) {
 const h=new Uint8Array(size),d=new DataView(h.buffer);
 for(const [at,v,width] of values){if(width===2)d.setUint16(at,v,true);else d.setUint32(at,v,true);}return h;
}
function zip(files:Record<string,string>) {
 const local:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0;
 for(const [name,text] of Object.entries(files)){
  const n=utf8(name),data=utf8(text),crc=crc32(data);
  const l=header(30,[[0,0x04034b50,4],[4,20,2],[10,0,2],[12,33,2],[14,crc,4],[18,data.length,4],[22,data.length,4],[26,n.length,2]]);
  const c=header(46,[[0,0x02014b50,4],[4,20,2],[6,20,2],[14,33,2],[16,crc,4],[20,data.length,4],[24,data.length,4],[28,n.length,2],[42,offset,4]]);
  local.push(l,n,data);central.push(c,n);offset+=l.length+n.length+data.length;
 }
 const directory=combine(central),count=Object.keys(files).length;
 return combine([...local,directory,header(22,[[0,0x06054b50,4],[8,count,2],[10,count,2],[12,directory.length,4],[16,offset,4]])]);
}
const xml=(v:string)=>Array.from(v).filter(c=>{const n=c.codePointAt(0)!;return n===9||n===10||n===13||(n>=32&&n<=0xd7ff)||(n>=0xe000&&n<=0xfffd)||(n>=0x10000&&n<=0x10ffff);}).join('').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
export type ReportCell=string|number;
export function buildXlsx(rows:ReportCell[][]) {
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const rowXml=rows.map((row,r)=>'<row r="'+(r+1)+'">'+row.map((value,c)=>{
  let col='',i=c+1;while(i){i--;col=String.fromCharCode(65+i%26)+col;i=Math.floor(i/26);}
  const ref=col+(r+1);
  return typeof value==='number'&&Number.isFinite(value)?'<c r="'+ref+'"><v>'+value+'</v></c>':
   '<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(String(value))+'</t></is></c>';
 }).join('')+'</row>').join('');
 return zip({
  '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  '_rels/.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml':'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="'+ns+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Cash report" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml':'<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="'+ns+'"><cols><col min="1" max="1" width="24" customWidth="1"/><col min="2" max="5" width="19" customWidth="1"/><col min="6" max="10" width="36" customWidth="1"/></cols><sheetData>'+rowXml+'</sheetData></worksheet>',
 });
}
export function pdfFromImages(images:{bytes:Uint8Array;width:number;height:number}[]) {
 if(!images.length)throw Error('Empty report');
 const chunks:Uint8Array[]=[];let size=0;
 const push=(v:string|Uint8Array)=>{const b=typeof v==='string'?utf8(v):v;chunks.push(b);size+=b.length;};
 const offsets:number[]=[0];
 push('%PDF-1.4\n%');
 push(new Uint8Array([0xe2,0xe3,0xcf,0xd3,10]));
 function obj(id:number,body: (string|Uint8Array)[]) {offsets[id]=size;push(id+' 0 obj\n');for(const p of body)push(p);push('\nendobj\n');}
 obj(1,['<< /Type /Catalog /Pages 2 0 R >>']);
 obj(2,['<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+3*i)+' 0 R').join(' ')+'] >>']);
 images.forEach((image,i)=>{
  const id=3+3*i,content='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
  obj(id,['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>']);
  obj(id+1,['<< /Type /XObject /Subtype /Image /Width '+image.width+' /Height '+image.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.bytes.length+' >>\nstream\n',image.bytes,'\nendstream']);
  obj(id+2,['<< /Length '+utf8(content).length+' >>\nstream\n',content,'endstream']);
 });
 const start=size,n=offsets.length;
 push('xref\n0 '+n+'\n0000000000 65535 f \n');
 for(let i=1;i<n;i++)push(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 push('trailer\n<< /Size '+n+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return combine(chunks);
}
export interface PdfReport {title:string;period:string;summary:string[];rows:{heading:string;details:string[]}[];pageLabel:string}
export async function buildPdf(report:PdfReport) {
 // Rasterize text using the browser's installed language fonts; still a real, paginated PDF.
 if(report.rows.length>500)throw Error('pdf_limit');
 await document.fonts.ready;
 const width=1240,height=1754,pad=75,limit=height-95;
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('PDF unavailable');
 const images:{bytes:Uint8Array;width:number;height:number}[]=[];
 let y=0;
 const line=(text:string,size=27,bold=false,color='#302b27')=>{
  ctx.font=(bold?'600 ':'400 ')+size+'px "Noto Sans Gujarati", "Noto Sans Devanagari", Arial, sans-serif';ctx.fillStyle=color;
  ctx.fillText(text,pad,y);y+=Math.round(size*1.45);
 };
 const startPage=()=>{
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,width,height);ctx.fillStyle='#ad5c21';ctx.fillRect(0,0,width,15);
  y=100;line(report.title,39,true,'#713d19');line(report.period,27,false,'#64584f');y+=20;
 };
 const finish=async()=>{
  ctx.font='24px Arial, sans-serif';ctx.fillStyle='#64584f';ctx.fillText(report.pageLabel+' '+(images.length+1),pad,height-45);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PDF unavailable')),'image/jpeg',0.86));
  images.push({bytes:new Uint8Array(await blob.arrayBuffer()),width,height});
 };
 const wrap=(text:string,size:number,bold=false):string[]=>{
  ctx.font=(bold?'600 ':'400 ')+size+'px "Noto Sans Gujarati", "Noto Sans Devanagari", Arial, sans-serif';
  const out:string[]=[];
  for(const paragraph of text.replace(/\r/g,'').split('\n')){
   let current='';
   for(const word of paragraph.split(/\s+/)){
    const next=current?current+' '+word:word;
    if(ctx.measureText(next).width>width-2*pad&&current){out.push(current);current='';}
    if(ctx.measureText(word).width>width-2*pad){
     for(const ch of Array.from(word)){if(ctx.measureText(current+ch).width>width-2*pad&&current){out.push(current);current='';}current+=ch;}
    }else current=current?current+' '+word:word;
   }
   out.push(current);
  }
  return out;
 };
 const render=async(text:string,size=26,bold=false)=>{
  for(const segment of wrap(text,size,bold)){if(y+size*1.5>limit){await finish();startPage();}line(segment,size,bold);}
 };
 startPage();
 for(const s of report.summary)await render(s,28,true);
 y+=20;
 for(const row of report.rows){
  if(y+100>limit){await finish();startPage();}
  ctx.strokeStyle='#decfba';ctx.beginPath();ctx.moveTo(pad,y-34);ctx.lineTo(width-pad,y-34);ctx.stroke();
  await render(row.heading,28,true);
  for(const detail of row.details)if(detail)await render(detail);
  y+=14;
 }
 await finish();
 return pdfFromImages(images);
}
export function downloadReport(bytes:Uint8Array,filename:string,mime:string) {
 const url=URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer],{type:mime}));
 const link=document.createElement('a');link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
