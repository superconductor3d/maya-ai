// MAAT — Maya Ancient Assessment Truth language. Executable DSL.
function parseMaat(src){const claims=[];let cur=null;for(const raw of src.split(/\n/)){const l=raw.trim();if(!l||l.startsWith('#'))continue;let m;
 if(m=l.match(/^claim\s+"([^"]+)"\s*\{/)){cur={claim:m[1],evidence_for:[],evidence_against:[],connections:[]};claims.push(cur)}
 else if(l==='}'){cur=null}
 else if(cur){for(const mm of l.matchAll(/(source|date|verdict|confidence|ordinary|test|theory|evidence_for|evidence_against)\s+"([^"]*)"/g)){if(mm[1].startsWith('evidence'))cur[mm[1]].push(mm[2]);else cur[mm[1]]=mm[2]}const cm=l.match(/connects\s+"([^"]+)"\s+via\s+(\w+)/);if(cm)cur.connections.push({to:cm[1],type:cm[2]})}
 else if(cur&&(m=l.match(/^(evidence_for|evidence_against)\s+"([^"]*)"/))){cur[m[1]].push(m[2])}
 else if(cur&&(m=l.match(/^connects\s+"([^"]+)"\s+via\s+(\w+)/))){cur.connections.push({to:m[1],type:m[2]})}
 else throw new Error('MAAT parse: '+l)}
 for(const c of claims){if(!c.source||!c.verdict)throw new Error('Truth rule: claim needs source+verdict: '+c.claim)}
 return claims}
function queryMaat(claims,q){q=q.toLowerCase();return claims.filter(c=>JSON.stringify(c).toLowerCase().includes(q))}
function balanceMaat(c){return {peace:true,truth:!!c.source&&!!c.verdict,justice:c.evidence_against.length>0||c.verdict==='proven',balance:!!c.ordinary}}
if(typeof module!=='undefined')module.exports={parseMaat,queryMaat,balanceMaat};
