// Maya: original animation in its exact spot/size, fade edges only. No overlay, no scaling.
(function(){
  function fadeAnimation(){
    document.querySelectorAll('iframe').forEach(function(f){
      f.style.background='transparent';
      var mask='radial-gradient(ellipse 92% 92% at 50% 50%, #000 72%, transparent 100%)';
      f.style.webkitMaskImage=mask; f.style.maskImage=mask;
      try{
        var d=f.contentDocument; if(!d) return;
        if(d.body) d.body.style.background='transparent';
        if(d.documentElement) d.documentElement.style.background='transparent';
        d.querySelectorAll('img,video,canvas').forEach(function(el){
          el.style.opacity='1'; el.style.visibility='visible'; el.style.display='block';
          if(el.tagName==='IMG'&&!el.getAttribute('src')) el.src='anim/listening.webp';
          el.style.webkitMaskImage=mask; el.style.maskImage=mask;
        });
        if(!d.querySelector('img,video,canvas')&&d.body){
          var im=d.createElement('img'); im.src='anim/listening.webp'; im.alt='Maya animation';
          im.style.cssText='width:100%;height:100%;object-fit:cover;display:block;opacity:1';
          im.style.webkitMaskImage=mask; im.style.maskImage=mask;
          d.body.appendChild(im);
        }
      }catch(e){}
    });
  }
  fadeAnimation();
  setInterval(fadeAnimation,800);
  window.addEventListener('load',fadeAnimation);
  var subjects=['quantum physics','german','spanish','history','physics','chemistry','biology','mathematics','math','french','italian','japanese','chinese','astronomy','economics','philosophy','psychology','literature','geography','coding','programming'];
  function lessonTopic(text){
    var t=(text||'').toLowerCase();
    if(!/(lesson|teach|learn|study|course|class|create|make|start)/.test(t)) return null;
    for(var i=0;i<subjects.length;i++){ if(t.indexOf(subjects[i])>-1) return subjects[i].replace(/ /g,'-'); }
    var m=t.match(/(?:lesson|course|class)(?:\s+(?:on|about|in))?\s+([a-z][a-z ]{1,40})/);
    return m?m[1].trim().replace(/\s+/g,'-'):null;
  }
  function route(text,ev){
    var topic=lessonTopic(text);
    if(!topic) return false;
    if(ev){ ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); }
    location.href='lesson.html?topic='+encodeURIComponent(topic);
    return true;
  }
  document.addEventListener('click',function(ev){
    var btn=ev.target.closest&&ev.target.closest('button');
    if(!btn) return;
    var label=(btn.getAttribute('aria-label')||btn.textContent||'').toLowerCase();
    if(label.indexOf('send')<0 && btn.type!=='submit') return;
    var input=document.querySelector('input[type="text"],input:not([type]),textarea');
    if(input) route(input.value,ev);
  },true);
  document.addEventListener('keydown',function(ev){
    if(ev.key!=='Enter') return;
    var el=ev.target;
    if(el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA')) route(el.value,ev);
  },true);
})();
