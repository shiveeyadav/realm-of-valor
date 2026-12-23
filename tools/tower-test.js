// Tower API test: node tools/tower-test.js (server on :3931)
const B='http://localhost:3931/api/'; let T='';
const call=async(p,b)=>{const r=await fetch(B+p,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(T?{Authorization:'Bearer '+T}:{})},body:b===undefined?undefined:JSON.stringify(b)});return {s:r.status,j:await r.json().catch(()=>null)}};
let pass=0,fail=0; const ok=(n,c,i='')=>{c?pass++:fail++; console.log((c?'PASS ':'FAIL ')+n+(i?' — '+i:''))};
(async()=>{
 let r=await call('register',{username:'towr'+Date.now()%1e5,email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'tower123'}); T=r.j.token;
 r=await call('tower'); ok('tower view',r.j.tower.floor===0&&r.j.tower.next.floor===1&&r.j.tower.next.enemies.length>=2);
 r=await call('tower/bless',{id:'atk'}); ok('no blessing without win',r.s===400);
 let floors=0, gems0=(await call('me')).j.state?.gems;
 for(let i=0;i<40;i++){
   const s=await call('tower/start',{}); if(s.s!==200){ ok('start floor '+(floors+1),false,s.j.error); break; }
   const f=await call('battle/finish',{battleId:s.j.battleId,casts:[]});
   if(!f.j.win && f.j.tower.revived===undefined && globalThis.rv){ ok('second loss ends climb for today',f.j.tower.dead&&!f.j.tower.canRevive); break; }
   if(!f.j.win){ globalThis.rv=1; ok('loss ends climb',f.j.tower.dead&&f.j.tower.canRevive,JSON.stringify({win:f.j.win,err:f.j.error,dead:f.j.tower&&f.j.tower.dead,fl:floors})); 
     const again=await call('tower/start',{}); ok('cannot climb when fallen',again.s===400);
     const rv=await call('tower/revive',{}); ok('revive',rv.s===200&&!rv.j.tower.dead, rv.j.error||'');
     const rv2=await call('tower/revive',{}); ok('only one revive',rv2.s===400); 
     const s2=await call('tower/start',{}); const f2=await call('battle/finish',{battleId:s2.j.battleId,casts:[]}); if(f2.j.win){floors++; if(f2.j.blessings) await call('tower/bless',{id:f2.j.blessings[0].id});} else break; continue; }
   floors++; if(f.j.blessings){ ok('3 blessings offered',f.j.blessings.length===3); 
     const blocked=await call('tower/start',{}); if(floors===1) ok('must pick blessing first',blocked.s===400);
     const b=await call('tower/bless',{id:f.j.blessings[0].id}); if(floors===1) ok('bless applied',Object.values(b.j.tower.buff).some(v=>v>0)); }
   if(f.j.tower.done) break;
 }
 r=await call('tower'); ok('climbed', r.j.tower.floor===floors && r.j.tower.best===floors, `floor ${floors}, earned ${JSON.stringify(r.j.tower.earned)}`);
 const s=await call('tower/start',{}); if(s.s===200){ await call('battle/finish',{battleId:s.j.battleId}); const f=await call('battle/finish',{battleId:s.j.battleId}); ok('replay blocked',f.s===400); }
 console.log('pass',pass,'fail',fail);
})();
