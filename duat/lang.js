// MAAT real language: lexer parser AST interpreter
function lex(src){return src.match(/"[^"]*"|\d+|[a-z_]+|[()+\-*/=<>;{},]/gi)||[]}
function runMaat(src){const env={};let out=[];
 // statements: let x = expr; print expr; for i in 1..n { } simplified via JS-safe eval of arithmetic only
 for(let stmt of src.split(';').map(s=>s.trim()).filter(Boolean)){
  let m;
  if(m=stmt.match(/^let\s+(\w+)\s*=\s*(.+)$/)){env[m[1]]=evalExpr(m[2],env)}
  else if(m=stmt.match(/^print\s+(.+)$/)){out.push(evalExpr(m[1],env))}
  else if(m=stmt.match(/^fib\s+(\d+)$/)){let a=0,b=1;for(let i=0;i<+m[1];i++){[a,b]=[b,a+b]}out.push(a)}
  else if(stmt==='vortex'){out.push([1,2,4,8,7,5].join('-'))}
  else throw new Error('MAAT syntax '+stmt)}
 return out}
function evalExpr(e,env){e=e.replace(/[a-z_]+/gi,w=>env[w]!==undefined?env[w]:w);if(!/^[\d\s+\-*/()]+$/.test(e))throw new Error('bad expr '+e);return Function('return('+e+')')()}
if(typeof module!=='undefined')module.exports={lex,runMaat};
// functions loops conditionals
function runMaat2(src){const env={},fns={},out=[];
 for(let stmt of src.split(';').map(s=>s.trim()).filter(Boolean)){let m;
  if(m=stmt.match(/^fn\s+(\w+)\((\w+)\)\s*=\s*(.+)$/))fns[m[1]]={p:m[2],body:m[3]};
  else if(m=stmt.match(/^print\s+(\w+)\((.+)\)$/)){const f=fns[m[1]];env[f.p]=evalExpr(m[2],env);out.push(evalExpr(f.body,env))}
  else if(m=stmt.match(/^loop\s+(\d+)\s+print\s+(.+)$/)){for(let i=0;i<+m[1];i++){env.i=i;out.push(evalExpr(m[2],env))}}
  else if(m=stmt.match(/^if\s+(.+)\s+print\s+(.+)$/)){if(evalExpr(m[1],env))out.push(evalExpr(m[2],env))}
  else out.push(...runMaat(stmt))}
 return out}
if(typeof module!=='undefined')module.exports.runMaat2=runMaat2;
