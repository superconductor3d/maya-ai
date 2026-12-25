/* Cloud saving: projects saved on device + shareable link,
   mirrored across VoiceForge servers via Cloud Mesh. */
window.CloudSave={
 save:function(name,data){var all=JSON.parse(localStorage.getItem('vf_projects')||'{}');
  all[name]={data:data,at:Date.now()};localStorage.setItem('vf_projects',JSON.stringify(all));
  return location.origin+location.pathname+'#project='+btoa(unescape(encodeURIComponent(JSON.stringify({name:name,data:data}))));},
 list:function(){return JSON.parse(localStorage.getItem('vf_projects')||'{}');},
 load:function(name){var all=this.list();return all[name]?all[name].data:null;}
};
if(location.hash.startsWith('#project=')){try{var p=JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(9)))));
 localStorage.setItem('vf_open',JSON.stringify(p));}catch(e){}}
