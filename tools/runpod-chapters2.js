// Chapters 7-10 (Skyreach Citadel, Shadowmarsh, Clockwork Foundry, Celestial Temple), their 12 monsters, 8 new heroes,
// the light titan Lumen and Winter Festival costumes for the 13 original heroes. Made on RunPod
// (Qwen Image Edit 2511 public endpoint, $0.02 per image), always by repainting an existing painting so the style matches.
//
// Run on your Mac, from the realm-of-valor folder:
//   git pull
//   RUNPOD_API_KEY=your-key node tools/runpod-chapters2.js
//   RUNPOD_API_KEY=your-key node tools/runpod-chapters2.js --max 3     (stop after spending $3)
// About 250 images = about $5. Already-made images are skipped, so run it again to continue.
// Needs Node 18+ (built-in fetch). No packages.

const fs = require('fs'), path = require('path');
const KEY = process.env.RUNPOD_API_KEY;
const ENDPOINT = 'https://api.runpod.ai/v2/qwen-image-edit-2511';
const SRC = 'https://realm-of-valor.shipvolta.com/art/';
const ART = path.join(__dirname, '..', 'public', 'art');
const POSES_OUT = path.join(__dirname, 'poses-out');
const URLS = path.join(__dirname, 'chapters2-urls.json');
const args = process.argv.slice(2), mi = args.indexOf('--max'), MAX = mi >= 0 ? parseFloat(args[mi + 1]) : 6;
if (!KEY || /^(apni|your|your-key|xxx)/i.test(KEY)) { console.error('Put your real RunPod API key after RUNPOD_API_KEY= (RunPod > Settings > API Keys), e.g.  RUNPOD_API_KEY=rpa_XXXX node tools/runpod-chapters2.js'); process.exit(1); }
fs.mkdirSync(POSES_OUT, { recursive: true });

const STYLE_KEEP = 'Keep exactly the same art style: chibi cel-shaded hand-painted mobile game art, same bold outlines, same shading and lighting, ' +
  'same size and position in the frame, full body visible from head to feet, facing right, standing on the same plain light cream background with a soft ground shadow. Only one character. No text, no logo, no frame.';
const NEW_HEROES = {
  celeste: { from: 'hero_wren.jpg',   role: 'support', what: 'Celeste Windsong, a graceful sky bard woman with long silver-blue hair blowing in the wind, white and sky-blue robes with feather trims, small white wings on her back and a silver harp-staff swirling with wind' },
  rook:    { from: 'hero_tor.jpg',    role: 'tank',    what: 'Rook Stormguard, a big storm knight tank with dark blue and silver plate armour, a winged helmet, a stormy grey cape and a huge round shield crackling with blue lightning' },
  morra:   { from: 'hero_lyra.jpg',   role: 'mage',    what: 'Morra Bogwitch, a swamp witch with wild dark green hair, a wide mossy hat with mushrooms growing on it, ragged green and purple robes and a gnarled wooden staff dripping glowing green spores' },
  vex:     { from: 'hero_sable.jpg',  role: 'warrior', what: 'Vex Venomfang, a sly snake-like assassin with purple scale armour, a hooded cobra-shaped cowl, glowing yellow eyes and two curved daggers dripping green venom' },
  gideon:  { from: 'hero_goran.jpg',  role: 'support', what: 'Gideon Gearwright, a cheerful bearded engineer with brass goggles on his forehead, a leather apron over a copper-coloured coat full of tools, a mechanical arm and a big glowing brass wrench' },
  pip:     { from: 'hero_fen.jpg',    role: 'archer',  what: 'Pip Sparkwrench, a small energetic tinkerer girl with messy orange hair, round goggles, a yellow and brown work outfit with many pouches, and a brass crossbow crackling with electric sparks' },
  astra:   { from: 'hero_ysolde.jpg', role: 'healer',  what: 'Astra Starseer, a serene celestial priestess with long starry violet hair, a crescent-moon and star crown, flowing white and lavender robes covered in tiny stars and a staff topped with a glowing star' },
  solen:   { from: 'hero_arkos.jpg',  role: 'warrior', what: 'Solen Dawnlord, a radiant sun king warrior with golden hair, shining white and gold armour with a sunburst chest plate, a flowing orange cape and a huge glowing golden sun sword' },
};
const TITAN = { lumen: { from: 'hero_aeris.jpg', role: 'mage', what: 'Lumen, a giant titan made of glowing golden light and white marble, a crown of sun rays, wide radiant wings of light and calm shining white eyes, holy light swirling around his hands' } };
const OLD_HEROES = { bram: 'tank', kesh: 'warrior', lyra: 'mage', oriel: 'healer', fen: 'archer', mirelle: 'mage', tor: 'tank', sable: 'warrior', wren: 'support', goran: 'warrior', ysolde: 'healer', arkos: 'tank', zephra: 'archer' };
const THEMES = {
  winter: 'a Winter Festival version of their outfit: cosy red and white festive clothes with white fur trims, a warm knitted scarf, little golden bells and holly ornaments, and a light dusting of snow',
};
const COSTUME_KEEP = 'Keep exactly the same character: same face, same hair, same body, same weapon, same pose, same size and position in the frame, facing right, ' +
  'the same hand-painted chibi game art style, standing on the same plain light cream background with a soft ground shadow. Only the clothes change, the character must stay easy to recognise. No text, no extra characters.';
const MONSTER_KEEP = 'Keep exactly the same art style: chibi cel-shaded hand-painted mobile game art, same bold outlines, same shading and lighting, ' +
  'same size and position in the frame, full body visible, standing on the same plain light cream background with a soft ground shadow. Only one creature. No text, no logo, no frame, no other characters.';
const MONSTERS = {
  harpy:     { from: 'enemy_wraith.jpg',   what: 'Storm Harpy, a fierce bird-woman monster with grey-blue feathered wings for arms, sharp yellow talons, wild white hair and crackling blue storm energy' },
  sentinel:  { from: 'enemy_troll.jpg',    what: 'Sky Sentinel, a big floating stone guardian statue with white marble armour plates, glowing blue rune cracks, stone wings and a heavy stone spear' },
  roc:       { from: 'enemy_drake.jpg',    what: 'Thunder Roc, a gigantic storm eagle boss with dark blue and gold feathers, huge spread wings crackling with lightning and glowing white eyes' },
  lurker:    { from: 'enemy_troll.jpg',    what: 'Bog Lurker, a hulking crocodile-man brute with mossy green scales, a long toothy snout, swamp weeds hanging from its shoulders and a rusty anchor as a club' },
  spider:    { from: 'enemy_wolf.jpg',     what: 'Plague Spider, a giant purple and black spider with glowing green markings, many red eyes and dripping green venom fangs' },
  hydra:     { from: 'enemy_drake.jpg',    what: 'Marsh Hydra, a huge three-headed swamp serpent boss with dark green scales, glowing yellow eyes, dripping venom and moss and vines on its body' },
  automaton: { from: 'enemy_skeleton.jpg', what: 'Clockwork Soldier, a brass and copper robot soldier with visible gears, a glowing orange furnace chest, a round helmet with one glowing eye and piston fists' },
  gremlin:   { from: 'enemy_imp.jpg',      what: 'Steam Gremlin, a small mischievous goblin-like gremlin made of soot and brass, with steam puffing from pipes on its back, glowing red eyes and a hot wrench' },
  colossus:  { from: 'enemy_kraken.jpg',   what: 'Iron Colossus, a gigantic iron war machine boss with a huge furnace glowing orange in its chest, smoke stacks on its shoulders, riveted armour and giant hammer fists' },
  starguard: { from: 'enemy_shaman.jpg',   what: 'Star Guardian, a tall celestial knight spirit in white and silver armour with a starry blue cloak, a glowing halo and a shining star shield' },
  voidwisp:  { from: 'enemy_wraith.jpg',   what: 'Void Wisp, a dark floating shadow spirit made of swirling black and deep purple smoke, with glowing violet eyes and little orbiting dark stars' },
  seraph:    { from: 'enemy_drake.jpg',    what: 'Eclipse Seraph, a giant fallen angel boss with six dark purple and gold wings, a cracked black and gold halo like a solar eclipse, glowing violet eyes and a flaming sword' },
};
const PLACE_KEEP = 'Keep exactly the same art style, the same camera angle, the same composition and layout, with the same open empty ground area ' +
  'in the same place for the fighters. Same picture size. No characters, no creatures, no people, no text, no logo.';
const PLACES = {
  7: { day: 'a floating castle in the sky: white stone courtyard ground on top of a floating island, marble towers with blue banners, fluffy white clouds all around, bright blue sky with sunbeams',
       boss: 'the top of a floating sky castle during a thunderstorm: a high marble platform, dark storm clouds, bright lightning bolts, wind-torn blue banners',
       side: 'a path across floating sky islands: grassy stone ground with rocks hanging below, small waterfalls falling into the clouds, marble ruins, bright blue sky' },
  8: { day: 'a dark misty swamp: muddy ground with roots, twisted dead trees with hanging moss, green glowing mushrooms, murky water pools, green fog',
       boss: 'the heart of a haunted swamp at night: a sunken ruined shrine in black water, giant twisted roots, glowing green eyes in the dark, thick fog, a pale moon',
       side: 'a swamp boardwalk path: wooden planks over mud, twisted trees with moss, glowing mushrooms, fireflies, green mist' },
  9: { day: 'a steampunk factory hall: an iron floor, huge brass gears and pipes on the walls, steam clouds, glowing orange furnaces, conveyor belts',
       boss: 'the core of a giant clockwork foundry: a molten metal pit glowing orange, enormous turning gears, sparks flying, smoke and red warning lights',
       side: 'a factory catwalk path: iron grating ground with pipes below, brass gears, steam vents, chains and hanging lamps, a smoky orange glow' },
  10: { day: 'a heavenly temple among the stars: white and gold marble floor floating in space, tall glowing pillars, a starry violet sky with nebulas and planets',
       boss: 'the throne of the heavens during a solar eclipse: a golden altar on floating marble, a huge black sun with a burning corona, falling stars, deep purple sky',
       side: 'a path of floating marble steps through space: glowing golden runes, stars and nebulas, tiny planets, soft starlight' },
};
const MPOSE = {
  windup: 'rearing back and getting ready to attack, body coiled',
  strike: 'lunging forward in mid-attack, striking hard',
  cast: 'roaring with power and using its special ability, magic glowing around it',
  hurt: 'recoiling backwards after being hit, flinching',
  walk1: 'moving forward in mid-stride',
  walk2: 'moving forward in mid-stride, the other step',
};
const POSES = {
  windup: { tank: 'raising the shield and pulling the weapon back, bracing to charge forward', warrior: 'pulling the weapon far back over the shoulder, body twisted, ready to strike', archer: 'drawing the bowstring back to full draw, aiming forward, arrow nocked', mage: 'gathering glowing magic energy between both hands, leaning back slightly', healer: 'raising the staff or hands, gathering soft glowing light', support: 'raising the staff or hands, gathering soft glowing light' },
  strike: { tank: 'lunging forward with a powerful shield bash, weapon thrust forward', warrior: 'mid-attack, lunging forward with the weapon swung fully forward in a strong slash', archer: 'having just released the arrow, bow arm fully extended forward, string hand pulled back by the ear', mage: 'throwing a magic blast forward with one hand stretched out, glowing spell leaving the palm', healer: 'stretching the staff or hand forward, releasing a beam of healing light', support: 'stretching the staff or hand forward, releasing a beam of light' },
  cast: { tank: 'battle cry with the shield raised high and the weapon lifted, heroic power pose', warrior: 'heroic power pose with the weapon raised high above the head, shouting a battle cry', archer: 'aiming the bow upward at the sky to fire a volley, heroic pose', mage: 'both arms raised high above the head casting a great spell, magic swirling around', healer: 'both arms raised high, eyes closed, glowing with holy light', support: 'both arms raised high, glowing with magical light' },
  hurt: { _: 'recoiling backwards after being hit, flinching, leaning back, one arm raised defensively' },
  walk1: { _: 'walking forward in mid-stride, left leg forward and right leg back, arms swinging naturally' },
  walk2: { _: 'walking forward in mid-stride, right leg forward and left leg back, arms swinging naturally' },
};
const POSE_KEEP = 'Keep exactly the same character: same face, same outfit, same colours, same weapon, same hand-painted game art style. ' +
  'Full body visible from head to feet, same size and position in the frame, facing right, standing on the same plain light cream background with a soft ground shadow. No text, no extra characters, no new objects.';

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function call(body) {
  let r = await fetch(ENDPOINT + '/runsync', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let j = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) throw new Error('RunPod refused the key (' + r.status + ').');
  if (r.status === 402 || /insufficient|balance/i.test(JSON.stringify(j))) throw new Error('RunPod balance is too low. Add balance, then run the same command again.');
  for (let i = 0; j.id && (j.status === 'IN_QUEUE' || j.status === 'IN_PROGRESS') && i < 80; i++) {
    await sleep(3000);
    r = await fetch(ENDPOINT + '/status/' + j.id, { headers: { Authorization: 'Bearer ' + KEY } });
    j = await r.json().catch(() => ({}));
  }
  if (j.status !== 'COMPLETED' || !j.output || !j.output.result) throw new Error('RunPod: ' + (j.error || j.status || r.status) + ' ' + JSON.stringify(j).slice(0, 200));
  return j.output.result;
}
const urls = fs.existsSync(URLS) ? JSON.parse(fs.readFileSync(URLS, 'utf8')) : {};
let spent = 0, made = 0, failed = 0, stopped = false;
async function job(name, file, prompt, image, size = '1024*1024') {
  if (fs.existsSync(file) || stopped) return;
  if (spent + 0.02 > MAX + 1e-9) { stopped = true; return; }
  spent += 0.02;
  try {
    const url = await call({ input: { prompt, images: [image], size, seed: 7, output_format: 'jpeg' } });
    const img = await fetch(url); if (!img.ok) throw new Error('download ' + img.status);
    fs.writeFileSync(file, Buffer.from(await img.arrayBuffer()));
    urls[name] = url; fs.writeFileSync(URLS, JSON.stringify(urls, null, 1));
    made++; console.log(`ok  ${name}  (spent about $${spent.toFixed(2)})`);
  } catch (e) { failed++; console.log(`ERR ${name}: ${e.message}`); if (/refused the key|balance is too low/.test(e.message)) { spent -= 0.02; stopped = true; } }
}
async function pool(jobs, n = 3) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length && !stopped) await jobs[i++](); })); }

(async () => {
  // 1) new places, monsters, heroes, the titan and the winter costumes
  const first = [];
  for (const [n, p] of Object.entries(PLACES)) {
    first.push(() => job('bg' + n, path.join(ART, `bg${n}.jpg`), `Repaint this battle arena as a different place: ${p.day}. ${PLACE_KEEP}`, SRC + 'bg1.jpg', '1344*768'));
    first.push(() => job('bg' + n + 'b', path.join(ART, `bg${n}b.jpg`), `Repaint this boss battle arena as a different place: ${p.boss}. ${PLACE_KEEP}`, SRC + 'bg1b.jpg', '1344*768'));
    first.push(() => job('lv' + n, path.join(ART, `lv${n}.jpg`), `Repaint this side-scrolling game level as a different place: ${p.side}. ${PLACE_KEEP}`, SRC + 'lv1.jpg', '1344*768'));
  }
  for (const [k, m] of Object.entries(MONSTERS))
    first.push(() => job('enemy_' + k, path.join(ART, `enemy_${k}.jpg`), `Replace this creature with a completely different monster: ${m.what}. ${MONSTER_KEEP}`, SRC + m.from));
  for (const [k, h] of Object.entries({ ...NEW_HEROES, ...TITAN }))
    first.push(() => job('hero_' + k, path.join(ART, `hero_${k}.jpg`), `Replace this character with a completely different hero: ${h.what}. ${STYLE_KEEP}`, SRC + h.from));
  for (const t of Object.keys(THEMES)) for (const k of Object.keys(OLD_HEROES))
    first.push(() => job(`hero_${k}-${t}`, path.join(ART, `hero_${k}-${t}.jpg`), `Redraw this exact same character wearing ${THEMES[t]}. ${COSTUME_KEEP}`, SRC + `hero_${k}.jpg`));
  console.log('Making the new places, monsters, heroes and costumes...');
  await pool(first);
  // 2) battle poses, each made from its new painting
  const second = [];
  for (const k of Object.keys(MONSTERS)) for (const [p, what] of Object.entries(MPOSE)) {
    const src = urls['enemy_' + k]; if (!src) continue;
    second.push(() => job(`${k}_${p}`, path.join(POSES_OUT, `${k}_${p}.jpg`), `Redraw this exact monster ${what}. Keep exactly the same monster: same body, same colours, same details, same art style. ` +
      'Full body visible, same size and position in the frame, facing the same direction, on the same plain light cream background with a soft ground shadow. No text, no extra creatures.', src));
  }
  const who = [...Object.entries({ ...NEW_HEROES, ...TITAN }).map(([k, h]) => [k, h.role]), ...Object.keys(THEMES).flatMap(t => Object.entries(OLD_HEROES).map(([k, r]) => [`${k}-${t}`, r]))];
  for (const [k, role] of who) for (const p of Object.keys(POSES)) {
    const src = urls['hero_' + k]; if (!src) continue;
    second.push(() => job(`${k}_${p}`, path.join(POSES_OUT, `${k}_${p}.jpg`), `Redraw this character ${POSES[p][role] || POSES[p]._}. ${POSE_KEEP}`, src));
  }
  if (!stopped) { console.log('Making the battle poses...'); await pool(second); }
  console.log(`\nDone: ${made} new images, about $${spent.toFixed(2)} spent.` + (stopped || failed ? ' Not everything is made yet: run the same command again (add RunPod balance first if it said the balance is low).' : ' Everything is made.'));
  console.log('Then run:  tar czf ~/Downloads/realm-ch7-10.tgz public/art tools/poses-out   and tell Claude it is finished.');
})();
