// Gear / skills / Outland / Guild API test: node tools/progress-test.js (server on :3931)
const B='http://localhost:3931/api/';
const mk=T=>async(p,b)=>{const r=await fetch(B+p,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(T?{Authorization:'Bearer '+T}:{})},body:b===undefined?undefined:JSON.stringify(b)});return {s:r.status,j:await r.json().catch(()=>null)}};
let pass=0,fail=0; const ok=(n,c,i='')=>{c?pass++:fail++; console.log((c?'PASS ':'FAIL ')+n+(i?' — '+i:''))};
(async()=>{
 const n1='gr'+Date.now()%1e5, n2='gs'+Date.now()%1e5;
 let call=mk((await mk()('register',{username:n1,email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'gear12345'})).j.token); const call2=mk((await mk()('register',{username:n2,email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'gear12345'})).j.token);
 await call('promo',{code:'WELCOME'}); await call('promo',{code:'HEROWEEK'});
 let r=await call('me'); const S=r.j.state, hero=S.team[0]; ok('state has items/ranks',S.items&&S.ranks.length===6&&S.heroes[0].rank===0);
 r=await call('gear/equip',{key:hero,slot:'blade'}); ok('equip without items blocked',r.s===400,r.j.error);
 for(let i=0;i<6;i++){ const s=await call('battle/start',{}); if(s.s!==200)break; await call('battle/finish',{battleId:s.j.battleId,casts:[]}); }
 r=await call('me'); const items=r.j.state.items; ok('campaign drops items',Object.values(items).reduce((a,b)=>a+b,0)>0,JSON.stringify(items));
 const slot=Object.keys(items).find(k=>items[k]>0); const p0=r.j.state.heroes.find(h=>h.key===hero).power;
 r=await call('gear/equip',{key:hero,slot}); ok('equip',r.s===200&&r.j.state.heroes.find(h=>h.key===hero).gear[slot]); ok('gear raises power',r.j.state.heroes.find(h=>h.key===hero).power>p0);
 r=await call('gear/promote',{key:hero}); ok('promote needs all slots',r.s===400);
 await call('levelup',{key:hero}); r=await call('skill/up',{key:hero}); ok('skill up',r.s===200&&r.j.state.heroes.find(h=>h.key===hero).skillLv===2,r.j.error||'');
 r=await call('skill/up',{key:hero}); ok('skill needs hero level',r.s===400,r.j.error);
 r=await call('outland'); ok('outland view',r.j.outland.bosses.length===3&&r.j.outland.tries===3);
 const bid=r.j.outland.bosses[0].id; const s=await call('outland/start',{boss:bid}); const f=await call('battle/finish',{battleId:s.j.battleId,casts:[]}); ok('outland fight',f.s===200,`win ${f.j.win} lv ${f.j.outland.lv}`);
 await call('outland/start',{boss:bid}); await call('outland/start',{boss:bid}); r=await call('outland/start',{boss:bid}); ok('outland tries limited',r.s===400);
 r=await call('guild'); ok('guild list',r.j.guild===null&&Array.isArray(r.j.list));
 r=await call('guild/create',{name:'Knights '+n1,motto:'For valor'}); ok('create guild',r.s===200,r.j.error||''); const gid=r.j.guild.id;
 r=await call2('guild/join',{id:gid}); ok('join guild',r.s===200&&r.j.guild.members.length===2);
 r=await call2('guild/chat',{text:'hello team'}); ok('chat',r.j.guild.chat.some(c=>c.text==='hello team'));
 r=await call2('guild/donate',{}); ok('donate',r.s===200&&r.j.reward.gems>0); r=await call2('guild/donate',{}); ok('donate once a day',r.s===400);
 const rs=await call('guild/raid/start',{}); const rf=await call('battle/finish',{battleId:rs.j.battleId,casts:[]}); ok('raid damage',rf.s===200&&rf.j.raid.dmg>0,`dmg ${rf.j.raid&&rf.j.raid.dmg} hp ${rf.j.guild&&rf.j.guild.raid.hp}/${rf.j.guild&&rf.j.guild.raid.hpMax}`);
 await call('guild/raid/start',{}); r=await call('guild/raid/start',{}); ok('raid tries limited',r.s===400);
 r=await call2('guild/leave',{}); ok('leave',r.s===200); r=await call('guild'); ok('member count',r.j.guild.members.length===1);
 console.log('pass',pass,'fail',fail);
})();
// titans
(async()=>{ await new Promise(r=>setTimeout(r,4000));
 const call=mk((await mk()('register',{username:'ti'+Date.now()%1e5,email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'titan12345'})).j.token);
 let r=await call('titans'); ok('titans view',r.j.titans.length===5&&r.j.titans.some(t=>t.key==='lumen'||t.id==='lumen')&&r.j.freeTitan, JSON.stringify(r.j.titans.map(t=>t.key||t.id)));
 r=await call('valley/start',{}); ok('valley needs titan',r.s===400);
 r=await call('titans/unlock',{key:'gromm'}); ok('free titan',r.s===200);
 r=await call('titans/unlock',{key:'ignar'}); ok('second titan needs souls',r.s===400);
 r=await call('team',{team:['gromm']}); ok('titan not in hero team',r.s===400);
 let wins=0; for(let i=0;i<3;i++){ const s=await call('valley/start',{}); const f=await call('battle/finish',{battleId:s.j.battleId,casts:[]}); if(f.j.win)wins++; }
 r=await call('titans'); ok('valley fights + rewards',r.j.valley.tries===0, `wins ${wins} potions ${r.j.potions} souls ${r.j.titans.map(t=>t.souls).join(',')}`);
 r=await call('valley/start',{}); ok('valley tries limited',r.s===400);
 if(r.j) { const t=(await call('titans')).j; if(t.potions>=t.titans.find(x=>x.key==='gromm').potionCost){ r=await call('titans/levelup',{key:'gromm'}); ok('titan level up',r.s===200,r.j.error||''); } }
 console.log('titans done');
})();
