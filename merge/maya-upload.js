/* Upload files + photos in Talk sheet, through browser scene. */
window.mayaUpload=(function(){
 function handle(files){
  [].slice.call(files||[]).forEach(function(file){
   var url=URL.createObjectURL(file);
   if(/^image\//.test(file.type)){
    var d=document.createElement('div');d.style.cssText='padding:12px';
    d.innerHTML='<img src="'+url+'" style="width:100%;border-radius:14px"><div style="margin-top:8px">'+file.name+'</div>';
    if(window.mayaCard)window.mayaCard('📷 Photo',d);
    var reader=new FileReader();
    reader.onload=function(){
     var base64=String(reader.result).split(',')[1];
     fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-gemini',
      {method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({message:'Describe this photo in plain simple words. What is in it?',imageBase64:base64,mimeType:file.type})})
     .then(function(r){return r.json();}).then(function(j){
      var reply=(j&&j.reply)||'Photo received. Ask me about it.';
      add(reply);speak(reply);})
     .catch(function(){add('Photo received. Ask me about it.');});
    };
    reader.readAsDataURL(file);
   }else{
    add('File received: '+file.name+' ('+Math.round(file.size/1024)+' KB)');
    if(/text|json|csv|markdown/.test(file.type)||/\.(txt|md|csv|json)$/i.test(file.name)){
     file.text().then(function(text){
      window.mayaLastUpload={name:file.name,text:text};
      add(text.slice(0,1200));
      speak('I read '+file.name+'. Ask me to summarize it, make a PDF, or read it out loud.');});
    }else{
     window.mayaLastUpload={name:file.name,url:url};
     var d2=document.createElement('div');d2.style.cssText='padding:12px';
     d2.innerHTML='<a href="'+url+'" download="'+file.name+'" style="color:#0a84ff;font-weight:900">Download '+file.name+'</a>';
     if(window.mayaCard)window.mayaCard('📄 File',d2);
    }
   }
  });
 }
 function install(){
  var form=document.getElementById('f');if(!form||document.getElementById('mayaUploadBtn'))return;
  var input=document.createElement('input');
  input.type='file';input.id='mayaUploadInput';input.multiple=true;
  input.accept='image/*,video/*,audio/*,.pdf,.txt,.md,.csv,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx';
  input.style.display='none';
  input.onchange=function(){handle(input.files);input.value='';};
  var btn=document.createElement('button');
  btn.type='button';btn.id='mayaUploadBtn';btn.textContent='＋';
  btn.setAttribute('aria-label','Upload files and photos');
  btn.style.cssText='background:#1c1c1c;color:#fff;font-size:24px;border:0;border-radius:999px;width:52px;height:52px;flex:none;cursor:pointer';
  btn.onclick=function(){input.click();};
  form.insertBefore(btn,form.firstChild);form.appendChild(input);
 }
 install();setTimeout(install,1000);setTimeout(install,3000);
 return{handle:handle,install:install};
})();
