/* Light tools: websites, links, uploads. Does not touch Maya scene/voice. */
(function(){
 var form=document.getElementById('f');
 if(form&&!document.getElementById('mayaUploadBtn')){
  var input=document.createElement('input');input.type='file';input.multiple=true;
  input.accept='image/*,video/*,audio/*,.pdf,.txt,.md,.csv,.json';
  input.style.display='none';
  input.onchange=function(){
   [].slice.call(input.files).forEach(function(file){
    var url=URL.createObjectURL(file);
    if(window.add)add('Uploaded: '+file.name);
    if(/^image\//.test(file.type)&&window.mayaCard){
     var d=document.createElement('div');d.innerHTML='<img src="'+url+'" style="width:100%;border-radius:14px">';
     mayaCard('Photo',d);
    }
    if(/text|json|csv/.test(file.type))file.text().then(function(t){if(window.add)add(t.slice(0,1000));});
   });
  };
  var btn=document.createElement('button');btn.type='button';btn.id='mayaUploadBtn';btn.textContent='＋';
  btn.style.cssText='background:#1c1c1c;color:#fff;border:0;border-radius:999px;width:52px;height:52px;font-size:24px;flex:none';
  form.appendChild(input);document.addEventListener('paste',function(e){if(e.clipboardData&&e.clipboardData.files.length){input.files=e.clipboardData.files;input.onchange();}});window.mayaUploadOpen=function(){input.click();};
 }
 var oldRoute=window.mayaRoute;
 window.mayaRoute=function(m){
  var url=m&&m.match(/https?:\/\/[^\s]+/);
  if(url&&(/(check|open|look|read|website|link)/i.test(m)||url[0]===m.trim())){
   if(window.add)add('Checking '+url[0]);
   if(window.mayaMiniBrowser)mayaMiniBrowser('Website','<iframe src="'+url[0]+'" style="width:100%;height:320px;border:0"></iframe><p><a href="'+url[0]+'" target="_blank">Open full</a></p>');
   else window.open(url[0],'_blank');
   if(window.speak)speak('I opened that website for you.');
   return true;
  }
  return oldRoute?oldRoute(m):false;
 };
})();
