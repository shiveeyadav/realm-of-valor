// Makes the art for chapters 4-6 (Frostpeak Summit, Sunscorch Dunes, Sunken Coral City) on RunPod,
// with the Qwen Image Edit 2511 public endpoint ($0.02 per image). Every picture is made by
// repainting one of the game's existing paintings, so the new art keeps the same style.
//
// Run on your Mac, from the realm-of-valor folder:
//   git pull
//   RUNPOD_API_KEY=your-key node tools/runpod-chapters.js
// About 37 images = about $0.74. Already-made images are skipped, so you can run it again.
// Needs Node 18+ (built-in fetch). No packages.

const fs = require('fs'), path = require('path');
const KEY = process.env.RUNPOD_API_KEY;
const ENDPOINT = 'https://api.runpod.ai/v2/qwen-image-edit-2511';
const SRC = 'https://realm-of-valor.shipvolta.com/art/';
const ART = path.join(__dirname, '..', 'public', 'art');
const POSES_OUT = path.join(__dirname, 'poses-out');
const URLS = path.join(__dirname, 'chapters-urls.json');
if (!KEY) { console.error('Set RUNPOD_API_KEY first, e.g.  RUNPOD_API_KEY=your-key node tools/runpod-chapters.js'); process.exit(1); }
fs.mkdirSync(POSES_OUT, { recursive: true });

const MONSTER_KEEP = 'Keep exactly the same art style: chibi cel-shaded hand-painted mobile game art, same bold outlines, same shading and lighting, ' +
  'same size and position in the frame, full body visible, standing on the same plain light cream background with a soft ground shadow. ' +
  'Only one creature. No text, no logo, no frame, no other characters.';
const MONSTERS = {
  yeti: { from: 'enemy_troll.jpg', what: 'Frost Yeti, a huge white-furred yeti brute with curved icy-blue horns, ice crystals growing on its shoulders, glowing cold blue eyes and giant fists' },
  scorpion: { from: 'enemy_wolf.jpg', what: 'Dune Scorpion, a giant desert scorpion with golden sand-coloured armour plates, two huge pincers and a curled tail with a glowing green venom stinger' },
  naga: { from: 'enemy_shaman.jpg', what: 'Tide Naga, a sea witch with a long teal-scaled serpent tail instead of legs, a coral crown, fins, holding a glowing trident with swirling water magic' },
  kraken: { from: 'enemy_drake.jpg', what: 'Abyss Kraken, a giant deep-sea kraken monster with thick purple tentacles, barnacle armour, a fanged beak and glowing yellow eyes' },
};
const PLACE_KEEP = 'Keep exactly the same art style, the same camera angle, the same composition and layout, with the same open empty ground area ' +
  'in the same place for the fighters. Same picture size. No characters, no creatures, no people, no text, no logo.';
const PLACES = {
  4: { name: 'Frostpeak Summit', day: 'a snowy mountain summit: snow-covered ground, frozen pine trees heavy with snow, icy blue rocks and crystals, light snowfall, bright cold daylight',
       boss: 'a snowy mountain summit at night in a blizzard: an ancient ice altar with glowing blue runes, frozen pine trees, swirling snow, moonlight',
       side: 'a snowy mountain path: snow-covered ground with frozen soil below, frozen pine trees, icy rocks, distant snowy peaks, clear sky' },
  5: { name: 'Sunscorch Dunes', day: 'a desert oasis among golden sand dunes: sandy ground, sandstone ruins and broken pillars, palm trees, a small turquoise pool, hot bright sun',
       boss: 'a desert at sunset in a sandstorm: a giant sandstone temple gate with a golden pharaoh statue, glowing hieroglyphs, red-orange sky',
       side: 'a desert road: sandy ground with sandstone layers below, palm trees, sandstone ruins, golden dunes in the distance, bright blue sky' },
  6: { name: 'Sunken Coral City', day: 'an underwater ruined city on the sea floor: sandy sea-floor ground, colourful coral reefs, swaying kelp, sunken marble columns, sunbeams through blue water, bubbles',
       boss: 'the dark deep abyss of the ocean: a sunken temple with glowing purple runes, giant shells, bioluminescent plants, deep blue darkness, a few light rays',
       side: 'an underwater path on the sea floor: sandy ground with rock layers below, coral reefs, kelp, sunken ruins, blue water and sun rays above' },
};
const MPOSE = {
  windup: 'rearing back and getting ready to attack, body coiled',
  strike: 'lunging forward in mid-attack, striking hard',
  cast: 'roaring with power and using its special ability, magic glowing around it',
  hurt: 'recoiling backwards after being hit, flinching',
  walk1: 'moving forward in mid-stride',
  walk2: 'moving forward in mid-stride, the other step',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function call(body) {
  let r = await fetch(ENDPOINT + '/runsync', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let j = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) throw new Error('RunPod refused the key (' + r.status + '). The key needs access to public endpoints.');
  for (let i = 0; j.id && (j.status === 'IN_QUEUE' || j.status === 'IN_PROGRESS') && i < 80; i++) {
    await sleep(3000);
    r = await fetch(ENDPOINT + '/status/' + j.id, { headers: { Authorization: 'Bearer ' + KEY } });
    j = await r.json().catch(() => ({}));
  }
  if (j.status !== 'COMPLETED' || !j.output || !j.output.result) throw new Error('RunPod: ' + (j.error || j.status || r.status) + ' ' + JSON.stringify(j).slice(0, 200));
  return j.output.result;
}
const urls = fs.existsSync(URLS) ? JSON.parse(fs.readFileSync(URLS, 'utf8')) : {};
let spent = 0, made = 0, failed = 0;
async function job(name, file, prompt, image, size) {
  if (fs.existsSync(file)) return;
  spent += 0.02;
  try {
    const url = await call({ input: { prompt, images: [image], size, seed: 11, output_format: 'jpeg' } });
    const img = await fetch(url); if (!img.ok) throw new Error('download ' + img.status);
    fs.writeFileSync(file, Buffer.from(await img.arrayBuffer()));
    urls[name] = url; fs.writeFileSync(URLS, JSON.stringify(urls, null, 1));
    made++; console.log(`ok  ${name}  (spent about $${spent.toFixed(2)})`);
  } catch (e) { failed++; console.log(`ERR ${name}: ${e.message}`); if (/refused the key/.test(e.message)) process.exit(1); }
}
async function pool(jobs, n = 3) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) await jobs[i++](); })); }

(async () => {
  // 1) the four new monsters and the nine new backgrounds
  const first = [];
  for (const [k, m] of Object.entries(MONSTERS))
    first.push(() => job('enemy_' + k, path.join(ART, `enemy_${k}.jpg`), `Replace this creature with a completely different monster: ${m.what}. ${MONSTER_KEEP}`, SRC + m.from, '1024*1024'));
  for (const [n, p] of Object.entries(PLACES)) {
    first.push(() => job('bg' + n, path.join(ART, `bg${n}.jpg`), `Repaint this battle arena as a different place: ${p.day}. ${PLACE_KEEP}`, SRC + 'bg1.jpg', '1344*768'));
    first.push(() => job('bg' + n + 'b', path.join(ART, `bg${n}b.jpg`), `Repaint this boss battle arena as a different place: ${p.boss}. ${PLACE_KEEP}`, SRC + 'bg1b.jpg', '1344*768'));
    first.push(() => job('lv' + n, path.join(ART, `lv${n}.jpg`), `Repaint this side-scrolling game level as a different place: ${p.side}. ${PLACE_KEEP}`, SRC + 'lv1.jpg', '1344*768'));
  }
  console.log('Making the new monsters and backgrounds...');
  await pool(first);
  // 2) battle poses for each new monster, made from its new painting
  const second = [];
  for (const k of Object.keys(MONSTERS)) for (const [p, what] of Object.entries(MPOSE)) {
    const src = urls['enemy_' + k]; if (!src) continue;
    second.push(() => job(`${k}_${p}`, path.join(POSES_OUT, `${k}_${p}.jpg`),
      `Redraw this exact monster ${what}. Keep exactly the same monster: same body, same colours, same details, same art style. ` +
      'Full body visible, same size and position in the frame, facing the same direction, on the same plain light cream background with a soft ground shadow. No text, no extra creatures.', src, '1024*1024'));
  }
  console.log('Making the monster battle poses...');
  await pool(second);
  console.log(`\nDone: ${made} new images, about $${spent.toFixed(2)} spent.` + (failed ? ` ${failed} failed: run the same command again.` : ' Everything is made.'));
  console.log('Tell Claude it is finished.');
})();
