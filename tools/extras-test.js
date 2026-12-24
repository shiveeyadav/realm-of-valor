// Pets, Shop, Airship, Grand Arena — API test. Server: DATA_DIR=/tmp/rx PORT=3933 node server.js
const B='http://localhost:3933/api/'; const out=[];
const call=async(p,b,tok)=>{const r=await fetch(B+p,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(tok?{Authorization:'Bearer '+tok}:{})},body:b===undefined?undefined:JSON.stringify(b)});let j=null;try{j=await r.json()}catch(e){};return {s:r.status,j}};
const ok=(n,c,i='')=>out.push((c?'PASS ':'FAIL ')+n+(i?' — '+i:''));
(async()=>{
  const u='px'+Math.floor(Math.random()*1e5), reg=await call('register',{username:u,email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'secret123'}); const T=reg.j.token;
  const u2='qx'+Math.floor(Math.random()*1e5), T2=(await call('register',{username:u2,email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password:'secret123'})).j.token;
  // ---- pets
  let P=(await call('pets',undefined,T)).j; ok('pets list',P.pets.length===6&&P.freeEggReady);
  let e=(await call('pets/egg',{count:1},T)).j; const k=Object.keys(e.got)[0]; ok('first free egg hatches a whole pet',e.got[k]===10,JSON.stringify(e.got));
  ok('free egg now on cooldown',!e.freeEggReady);
  ok('unlock pet',(await call('pets/unlock',{key:k},T)).s===200);
  const hero=P.heroes[0].key, before=(await call('me',undefined,T)).j.state.heroes.find(h=>h.key===hero);
  P=(await call('pets/patron',{key:k,hero},T)).j; const after=P.state.heroes.find(h=>h.key===hero);
  ok('patron pet raises hero power',after.power>before.power,before.power+' → '+after.power);
  const lv=(await call('pets/levelup',{key:k},T)).j; ok('pet level up',lv.pets.find(x=>x.key===k).lv===2&&lv.state.heroes.find(h=>h.key===hero).power>after.power);
  P=(await call('pets/patron',{key:k,hero:P.heroes[1].key},T)).j; ok('move patron to another hero',P.state.heroes.find(h=>h.key===hero).power===before.power);
  ok('paid egg',(await call('pets/egg',{count:1},T)).s===200);
  ok('cannot evolve without stones',(await call('pets/evolve',{key:k},T)).s===400);
  // ---- shop
  let S=(await call('shop',undefined,T)).j; ok('merchant has 6 offers',S.offers.length===6, S.offers.map(o=>o.label).join(' | '));
  const cheap=S.offers.find(o=>(o.cost.gold||0)<=S.state.gold&&(o.cost.gems||0)<=S.state.gems);
  if(cheap){const b=(await call('shop/buy',{id:cheap.id},T)); ok('buy offer',b.s===200&&b.j.offers.find(o=>o.id===cheap.id).bought); ok('cannot buy twice',(await call('shop/buy',{id:cheap.id},T)).s===400);}
  const r1=(await call('shop/refresh',{},T)).j; ok('refresh shop for gems',r1.offers[0].id!==S.offers[0].id&&r1.refreshCost===40);
  ok('arena shop needs coins',(await call('shop/arena',{id:'gems'},T)).s===400);
  // ---- airship
  let A=(await call('airship',undefined,T)).j; ok('airship board 5 missions',A.missions.length===5, A.missions.map(m=>m.rarity+' '+m.hours+'h '+m.minPower).join(' | '));
  const m=A.missions.slice().sort((a,b)=>a.minPower-b.minPower)[0], pick=A.heroes.slice(0,m.slots).map(h=>h.key);
  { const weak=A.heroes[A.heroes.length-1]; ok('weak team rejected', weak.power>=m.minPower || (await call('airship/send',{id:m.id,heroes:[weak.key]},T)).s===400); }
  const sd=await call('airship/send',{id:m.id,heroes:pick},T); ok('send heroes',sd.s===200,JSON.stringify(sd.j.error||''));
  ok('busy hero cannot go twice',(await call('airship/send',{id:A.missions.find(x=>x.id!==m.id).id,heroes:[pick[0]]},T)).s===400);
  ok('claim too early fails',(await call('airship/claim',{id:m.id},T)).s===400);
  const g0=(await call('me',undefined,T)).j.state.gems, ru=(await call('airship/rush',{id:m.id},T)); ok('rush with gems',ru.s===200,'cost '+(g0-ru.j.state.gems));
  const cl=(await call('airship/claim',{id:m.id},T)); ok('claim rewards',cl.s===200&&cl.j.reward.gold>0,JSON.stringify(cl.j.reward));
  // ---- grand arena
  let G=(await call('grand',undefined,T)).j; ok('grand arena unlocked with starters',G.unlocked&&G.teams.length===3&&G.opps.length===3,'teams '+G.teams.map(t=>t.length).join('/'));
  const keys=G.heroes.map(h=>h.key); ok('bad teams rejected',(await call('grand/teams',{teams:[[keys[0]],[keys[0]],[keys[1]]]},T)).s===400);
  G=(await call('grand/teams',{teams:[[keys[0]],[keys[1]],keys.slice(2)]},T)).j; ok('save teams',G.teams[2].length===keys.length-2);
  let st=(await call('grand/start',{opp:G.opps[0].id},T)).j, rounds=0, fin;
  while(st&&st.battleId&&rounds<4){ rounds++; fin=(await call('battle/finish',{battleId:st.battleId,casts:[]},T)).j; st=fin.grand&&!fin.grand.done?fin.grand.next:null; }
  ok('best of three plays 2-3 battles',rounds>=2&&rounds<=3&&fin.grand.done, rounds+' battles, results '+JSON.stringify(fin.grand.results)+' change '+fin.grand.change);
  ok('grand gives arena coins',fin.state.coins>0,'coins '+fin.state.coins);
  const d=(await call('grand/daily',{},T)); ok('grand daily reward',d.s===200&&d.j.reward.coins>0); ok('daily once',(await call('grand/daily',{},T)).s===400);
  // real player shows up as opponent
  await call('grand',undefined,T2); G=(await call('grand/refresh',{},T)).j; ok('other players appear',G.opps.some(o=>!o.bot));
  // regular arena pays coins too
  const ar=(await call('arena',undefined,T)).j.arena, as=(await call('arena/start',{opp:ar.opps[0].id},T)).j, af=(await call('battle/finish',{battleId:as.battleId,casts:[]},T)).j;
  ok('arena gives coins',af.rewards.coins>=10);
  console.log(out.join('\n'));
})();
