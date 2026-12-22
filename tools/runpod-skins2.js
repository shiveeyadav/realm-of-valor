// Second round of chapter costumes: a DIFFERENT, one-of-a-kind outfit for every hero in every chapter
// (the first round made everyone in a chapter look alike). Replaces the costume paintings and their poses.
//
// Run on your Mac, from the realm-of-valor folder:
//   RUNPOD_API_KEY=your-key node tools/runpod-skins2.js
// 39 costumes + 234 poses = 273 images, about $5.46. Run it again to continue if it stops.
// Needs Node 18+ (built-in fetch). No packages.

const fs = require('fs'), path = require('path');
const KEY = process.env.RUNPOD_API_KEY;
const ENDPOINT = 'https://api.runpod.ai/v2/qwen-image-edit-2511';
const SRC = 'https://realm-of-valor.shipvolta.com/art/';
const ART = path.join(__dirname, '..', 'public', 'art');
const POSES_OUT = path.join(__dirname, 'poses-out');
const URLS = path.join(__dirname, 'skins2-urls.json');
const args = process.argv.slice(2), mi = args.indexOf('--max'), MAX = mi >= 0 ? parseFloat(args[mi + 1]) : 5.8;
if (!KEY) { console.error('Set RUNPOD_API_KEY first, e.g.  RUNPOD_API_KEY=your-key node tools/runpod-skins2.js'); process.exit(1); }
fs.mkdirSync(POSES_OUT, { recursive: true });
const DESIGNS = {
 "bram": {
  "role": "tank",
  "frost": "a polar-bear fur cape over his steel-blue plate armour, a tall winged ice-crystal crest on his helmet, and a frost-white lion emblem on his shield",
  "desert": "a desert crusader outfit: a white tabard with a golden sun-lion over light bronze chain mail, and a red-and-sand cloth wrapped round his helmet with a long trailing tail",
  "sea": "a coral knight outfit: his armour plated with polished navy-blue shell scales, a big crab-claw shaped shoulder guard and a red fin crest on his helmet"
 },
 "kesh": {
  "role": "warrior",
  "frost": "a snow nomad outfit: a thick grey wolf-fur vest, a long crimson scarf, fur boots, and his twin blades glowing icy white",
  "desert": "a desert prince outfit: purple and gold silk robes, a jewelled turban with a feather, golden arm bands and gold-hilted curved blades",
  "sea": "a pirate swashbuckler outfit: an open blue sailor coat, a red-and-white striped sash, a bandana and two cutlasses"
 },
 "lyra": {
  "role": "mage",
  "frost": "a deep red hooded winter cape with white fur, gold embroidery, little glowing fire lanterns on her belt and red mittens",
  "desert": "a sun-dancer outfit: flowing orange and gold silk, a golden coin headband with a sheer veil, and many golden bangles",
  "sea": "a volcanic-island outfit: black lava-rock armour pieces with glowing orange cracks, a red coral necklace and a wrap skirt"
 },
 "oriel": {
  "role": "healer",
  "frost": "a snow angel outfit: a white and silver robe with a feathered collar, a crown of ice crystals and pale lilac accents",
  "desert": "an oasis temple outfit: turquoise and gold robes, golden lotus ornaments, a golden ankh pendant and a sheer white head veil",
  "sea": "a pearl oracle outfit: lavender and pearl-white robes, a large scallop-shell halo behind her head and strings of pearls"
 },
 "fen": {
  "role": "archer",
  "frost": "a snow hunter outfit: a white and grey camouflage cloak, a hood with small deer antlers, and leather goggles pushed up on his forehead",
  "desert": "a canyon scout outfit: rust-red leather armour, a wide-brim leather hat, sand goggles and a bandolier of arrows",
  "sea": "a tropical island hunter outfit: a cloak of palm leaves, teal tattoo marks on his arms and a shark-tooth necklace"
 },
 "mirelle": {
  "role": "mage",
  "frost": "an ice queen outfit: a tall dark navy gown with a high icicle collar, a spiky crystal crown and silver star embroidery",
  "desert": "a moonlit desert sorceress outfit: midnight-blue and silver robes with crescent-moon ornaments and a sheer star-patterned veil",
  "sea": "a jellyfish witch outfit: a translucent glowing pink and violet dress with flowing jellyfish-tentacle ribbons"
 },
 "tor": {
  "role": "tank",
  "frost": "a glacier giant look: his rock body covered in blue ice, a shaggy brown mammoth-fur mantle and mammoth tusks on his shoulders",
  "desert": "a sandstone golem look: carved yellow sandstone armour with hieroglyph engravings and a big golden scarab on his chest",
  "sea": "a reef giant look: armour of mossy green reef rock with barnacles and starfish, and a rusty anchor chain across his chest"
 },
 "sable": {
  "role": "warrior",
  "frost": "a frost ninja outfit: a white and pale-blue ninja suit with a white mask and silver snowflake throwing stars on the belt",
  "desert": "a desert assassin outfit: black and dark-red cloth wraps, a golden mask over the lower face and a scorpion emblem",
  "sea": "a deep-sea shadow outfit: a dark teal suit with glowing cyan lines and a small glowing lure on the hood like an anglerfish"
 },
 "wren": {
  "role": "support",
  "frost": "a winter fairy outfit: a dress of pine needles with red holly berries, a fluffy white shawl and a wreath crown with pinecones",
  "desert": "a cactus-bloom outfit: a green dress with big pink cactus flowers, a straw sun hat and little succulents on her belt",
  "sea": "a sea-anemone outfit: a dress of orange and pink anemone petals, a starfish hair clip and bubbles around her"
 },
 "goran": {
  "role": "warrior",
  "frost": "a viking thunder lord outfit: a horned iron helmet, a huge white wolf pelt on his shoulders, metal rings in his braided beard and glowing runes on his armour",
  "desert": "a desert gladiator outfit: a bronze gladiator helmet with a tall red plume, one bronze shoulder guard and a red leather kilt",
  "sea": "a storm sea-captain outfit: a long navy captain coat with gold buttons and epaulettes and a captain hat, lightning crackling on his weapon"
 },
 "ysolde": {
  "role": "healer",
  "frost": "a northern-lights outfit: a robe that shifts from green to violet like an aurora, a silver moon tiara and a white fur shawl",
  "desert": "a fortune-teller outfit: deep purple and gold scarves, lots of gold coin jewellery and a crescent hair piece",
  "sea": "a moon-tide siren outfit: a silver-blue sequined gown like fish scales, a moonstone circlet and sheer fin-like sleeves"
 },
 "arkos": {
  "role": "tank",
  "frost": "a winter king outfit: a long royal white ermine cape with black spots, a silver and sapphire crown and frosted gold armour",
  "desert": "a pharaoh king outfit: a blue and gold striped pharaoh headdress, a wide golden collar necklace, white linen and golden armour",
  "sea": "a sea king outfit: gleaming gold and teal armour, a tall crown of coral and gold, and a cape like deep blue waves"
 },
 "zephra": {
  "role": "archer",
  "frost": "a snow-owl archer outfit: a white feather cloak and an owl-feather hood with pale grey and gold accents",
  "desert": "a desert falcon archer outfit: a brown and tan feathered cloak with falcon-wing shoulders and a gold falcon circlet",
  "sea": "a sky-sailor outfit: a white and navy sailor uniform with a big flowing sailor collar, a rope belt and a feather in her hair"
 }
};
const COSTUME_KEEP = 'Keep exactly the same character: same face, same hair, same body shape, same weapon, same pose, same size and position in the frame, facing right, ' +
  'the same hand-painted chibi mobile game art style with bold outlines. The face must stay clearly visible (no hood covering the face). Plain light cream background with a soft ground shadow. Only the outfit changes. No text, no extra characters.';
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
  if (urls[name] || stopped) return; // made in this round already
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
  const first = [];
  for (const [k, d] of Object.entries(DESIGNS)) for (const t of ['frost', 'desert', 'sea'])
    first.push(() => job(`hero_${k}-${t}`, path.join(ART, `hero_${k}-${t}.jpg`), `Redraw this exact same character wearing ${d[t]}. ${COSTUME_KEEP}`, SRC + `hero_${k}.jpg`));
  console.log('Making 39 new one-of-a-kind costumes...');
  await pool(first);
  const second = [];
  for (const [k, d] of Object.entries(DESIGNS)) for (const t of ['frost', 'desert', 'sea']) for (const p of Object.keys(POSES)) {
    const src = urls[`hero_${k}-${t}`]; if (!src) continue;
    second.push(() => job(`${k}-${t}_${p}`, path.join(POSES_OUT, `${k}-${t}_${p}.jpg`), `Redraw this character ${POSES[p][d.role] || POSES[p]._}. ${POSE_KEEP}`, src));
  }
  if (!stopped) { console.log('Making the battle poses...'); await pool(second); }
  console.log(`\nDone: ${made} new images, about $${spent.toFixed(2)} spent.` + (stopped || failed ? ' Not everything is made yet: run the same command again (add RunPod balance first if it said the balance is low).' : ' Everything is made.'));
  console.log('Tell Claude it is finished.');
})();
