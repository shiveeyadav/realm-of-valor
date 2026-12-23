const B='http://localhost:3931/api/';
let T=''; const out=[];
const call=async(p,b,tok=T)=>{const r=await fetch(B+p,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(tok?{Authorization:'Bearer '+tok}:{})},body:b===undefined?undefined:JSON.stringify(b)});let j=null;try{j=await r.json()}catch(e){};return {s:r.status,j}};
const ok=(name,cond,info='')=>out.push((cond?'PASS ':'FAIL ')+name+(info?' — '+info:''));
(async()=>{
 let r=await call('register',{username:'alice',email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'alice123'}); ok('register',r.s===200,JSON.stringify(r.j&&r.j.state&&{g:r.j.state.gold,gems:r.j.state.gems}).slice(0,80)); T=r.j.token; const A=T;
 r=await call('register',{username:'alice',email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'x12345'}); ok('duplicate name rejected',r.s>=400,r.j&&r.j.error);
 r=await call('login',{username:'alice',email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'wrong'}); ok('wrong password rejected',r.s>=400);
 r=await call('login',{username:'ALICE',email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'alice123'}); ok('login case-insensitive',r.s===200);
 r=await call('register',{username:'a',email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'1'}); ok('weak signup rejected',r.s>=400,r.j&&r.j.error);
 r=await call('me'); const me=r.j; ok('me',r.s===200);
 const code=(me.state||me).refCode||(me.state||me).referral?.code; 
 const rc=(me.state||me).code; ok('has friend code', !!rc, rc);
 r=await call('register',{username:'bob',email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'bob12345',ref:rc}); ok('register with friend code',r.s===200&&r.j.welcome&&r.j.welcome.ref,JSON.stringify(r.j&&r.j.state&&{g:r.j.state.gold,gems:r.j.state.gems,en:r.j.state.energy}));
 const Bt=r.j.token;
 r=await call('register',{username:'carl',email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'carl12345',ref:'NOPE99'}); ok('bad friend code handled',r.s===200||r.s===400,r.s+' '+(r.j&&r.j.error||''));
 r=await call('promo',{code:'WELCOME'}); ok('promo WELCOME',r.s===200,JSON.stringify(r.j&&(r.j.reward||r.j.error)).slice(0,80));
 r=await call('promo',{code:'WELCOME'}); ok('promo reuse blocked',r.s>=400,r.j&&r.j.error);
 r=await call('promo',{code:'welcome '}); ok('promo lowercase/space reuse still blocked',r.s>=400);
 r=await call('promo',{code:'FAKE'}); ok('fake promo rejected',r.s>=400);
 r=await call('daily',{}); ok('daily gift',r.s===200); r=await call('daily',{}); ok('daily twice blocked',r.s>=400,r.j&&r.j.error);
 r=await call('idle',{}); ok('idle collect',r.s===200||r.s===400,r.s+' '+JSON.stringify(r.j).slice(0,80));
 // battles
 let wins=0,losses=0,stage0; r=await call('me'); stage0=(r.j.state||r.j).stage;
 for(let i=0;i<12;i++){ let s=await call('battle/start',{}); if(s.s!==200){ok('battle start #'+i,false,s.j&&s.j.error);break}
   const f=await call('battle/finish',{battleId:s.j.battleId,casts:[]}); f.j.win?wins++:losses++; }
 r=await call('me'); ok('campaign battles', wins>0, `wins ${wins} losses ${losses}, stage ${stage0}->${(r.j.state||r.j).stage}, energy ${(r.j.state||r.j).energy}`);
 // replay same battle id
 let s=await call('battle/start',{}); if(s.s===200){ await call('battle/finish',{battleId:s.j.battleId}); const f2=await call('battle/finish',{battleId:s.j.battleId}); ok('battle replay blocked',f2.s>=400); }
 else ok('battle start when low energy gives message', !!(s.j&&s.j.error), s.j&&s.j.error);
 r=await call('energy/refill',{}); ok('energy refill',r.s===200||r.s===400,r.s+' '+(r.j&&r.j.error||''));
 // solo
 let sw=0,sl=0; for(let i=0;i<6;i++){ const s2=await call('battle/start',{solo:true}); if(s2.s!==200) break; ok('solo has 1 hero', s2.j.units.filter(u=>u.side==='a').length===1); const f=await call('battle/finish',{battleId:s2.j.battleId}); f.j.win?sw++:sl++; }
 out.push(`INFO (no super taps) solo results: wins ${sw} losses ${sl}`);
 r=await call('summon',{count:1}); ok('summon x1',r.s===200||r.s===400,r.s+' '+JSON.stringify(r.j&&(r.j.got||r.j.error)).slice(0,120));
 r=await call('summon',{count:10}); ok('summon x10',r.s===200||r.s===400,r.s+' '+(r.j&&r.j.error||'got '+(r.j.got||[]).length));
 r=await call('me'); const st=r.j.state||r.j; const hk=(st.heroes||[]).map(h=>h.key); 
 r=await call('levelup',{key:hk[0]}); ok('level up',r.s===200,r.j&&r.j.error);
 r=await call('levelup',{key:'notahero'}); ok('level up bad hero rejected',r.s>=400);
 r=await call('team',{team:hk.slice(0,5)}); ok('set team 5',r.s===200,r.j&&r.j.error);
 r=await call('team',{team:[hk[0],hk[0]]}); ok('duplicate hero in team is merged',r.s===200&&r.j.state.team.length===1);
 r=await call('team',{team:[]}); ok('empty team rejected',r.s>=400);
 r=await call('me',undefined,A); ok('friend owner got reward', (r.j.state||r.j).refCount===1, 'refCount '+(r.j.state||r.j).refCount);
 r=await call('referral',{code:rc},Bt); ok('second referral blocked',r.s>=400,r.j&&r.j.error);
 r=await call('me'); let qv=(r.j.state||r.j).quests; ok('quests tracked', qv.list.find(x=>x.id==='fight5').have>=5 && qv.list.find(x=>x.id==='summon1').have>=1, JSON.stringify(qv.list.map(x=>x.id+':'+x.have+'/'+x.goal)));
 r=await call('quests/claim',{id:'fight5'}); ok('claim finished quest',r.s===200,JSON.stringify(r.j.reward||r.j.error));
 r=await call('quests/claim',{id:'fight5'}); ok('claim twice blocked',r.s>=400,r.j.error);
 r=await call('quests/claim',{id:'all'}); ok('bonus blocked until all done',r.s>=400,r.j.error);
 r=await call('quests/claim',{id:'nope'}); ok('unknown quest rejected',r.s>=400);
 r=await call('login-reward',{}); ok('login day 1',r.s===200&&r.j.day===0,JSON.stringify(r.j.reward));
 r=await call('login-reward',{}); ok('login twice blocked',r.s>=400,r.j.error);
 r=await call('arena'); ok('arena view', r.s===200 && r.j.arena.opps.length===3, 'pts '+(r.j.arena&&r.j.arena.points)+' tier '+(r.j.arena&&r.j.arena.tier.name)+' opps '+(r.j.arena&&r.j.arena.opps.map(o=>o.name).join(',')));
 let ar=r.j.arena, aw=0, al=0;
 for(let i=0;i<5;i++){ const st=await call('arena/start',{opp:ar.opps[0].id}); if(st.s!==200){ok('arena start '+i,false,st.j.error);break;}
   if(i===0) ok('arena enemy side is heroes', st.j.units.filter(u=>u.side==='e').every(u=>u.role!=='enemy'));
   const f=await call('battle/finish',{battleId:st.j.battleId}); f.j.win?aw++:al++; ar=(await call('arena')).j.arena; }
 out.push('INFO arena (no super taps): wins '+aw+' losses '+al+', points now '+ar.points);
 r=await call('arena/start',{opp:ar.opps[0].id}); ok('6th arena fight blocked',r.s>=400,r.j.error);
 r=await call('arena/daily',{}); ok('arena daily reward',r.s===200,JSON.stringify(r.j.reward)+' '+r.j.tier);
 r=await call('arena/daily',{}); ok('arena daily twice blocked',r.s>=400);
 r=await call('arena/start',{opp:'b:fake'}); ok('fake opponent rejected',r.s>=400);
 r=await call('leaderboard'); ok('leaderboard',r.s===200,JSON.stringify(r.j).slice(0,100));
 r=await call('me',undefined,'badtoken'); ok('bad token rejected',r.s===401);
 console.log(out.join('\n')); process.exit(0);
})().catch(e=>{console.log(out.join('\n'));console.log('CRASH',e);process.exit(1)});
