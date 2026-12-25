/* Cloud Mesh — every project organized separately, all servers at once.
   GitHub = source/storage origin. Cloudflare = edge copies.
   Railway = compute + Tor onion. Mesh pings every host, picks the
   fastest live copy per project, falls back automatically. */
(function(){
'use strict';
var PROJECTS={
 'Tor CodePen':[
  {host:'GitHub Pages',url:'https://superconductor3d.github.io/maya-ai/tor-codepen.html',role:'storage origin'},
  {host:'Cloudflare',url:'https://tor-codepen.pages.dev/',role:'edge copy'},
  {host:'Railway',url:'https://tor-codepen-production.up.railway.app/',role:'compute + onion'},
  {host:'InfinityFree',url:'https://superconductor3d.infinityfreeapp.com/',role:'free hosting'},
  {host:'Tor onion',url:'http://ct2otetn3nwqnvas3vqtakattuvsrlxqsqepkc4zc6fqgrsyeqf466ad.onion/',role:'tor only'}],
 'Maya':[
  {host:'GitHub Pages',url:'https://superconductor3d.github.io/maya-ai/',role:'storage origin'},
  {host:'Cloudflare',url:'https://maya-ai-chl.pages.dev/',role:'edge copy'}],
 'Black Dollar':[
  {host:'GitHub Pages',url:'https://superconductor3d.github.io/black-dollar/',role:'storage origin'},
  {host:'Cloudflare',url:'https://black-dollar.pages.dev/',role:'edge copy'}],
 'Syfy Shooter':[
  {host:'GitHub Pages',url:'https://superconductor3d.github.io/openrw/',role:'storage origin'}],
 'Black Star':[
  {host:'GitHub Pages',url:'https://superconductor3d.github.io/black-star/',role:'storage origin'}],
 'Charlie Ornamental':[
  {host:'GitHub Pages',url:'https://charlieornamental.github.io/',role:'storage origin'}]
};
function ping(url){
  var t0=performance.now();
  return fetch(url,{mode:'no-cors',cache:'no-store'})
    .then(function(){return Math.round(performance.now()-t0);})
    .catch(function(){return -1;});
}
function checkAll(){
  var jobs=[];
  Object.keys(PROJECTS).forEach(function(name){
    PROJECTS[name].forEach(function(h){
      jobs.push(ping(h.url).then(function(ms){h.ms=ms;h.live=ms>=0;}));
    });
  });
  return Promise.all(jobs).then(function(){return PROJECTS;});
}
function fastest(name){
  var list=(PROJECTS[name]||[]).filter(function(h){return h.live;});
  list.sort(function(a,b){return a.ms-b.ms;});
  return list[0]||(PROJECTS[name]||[])[0];
}
window.CloudMesh={projects:PROJECTS,checkAll:checkAll,fastest:fastest,ping:ping};
})();
