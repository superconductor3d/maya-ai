// Maya: original listening/talking animation, exact same spot/size, fade edges only. No overlay, no scaling.
(function(){
  function fadeAnimation(){
    document.querySelectorAll('iframe').forEach(function(f){
      f.style.background='transparent';
      var mask='radial-gradient(ellipse 92% 92% at 50% 50%, #000 72%, transparent 100%)';
      f.style.webkitMaskImage=mask; f.style.maskImage=mask;
      var speaking=window.speechSynthesis&&speechSynthesis.speaking;
      var want=speaking?'anim/talking.webp':'anim/listening.webp';
      var src=f.getAttribute('src')||'';
      if(src.indexOf('anim/')<0 || (src!==want && src.indexOf('anim/')===0)){
        if(src!==want) f.setAttribute('src',want);
      }
    });
  }
  fadeAnimation();
  setInterval(fadeAnimation,600);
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
