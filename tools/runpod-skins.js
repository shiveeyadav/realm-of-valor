// Chapter costumes + 6 new heroes, made on RunPod (Qwen Image Edit 2511 public endpoint, $0.02 per image).
//  - 6 new heroes (2 per new chapter), each repainted from an existing hero so the style matches
//  - every one of the 13 original heroes gets 3 costumes: frost (chapter 4), desert (chapter 5), sea (chapter 6)
//  - 6 battle poses for each new hero and each costume
//
// Run on your Mac, from the realm-of-valor folder:
//   RUNPOD_API_KEY=your-key node tools/runpod-skins.js
//   RUNPOD_API_KEY=your-key node tools/runpod-skins.js --max 3     (stop after spending $3)
// About 315 images = about $6.30. Already-made images are skipped, so run it again to continue.
// Needs Node 18+ (built-in fetch). No packages.

const fs = require('fs'), path = require('path');
const KEY = process.env.RUNPOD_API_KEY;
const ENDPOINT = 'https://api.runpod.ai/v2/qwen-image-edit-2511';
const SRC = 'https://realm-of-valor.shipvolta.com/art/';
const ART = path.join(__dirname, '..', 'public', 'art');
const POSES_OUT = path.join(__dirname, 'poses-out');
const URLS = path.join(__dirname, 'skins-urls.json');
const args = process.argv.slice(2), mi = args.indexOf('--max'), MAX = mi >= 0 ? parseFloat(args[mi + 1]) : 6.6;
if (!KEY) { console.error('Set RUNPOD_API_KEY first, e.g.  RUNPOD_API_KEY=your-key node tools/runpod-skins.js'); process.exit(1); }
fs.mkdirSync(POSES_OUT, { recursive: true });

const STYLE_KEEP = 'Keep exactly the same art style: chibi cel-shaded hand-painted mobile game art, same bold outlines, same shading and lighting, ' +
  'same size and position in the frame, full body visible from head to feet, facing right, standing on the same plain light cream background with a soft ground shadow. Only one character. No text, no logo, no frame.';
const NEW_HEROES = {
  kira:   { from: 'hero_fen.jpg',   role: 'archer',  what: 'Kira Frostarrow, a young ice archer woman with white-blue hair in a braid, a crystal-blue fur-trimmed hooded cloak, silver armour and a glowing ice-crystal longbow' },
  bjorn:  { from: 'hero_bram.jpg',  role: 'tank',    what: 'Bjorn Iceshield, a big bearded northern warrior tank with a horned steel helmet, white fur cape, frosty blue plate armour and a huge round ice-crystal shield with an axe' },
  zahra:  { from: 'hero_kesh.jpg',  role: 'warrior', what: 'Zahra Sunblade, a fierce desert warrior woman with dark hair, golden armour over red and sand-coloured silk, a sun-shaped golden headpiece and a glowing curved golden sword' },
  amun:   { from: 'hero_lyra.jpg',  role: 'mage',    what: 'Amun Sandseer, a desert sorcerer with a pharaoh-style blue and gold headdress, white and gold robes, golden jewellery and a staff topped with a glowing scarab, swirling sand magic' },
  marina: { from: 'hero_oriel.jpg', role: 'healer',  what: 'Marina Tidecaller, a gentle sea priestess with long aqua hair, a pearl and seashell crown, flowing teal and white robes and a coral staff with a glowing pearl, water magic around her' },
  thalos: { from: 'hero_goran.jpg', role: 'warrior', what: 'Thalos Wavebreaker, a strong sea knight with teal scale armour, a fin-crested helmet, a dark blue cape and a big glowing golden trident' },
};
const OLD_HEROES = { bram: 'tank', kesh: 'warrior', lyra: 'mage', oriel: 'healer', fen: 'archer', mirelle: 'mage', tor: 'tank', sable: 'warrior', wren: 'support', goran: 'warrior', ysolde: 'healer', arkos: 'tank', zephra: 'archer' };
const THEMES = {
  frost: 'a winter version of their outfit: warm white fur trims on the collar, cuffs and boots, a fur-lined cloak or hood, frosty blue and white accents, snowflake ornaments and a light layer of frost on the armour',
  desert: 'a desert version of their outfit: light sand-coloured cloth wraps and a flowing scarf or head wrap, golden sun ornaments and bronze accents, sandals or wrapped boots',
  sea: 'an ocean version of their outfit: teal and aqua armour or cloth with seashell and coral ornaments, pearl details and fin-shaped trims',
};
const COSTUME_KEEP = 'Keep exactly the same character: same face, same hair, same body, same weapon, same pose, same size and position in the frame, facing right, ' +
  'the same hand-painted chibi game art style, standing on the same plain light cream background with a soft ground shadow. Only the clothes change, the character must stay easy to recognise. No text, no extra characters.';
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
async function job(name, file, prompt, image) {
  if (fs.existsSync(file) || stopped) return;
  if (spent + 0.02 > MAX + 1e-9) { stopped = true; return; }
  spent += 0.02;
  try {
    const url = await call({ input: { prompt, images: [image], size: '1024*1024', seed: 7, output_format: 'jpeg' } });
    const img = await fetch(url); if (!img.ok) throw new Error('download ' + img.status);
    fs.writeFileSync(file, Buffer.from(await img.arrayBuffer()));
    urls[name] = url; fs.writeFileSync(URLS, JSON.stringify(urls, null, 1));
    made++; console.log(`ok  ${name}  (spent about $${spent.toFixed(2)})`);
  } catch (e) { failed++; console.log(`ERR ${name}: ${e.message}`); if (/refused the key|balance is too low/.test(e.message)) { stopped = true; } }
}
async function pool(jobs, n = 3) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length && !stopped) await jobs[i++](); })); }

(async () => {
  // 1) portraits: new heroes, then the costumes
  const first = [];
  for (const [k, h] of Object.entries(NEW_HEROES))
    first.push(() => job('hero_' + k, path.join(ART, `hero_${k}.jpg`), `Replace this character with a completely different hero: ${h.what}. ${STYLE_KEEP}`, SRC + h.from));
  for (const t of Object.keys(THEMES)) for (const k of Object.keys(OLD_HEROES))
    first.push(() => job(`hero_${k}-${t}`, path.join(ART, `hero_${k}-${t}.jpg`), `Redraw this exact same character wearing ${THEMES[t]}. ${COSTUME_KEEP}`, SRC + `hero_${k}.jpg`));
  console.log('Making the new heroes and the costumes...');
  await pool(first);
  // 2) battle poses for each new hero and each costume, made from its new painting
  const second = [];
  const who = [...Object.entries(NEW_HEROES).map(([k, h]) => [k, h.role]), ...Object.keys(THEMES).flatMap(t => Object.entries(OLD_HEROES).map(([k, r]) => [`${k}-${t}`, r]))];
  for (const [k, role] of who) for (const p of Object.keys(POSES)) {
    const src = urls['hero_' + k]; if (!src) continue;
    second.push(() => job(`${k}_${p}`, path.join(POSES_OUT, `${k}_${p}.jpg`), `Redraw this character ${POSES[p][role] || POSES[p]._}. ${POSE_KEEP}`, src));
  }
  if (!stopped) { console.log('Making the battle poses...'); await pool(second); }
  console.log(`\nDone: ${made} new images, about $${spent.toFixed(2)} spent.` + (stopped || failed ? ' Not everything is made yet: run the same command again (add RunPod balance first if it said the balance is low).' : ' Everything is made.'));
  console.log('Tell Claude it is finished.');
})();
