// --- Maya file generator (PDF/Word/Excel/PowerPoint/CSV/TXT/MD/HTML/JSON) + Google connect ---
window.mayaFiles=(function(){
 var last=null;
 function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
 function slug(s){return (String(s||'maya-file').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'maya-file');}
 function crc32(bytes){var table=crc32.t;if(!table){table=crc32.t=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;table[n]=c>>>0;}}var crc=0xFFFFFFFF;for(var i=0;i<bytes.length;i++)crc=table[(crc^bytes[i])&255]^(crc>>>8);return (crc^0xFFFFFFFF)>>>0;}
 function zipStore(files){
  var enc=new TextEncoder(),chunks=[],central=[],offset=0;
  files.forEach(function(f){
   var name=enc.encode(f.name),data=typeof f.data==='string'?enc.encode(f.data):f.data,crc=crc32(data);
   var h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(8,0,true);h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,name.length,true);
   chunks.push(new Uint8Array(h.buffer),name,data);
   var c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
   central.push(new Uint8Array(c.buffer),name);offset+=30+name.length+data.length;
  });
  var centralSize=central.reduce(function(a,b){return a+b.length;},0);
  var end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,centralSize,true);end.setUint32(16,offset,true);
  return new Blob(chunks.concat(central,[new Uint8Array(end.buffer)]),{type:'application/zip'});
 }
 function wrap(text,width){var out=[];String(text||'').split(/\n/).forEach(function(line){if(!line.trim()){out.push('');return;}var words=line.split(/\s+/),cur='';words.forEach(function(w){if((cur+' '+w).trim().length>width){out.push(cur);cur=w;}else cur=(cur+' '+w).trim();});if(cur)out.push(cur);});return out;}
 function pdfBlob(title,text){
  var lines=[title,''].concat(wrap(text,92)),pages=[];
  for(var i=0;i<lines.length;i+=46)pages.push(lines.slice(i,i+46));
  if(!pages.length)pages=[['']];
  var objects=[],offsets=[];
  function clean(s){return String(s).replace(/[^\x20-\x7E]/g,'-').replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');}
  objects[1]='<< /Type /Catalog /Pages 2 0 R >>';
  objects[2]='<< /Type /Pages /Kids ['+pages.map(function(_,i){return (4+i*2)+' 0 R';}).join(' ')+'] /Count '+pages.length+' >>';
  objects[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach(function(page,pi){
   var content='BT /F1 12 Tf 54 742 Td 15 TL '+page.map(function(line,li){return (li?'T* ':'')+'('+clean(line)+') Tj';}).join(' ')+' ET';
   objects[4+pi*2]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+pi*2)+' 0 R >>';
   objects[5+pi*2]='<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream';
  });
  var pdf='%PDF-1.4\n';
  for(var n=1;n<objects.length;n++){offsets[n]=pdf.length;pdf+=n+' 0 obj\n'+objects[n]+'\nendobj\n';}
  var xref=pdf.length;pdf+='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
  for(var m=1;m<objects.length;m++)pdf+=String(offsets[m]).padStart(10,'0')+' 00000 n \n';
  pdf+='trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
  return new Blob([pdf],{type:'application/pdf'});
 }
 function docxBlob(title,text){
  var paras=['# '+title].concat(String(text||'').split(/\n/));
  var body=paras.map(function(line){
   var style='',size=24,bold='';
   if(/^# /.test(line)){style='<w:pStyle w:val="Heading1"/>';size=36;bold='<w:b/>';line=line.slice(2);}
   else if(/^## /.test(line)){style='<w:pStyle w:val="Heading2"/>';size=30;bold='<w:b/>';line=line.slice(3);}
   else if(/^[-*] /.test(line))line='• '+line.slice(2);
   return '<w:p><w:pPr>'+style+'<w:spacing w:after="140"/></w:pPr><w:r><w:rPr>'+bold+'<w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+esc(line)+'</w:t></w:r></w:p>';
  }).join('');
  var blob=zipStore([
   {name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'},
   {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'},
   {name:'word/_rels/document.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'},
   {name:'word/styles.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style></w:styles>'},
   {name:'word/document.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body></w:document>'}
  ]);
  return new Blob([blob],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
 }
 function rowsFrom(text){
  var lines=String(text||'').split(/\n/).map(function(x){return x.trim();}).filter(function(x){return x&&!/^\|?[\s:|-]+\|?$/.test(x);});
  return lines.map(function(line){
   if(line.indexOf('|')>-1)return line.replace(/^\||\|$/g,'').split('|').map(function(x){return x.trim();});
   if(line.indexOf(',')>-1)return line.split(',').map(function(x){return x.trim().replace(/^"|"$/g,'');});
   return [line];
  });
 }
 function colName(n){var s='';n++;while(n){var r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);}return s;}
 function xlsxBlob(title,text){
  var rows=rowsFrom(text);if(!rows.length)rows=[[title]];
  var sheet=rows.map(function(row,ri){return '<row r="'+(ri+1)+'">'+row.map(function(cell,ci){
   var num=/^-?\d+(\.\d+)?$/.test(cell);
   return num?'<c r="'+colName(ci)+(ri+1)+'"><v>'+cell+'</v></c>':'<c r="'+colName(ci)+(ri+1)+'" t="inlineStr"><is><t>'+esc(cell)+'</t></is></c>';
  }).join('')+'</row>';}).join('');
  var blob=zipStore([
   {name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'},
   {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
   {name:'xl/_rels/workbook.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'},
   {name:'xl/workbook.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>'},
   {name:'xl/worksheets/sheet1.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+sheet+'</sheetData></worksheet>'}
  ]);
  return new Blob([blob],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 }
 function pptxBlob(title,text){
  var chunks=String(text||'').split(/\n(?=## )/).filter(Boolean);
  if(!chunks.length)chunks=[text||title];
  var slides=[{title:title,body:'Made by Maya'}].concat(chunks.map(function(c){
   var lines=c.split(/\n/);return{title:(lines[0]||'Slide').replace(/^#+\s*/,''),body:lines.slice(1).join('\n')||lines[0]};
  })).slice(0,20);
  function slideXml(s){
   function box(id,name,x,y,cx,cy,txt,size){return '<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="'+name+'"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="'+x+'" y="'+y+'"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr><a:lstStyle/>'+String(txt).split(/\n/).map(function(line){return '<a:p><a:r><a:rPr lang="en-US" sz="'+size+'"/><a:t>'+esc(line.replace(/^[-*]\s*/,''))+'</a:t></a:r></a:p>';}).join('')+'</p:txBody></p:sp>';}
   return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'+box(2,'Title',685800,457200,10820400,1143000,s.title,4000)+box(3,'Body',685800,1828800,10820400,4114800,s.body,2400)+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
  }
  var files=[
   {name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'+slides.map(function(_,i){return '<Override PartName="/ppt/slides/slide'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>';}).join('')+'</Types>'},
   {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>'},
   {name:'ppt/_rels/presentation.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>'+slides.map(function(_,i){return '<Relationship Id="rId'+(i+2)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide'+(i+1)+'.xml"/>';}).join('')+'</Relationships>'},
   {name:'ppt/presentation.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+slides.map(function(_,i){return '<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>';}).join('')+'</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>'},
   {name:'ppt/slideMasters/slideMaster1.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" cy="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>'},
   {name:'ppt/slideMasters/_rels/slideMaster1.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>'},
   {name:'ppt/slideLayouts/slideLayout1.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>'},
   {name:'ppt/slideLayouts/_rels/slideLayout1.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>'},
   {name:'ppt/theme/theme1.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Maya"><a:themeElements><a:clrScheme name="Maya"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F497D"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2><a:accent1><a:srgbClr val="4F81BD"/></a:accent1><a:accent2><a:srgbClr val="C0504D"/></a:accent2><a:accent3><a:srgbClr val="9BBB59"/></a:accent3><a:accent4><a:srgbClr val="8064A2"/></a:accent4><a:accent5><a:srgbClr val="4BACC6"/></a:accent5><a:accent6><a:srgbClr val="F79646"/></a:accent6><a:hlink><a:srgbClr val="0000FF"/></a:hlink><a:folHlink><a:srgbClr val="800080"/></a:folHlink></a:clrScheme><a:fontScheme name="Maya"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme><a:fmtScheme name="Maya"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>'}
  ];
  slides.forEach(function(s,i){
   files.push({name:'ppt/slides/slide'+(i+1)+'.xml',data:slideXml(s)});
   files.push({name:'ppt/slides/_rels/slide'+(i+1)+'.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>'});
  });
  return new Blob([zipStore(files)],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
 }
 function makeBlob(type,title,text){
  if(type==='pdf')return pdfBlob(title,text);
  if(type==='docx')return docxBlob(title,text);
  if(type==='xlsx')return xlsxBlob(title,text);
  if(type==='pptx')return pptxBlob(title,text);
  if(type==='csv')return new Blob([rowsFrom(text).map(function(r){return r.map(function(c){return '"'+String(c).replace(/"/g,'""')+'"';}).join(',');}).join('\n')],{type:'text/csv'});
  if(type==='html')return new Blob(['<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>body{font-family:system-ui;max-width:760px;margin:auto;padding:28px;line-height:1.6;white-space:pre-wrap}</style></head><body><h1>'+esc(title)+'</h1>'+esc(text)+'</body></html>'],{type:'text/html'});
  if(type==='json'){var obj;try{obj=JSON.parse(text);}catch(e){obj={title:title,content:text};}return new Blob([JSON.stringify(obj,null,2)],{type:'application/json'});}
  if(type==='md')return new Blob(['# '+title+'\n\n'+text],{type:'text/markdown'});
  return new Blob([title+'\n\n'+text],{type:'text/plain'});
 }
 function typeFrom(prompt){
  var p=String(prompt).toLowerCase();
  if(/\bpdf\b/.test(p))return'pdf';
  if(/\b(word|docx|document|doc)\b/.test(p))return'docx';
  if(/\b(excel|xlsx|spreadsheet|sheet)\b/.test(p))return'xlsx';
  if(/\b(powerpoint|pptx|presentation|slides?)\b/.test(p))return'pptx';
  if(/\bcsv\b/.test(p))return'csv';
  if(/\bhtml\b/.test(p))return'html';
  if(/\bjson\b/.test(p))return'json';
  if(/\b(markdown|md)\b/.test(p))return'md';
  return'txt';
 }
 async function contentFor(prompt,type){
  var instruction='Create the full content for a '+type.toUpperCase()+' file. Reply with ONLY the file content, no explanation. First line is a clear title. Use ## headings and - bullets where helpful. '+(type==='xlsx'||type==='csv'?'Use a simple comma-separated table with a header row after the title. ':'')+(type==='pptx'?'Use ## for each slide title, short bullets under each. ':'')+'Request: '+prompt;
  var r=await fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:instruction})});
  var j=await r.json();var text=(j.reply||'').replace(/```[a-z]*\n?/gi,'').replace(/```/g,'').trim();
  if(!text)throw new Error('empty');
  var lines=text.split(/\n/);var title=lines[0].replace(/^#+\s*/,'').slice(0,90)||'Maya file';
  return{title:title,text:lines.slice(1).join('\n').trim()||text};
 }
 function showFile(file,title,text){
  last={file:file,title:title,text:text};
  var url=URL.createObjectURL(file);
  var d=window.mayaMiniBrowser('Maya file','<div style="padding:16px;color:#fff"><b style="font-size:19px">'+esc(file.name)+'</b><div style="color:#aaa;margin:6px 0 12px">'+Math.max(1,Math.round(file.size/1024))+' KB · ready</div><div style="max-height:180px;overflow:auto;white-space:pre-wrap;background:#0d0d0d;border:1px solid #333;border-radius:14px;padding:12px;line-height:1.5">'+esc((title+'\n\n'+text).slice(0,4000))+'</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px"><a href="'+url+'" download="'+esc(file.name)+'" style="padding:14px;border-radius:999px;background:#0a84ff;color:#fff;font-weight:900;text-align:center;text-decoration:none">Download</a><button id="mfShare" style="padding:14px;border-radius:999px;border:0;background:#32d74b;color:#062b12;font-weight:900">Send to Muse</button><button id="mfDrive" style="padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Save to Drive</button><button id="mfDoc" style="padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Make Google Doc</button></div><p style="color:#aaa;line-height:1.45">Send to Muse opens your phone share sheet — pick Muse / Messages to drop this file into the message section.</p></div>');
  d.querySelector('#mfShare').onclick=async function(){
   try{
    if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:title,text:'Maya made this file: '+file.name});speak('File sent to your share sheet.');}
    else{var a=document.createElement('a');a.href=url;a.download=file.name;a.click();speak('Share is not available here, so I downloaded it. Attach it in the Muse message section.');}
   }catch(e){if(e.name!=='AbortError')speak('Sharing did not finish. Tap Download, then attach it in Muse.');}
  };
  d.querySelector('#mfDrive').onclick=function(){window.mayaGoogle.saveToDrive(file);};
  d.querySelector('#mfDoc').onclick=function(){window.mayaGoogle.createDoc(title,text);};
 }
 async function generate(prompt,forcedType){
  var type=forcedType||typeFrom(prompt);
  speak('Making your '+type.toUpperCase()+' file now.');
  add(prompt,true);
  try{
   var c=await contentFor(prompt,type);
   var blob=makeBlob(type,c.title,c.text);
   var file=new File([blob],slug(c.title)+'.'+type,{type:blob.type});
   showFile(file,c.title,c.text);
   speak('Your '+type.toUpperCase()+' file is ready. Download it, save it to Drive, make a Google Doc, or tap Send to Muse.');
  }catch(e){
   var title='Maya file',text=prompt;
   var blob2=makeBlob(type,title,text);
   showFile(new File([blob2],slug(title)+'.'+type,{type:blob2.type}),title,text);
   speak('I made the file from your words. My writing brain did not answer, so check it before you use it.');
  }
 }
 function menu(prompt){
  var types=[['pdf','PDF'],['docx','Word'],['xlsx','Excel'],['pptx','PowerPoint'],['csv','CSV'],['txt','Text'],['md','Markdown'],['html','HTML'],['json','JSON']];
  var d=window.mayaMiniBrowser('Make a file','<div style="padding:16px;color:#fff"><b>What file do you need?</b><p style="color:#aaa">Type or say what goes in it, then pick a type. Or say: “Make a PDF about…”</p><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">'+types.map(function(t){return '<button data-type="'+t[0]+'" style="padding:15px 6px;border-radius:16px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">'+t[1]+'</button>';}).join('')+'</div></div>');
  d.querySelectorAll('button[data-type]').forEach(function(b){b.onclick=function(){
   var p=(q.value||'').trim()||prompt;
   if(!p){document.getElementById('talkSheet').style.display='block';q.focus();speak('Tell me what goes in the '+b.textContent+' file, then tap Files again.');return;}
   document.getElementById('talkSheet').style.display='none';generate(p,b.dataset.type);
  };});
 }
 return{generate:generate,menu:menu,makeBlob:makeBlob,last:function(){return last;},showFile:showFile};
})();

window.mayaGoogle=(function(){
 var token='',expires=0;
 var CORE='openid email profile https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/documents https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/presentations https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events';
 var GMAIL='openid email profile https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send';
 function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
 function loadGis(){return new Promise(function(resolve,reject){
  if(window.google&&google.accounts&&google.accounts.oauth2)return resolve();
  var sc=document.createElement('script');sc.src='https://accounts.google.com/gsi/client';sc.onload=resolve;sc.onerror=reject;document.head.appendChild(sc);
 });}
 async function connect(scope){
  await loadGis();
  return new Promise(function(resolve,reject){
   var client=google.accounts.oauth2.initTokenClient({client_id:window.MAYA_GOOGLE_CLIENT_ID,scope:scope||CORE,callback:function(r){
    if(r.error)return reject(new Error(r.error));
    token=r.access_token;expires=Date.now()+(r.expires_in||3600)*1000;
    sessionStorage.setItem('maya_google_token',token);sessionStorage.setItem('maya_google_expires',String(expires));
    resolve(token);
   }});
   client.requestAccessToken({prompt:token?'':'consent'});
  });
 }
 async function ensure(scope){
  token=token||sessionStorage.getItem('maya_google_token')||'';
  expires=expires||Number(sessionStorage.getItem('maya_google_expires')||0);
  if(token&&Date.now()<expires-60000)return token;
  return connect(scope);
 }
 async function api(url,options,scope){
  var t=await ensure(scope);options=options||{};options.headers=Object.assign({},options.headers||{},{Authorization:'Bearer '+t});
  var r=await fetch(url,options);var j=await r.json().catch(function(){return{};});
  if(!r.ok)throw new Error((j.error&&j.error.message)||('Google error '+r.status));
  return j;
 }
 function card(title,html){return window.mayaMiniBrowser(title,'<div style="padding:16px;color:#fff;line-height:1.55">'+html+'</div>');}
 function fail(e){card('Google','<b>That did not finish.</b><p style="color:#aaa">'+esc(e.message||e)+'</p><p style="color:#aaa">Tap Connect Google and allow access, then try again.</p>');speak('Google did not finish. Connect Google and allow access, then try again.');}
 async function connectCard(){
  var d=card('Connect Google','<b>Connect your Google account</b><p style="color:#aaa">Drive, Docs, Sheets, Slides, Calendar, and Gmail. Google asks you first. Maya never sees your password.</p><div style="display:grid;gap:10px"><button id="mgCore" style="padding:16px;border-radius:999px;border:0;background:#fff;color:#111;font-weight:900">Connect Drive / Docs / Sheets / Calendar</button><button id="mgGmail" style="padding:16px;border-radius:999px;border:0;background:#0a84ff;color:#fff;font-weight:900">Connect Gmail</button><button id="mgDrive" style="padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Show my Drive files</button><button id="mgInbox" style="padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Show my Gmail</button><button id="mgCal" style="padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Show my calendar</button></div>');
  d.querySelector('#mgCore').onclick=async function(){try{await connect(CORE);speak('Google is connected. Drive, Docs, Sheets, Slides, and Calendar are ready.');card('Google connected','<b>Connected ✅</b><p style="color:#aaa">Say “show my Drive files”, “make a Google Doc”, or “show my calendar”.</p>');}catch(e){fail(e);}};
  d.querySelector('#mgGmail').onclick=async function(){try{await connect(GMAIL);speak('Gmail is connected.');inbox('');}catch(e){fail(e);}};
  d.querySelector('#mgDrive').onclick=function(){driveList('');};
  d.querySelector('#mgInbox').onclick=function(){inbox('');};
  d.querySelector('#mgCal').onclick=function(){calendar();};
 }
 async function driveList(query){
  try{
   speak('Opening your Drive.');
   var qy=query?"name contains '"+query.replace(/'/g,"\\'")+"' and trashed=false":'trashed=false';
   var j=await api('https://www.googleapis.com/drive/v3/files?pageSize=20&orderBy=modifiedTime desc&fields=files(id,name,mimeType,modifiedTime,webViewLink)&q='+encodeURIComponent(qy));
   var files=j.files||[];
   card('Google Drive',files.length?files.map(function(f){return '<p><a href="'+esc(f.webViewLink||'#')+'" target="_blank" style="color:#0a84ff;font-weight:800">'+esc(f.name)+'</a><br><span style="color:#aaa">'+esc(f.mimeType.replace('application/vnd.google-apps.','Google '))+'</span></p>';}).join(''):'No files found.');
   speak('Here are your Drive files.');
  }catch(e){fail(e);}
 }
 async function saveToDrive(file){
  try{
   speak('Saving to your Drive.');
   var meta={name:file.name,mimeType:file.type};
   var form=new FormData();form.append('metadata',new Blob([JSON.stringify(meta)],{type:'application/json'}));form.append('file',file);
   var j=await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',{method:'POST',body:form});
   card('Saved to Drive','<b>'+esc(j.name)+'</b><p><a href="'+esc(j.webViewLink||'#')+'" target="_blank" style="color:#0a84ff;font-weight:900">Open in Drive</a></p>');
   speak('Saved to your Google Drive.');
  }catch(e){fail(e);}
 }
 async function createDoc(title,text){
  try{
   speak('Making your Google Doc.');
   var doc=await api('https://docs.googleapis.com/v1/documents',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:title||'Maya document'})});
   await api('https://docs.googleapis.com/v1/documents/'+doc.documentId+':batchUpdate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requests:[{insertText:{location:{index:1},text:(title||'Maya document')+'\n\n'+(text||'')}}]})});
   card('Google Doc ready','<b>'+esc(title)+'</b><p><a href="https://docs.google.com/document/d/'+doc.documentId+'/edit" target="_blank" style="color:#0a84ff;font-weight:900">Open Google Doc</a></p>');
   speak('Your Google Doc is ready.');
  }catch(e){fail(e);}
 }
 async function createSheet(title,text){
  try{
   var rows=String(text||'').split(/\n/).filter(Boolean).map(function(line){return line.split(',').map(function(x){return x.trim();});});
   var sheet=await api('https://sheets.googleapis.com/v4/spreadsheets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({properties:{title:title||'Maya sheet'}})});
   if(rows.length)await api('https://sheets.googleapis.com/v4/spreadsheets/'+sheet.spreadsheetId+'/values/A1?valueInputOption=USER_ENTERED',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({values:rows})});
   card('Google Sheet ready','<p><a href="'+esc(sheet.spreadsheetUrl)+'" target="_blank" style="color:#0a84ff;font-weight:900">Open Google Sheet</a></p>');
   speak('Your Google Sheet is ready.');
  }catch(e){fail(e);}
 }
 function header(msg,name){var h=((msg.payload||{}).headers||[]).find(function(x){return x.name.toLowerCase()===name;});return h?h.value:'';}
 async function inbox(query){
  try{
   speak('Opening your Gmail.');
   var j=await api('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10'+(query?'&q='+encodeURIComponent(query):''),{},GMAIL);
   var ids=(j.messages||[]).map(function(m){return m.id;});
   if(!ids.length){card('Gmail','No email found.');speak('No email found.');return;}
   var msgs=[];
   for(var i=0;i<ids.length;i++)msgs.push(await api('https://gmail.googleapis.com/gmail/v1/users/me/messages/'+ids[i]+'?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date',{},GMAIL));
   card('Gmail',msgs.map(function(m){return '<p><b>'+esc(header(m,'subject')||'(no subject)')+'</b><br><span style="color:#aaa">'+esc(header(m,'from'))+'</span><br>'+esc(m.snippet||'')+'</p>';}).join(''));
   speak('Here is your email.');
  }catch(e){fail(e);}
 }
 function emailForm(to,subject,body){
  var d=card('Send email','<label style="color:#aaa">To</label><input id="mgTo" value="'+esc(to||'')+'" style="width:100%;margin:6px 0 12px;background:#0d0d0d;border:1px solid #333;color:#fff;border-radius:14px;padding:14px"><label style="color:#aaa">Subject</label><input id="mgSubject" value="'+esc(subject||'')+'" style="width:100%;margin:6px 0 12px;background:#0d0d0d;border:1px solid #333;color:#fff;border-radius:14px;padding:14px"><label style="color:#aaa">Message</label><textarea id="mgBody" rows="6" style="width:100%;margin:6px 0 12px;background:#0d0d0d;border:1px solid #333;color:#fff;border-radius:14px;padding:14px">'+esc(body||'')+'</textarea><button id="mgSend" style="width:100%;padding:16px;border-radius:999px;border:0;background:#0a84ff;color:#fff;font-weight:900">Send this email</button><p style="color:#aaa">Nothing sends until you tap Send.</p>');
  d.querySelector('#mgSend').onclick=async function(){
   try{
    var raw='To: '+d.querySelector('#mgTo').value+'\r\nSubject: '+d.querySelector('#mgSubject').value+'\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n'+d.querySelector('#mgBody').value;
    var encoded=btoa(unescape(encodeURIComponent(raw))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    await api('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({raw:encoded})},GMAIL);
    card('Email sent','<b>Sent ✅</b>');speak('Email sent.');
   }catch(e){fail(e);}
  };
 }
 async function calendar(){
  try{
   var now=new Date().toISOString();
   var j=await api('https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=10&timeMin='+encodeURIComponent(now));
   var items=j.items||[];
   card('Calendar',items.length?items.map(function(e){var when=(e.start&&(e.start.dateTime||e.start.date))||'';return '<p><b>'+esc(e.summary||'(no title)')+'</b><br><span style="color:#aaa">'+esc(when?new Date(when).toLocaleString():when)+'</span></p>';}).join(''):'Nothing coming up.');
   speak('Here is your calendar.');
  }catch(e){fail(e);}
 }
 return{connect:connect,connectCard:connectCard,driveList:driveList,saveToDrive:saveToDrive,createDoc:createDoc,createSheet:createSheet,inbox:inbox,emailForm:emailForm,calendar:calendar};
})();

window.mayaRouteFilesGoogle=function(message){
 var m=String(message||'');
 if(/connect (my )?google|connect (my )?(gmail|drive|docs|email)/i.test(m)){add(m,true);window.mayaGoogle.connectCard();return true;}
 if(/show (my )?(drive|google drive)|search (my )?drive/i.test(m)){add(m,true);window.mayaGoogle.driveList(m.replace(/.*(drive|for)\s*/i,'').trim());return true;}
 if(/show (my )?(gmail|email|inbox)|check (my )?(gmail|email|inbox)|search (my )?(gmail|email)/i.test(m)){add(m,true);window.mayaGoogle.inbox(/search/i.test(m)?m.replace(/.*(email|gmail)( for)?\s*/i,'').trim():'');return true;}
 if(/send (an )?email|write (an )?email/i.test(m)){add(m,true);var to=(m.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)||[''])[0];window.mayaGoogle.emailForm(to,'',m);return true;}
 if(/show (my )?calendar|what.*on my calendar/i.test(m)){add(m,true);window.mayaGoogle.calendar();return true;}
 if(/google doc/i.test(m)&&/(make|create|write|turn|save)/i.test(m)){
  add(m,true);var last=window.mayaFiles.last();
  if(last)window.mayaGoogle.createDoc(last.title,last.text);
  else window.mayaFiles.generate(m,'docx');
  return true;
 }
 if(/(make|generate|create|write|build|give me).*\b(pdf|word|docx|document|excel|xlsx|spreadsheet|powerpoint|pptx|presentation|slides?|csv|text file|markdown|html file|json file)\b/i.test(m)||/\bas a (pdf|word|docx|excel|xlsx|powerpoint|pptx|csv)\b/i.test(m)){
  window.mayaFiles.generate(m);return true;
 }
 return false;
};
(function(){
 var filesBtn=document.getElementById('filesBtn');
 if(filesBtn)filesBtn.onclick=function(){document.getElementById('talkSheet').style.display='none';window.mayaFiles.menu((q.value||'').trim());};
 var googleBtn=document.getElementById('googleBtn');
 if(googleBtn)googleBtn.onclick=function(){document.getElementById('talkSheet').style.display='none';window.mayaGoogle.connectCard();};
})();

// --- Maya small browser window inside her message feed ---
window.mayaBrowser=function(input){
 var raw=String(input||'').trim();
 var url=/^https?:\/\//i.test(raw)?raw:(/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(raw)?'https://'+raw:'https://duckduckgo.com/?q='+encodeURIComponent(raw||'Maya AI'));
 var d=window.mayaMiniBrowser('Maya browser',
  '<div style="display:flex;gap:8px;padding:10px;background:#111"><input id="mbUrl" value="'+url.replace(/"/g,'&quot;')+'" style="flex:1;min-width:0;background:#0d0d0d;border:1px solid #333;color:#fff;border-radius:999px;padding:11px 14px"><button id="mbGo" style="border:0;border-radius:999px;background:#0a84ff;color:#fff;font-weight:900;padding:0 18px">Go</button></div>'+
  '<iframe id="mbFrame" src="'+url.replace(/"/g,'&quot;')+'" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" style="width:100%;height:340px;border:0;background:#fff;display:block"></iframe>'+
  '<div style="display:flex;gap:10px;padding:12px;background:#111"><a id="mbOpen" href="'+url.replace(/"/g,'&quot;')+'" target="_blank" style="flex:1;padding:13px;border-radius:999px;background:#0a84ff;color:#fff;font-weight:900;text-align:center;text-decoration:none">Open full</a><button id="mbReload" style="flex:1;padding:13px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Reload</button></div>'+
  '<p style="color:#aaa;padding:0 14px 12px;margin:0;line-height:1.45">Some sites block small windows. If it stays blank, tap Open full.</p>');
 function go(){
  var v=d.querySelector('#mbUrl').value.trim();
  var next=/^https?:\/\//i.test(v)?v:(/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v)?'https://'+v:'https://duckduckgo.com/?q='+encodeURIComponent(v));
  d.querySelector('#mbUrl').value=next;d.querySelector('#mbFrame').src=next;d.querySelector('#mbOpen').href=next;
 }
 d.querySelector('#mbGo').onclick=go;
 d.querySelector('#mbUrl').onkeydown=function(e){if(e.key==='Enter')go();};
 d.querySelector('#mbReload').onclick=function(){var f=d.querySelector('#mbFrame');f.src=f.src;};
 speak('Browser is open in my message feed.');
 return d;
};
(function(){
 var oldRoute=window.mayaRouteFilesGoogle;
 window.mayaRouteFilesGoogle=function(message){
  var m=String(message||'');
  if(/^(open|show|browse|go to)\s+(the\s+)?(browser|website|site|page)\b/i.test(m)||/^open\s+https?:\/\//i.test(m)||/^browse\s+/i.test(m)){
   add(m,true);
   window.mayaBrowser(m.replace(/^(open|show|browse|go to)\s+(the\s+)?(browser|website|site|page)?\s*/i,'').trim());
   return true;
  }
  return oldRoute?oldRoute(message):false;
 };
 var b=document.getElementById('browserBtn');
 if(b)b.onclick=function(){document.getElementById('talkSheet').style.display='none';window.mayaBrowser((q.value||'').trim());};
})();
