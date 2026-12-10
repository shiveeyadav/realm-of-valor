#!/usr/bin/env node
// Makes the game's art on RunPod (Flux image model) and saves it into public/art/.
//
// Run it on your own computer, from the repo folder:
//   Windows (PowerShell):  $env:RUNPOD_API_KEY="your-key"; node tools/runpod-art.js
//   Mac / Linux:           RUNPOD_API_KEY=your-key node tools/runpod-art.js
//
// Options (environment variables):
//   RUNPOD_ENDPOINT  RunPod endpoint id (default: black-forest-labs-flux-1-schnell, a RunPod public endpoint)
//   ONLY             comma list of names to make, e.g. ONLY=bram,lyra,bg1   (default: everything missing)
//   FORCE=1          remake images that already exist
//
// Needs Node 18+ (built-in fetch). No packages.

const fs = require('fs');
const path = require('path');

const KEY = process.env.RUNPOD_API_KEY;
const ENDPOINT = process.env.RUNPOD_ENDPOINT || 'black-forest-labs-flux-1-schnell';
const OUT = path.join(__dirname, '..', 'public', 'art');
const ONLY = (process.env.ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const FORCE = process.env.FORCE === '1';

if (!KEY) { console.error('Set RUNPOD_API_KEY first (see the top of this file).'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });

// One shared style so every picture looks like the same game.
const STYLE = 'mobile fantasy RPG game art in the style of Hero Wars, hand-painted, bold clean outlines, vibrant saturated colors, soft rim light, high detail, polished AAA mobile game splash art';
const PORTRAIT = 'full body character, standing heroic pose, facing right, centered, plain flat light grey background, no text, no logo, no frame';

const HEROES = {
  bram: 'Bram Ironward, a stout armored knight tank with a huge steel tower shield and short sword, steel-blue plate armor, short beard',
  kesh: 'Kesh Duneblade, a desert swordsman warrior with twin curved scimitars, sand-orange wrappings and scarf, agile',
  lyra: 'Lyra Embersong, a young fire mage woman with a glowing staff, red and gold robes, flames swirling around her hands',
  oriel: 'Oriel Dawnmend, a gentle priestess healer in white and gold robes, golden halo light, holding a sun staff',
  fen: 'Fen Quickarrow, a forest ranger archer with a longbow, green hooded cloak, leather armor, quiver of arrows',
  mirelle: 'Mirelle Frostveil, an ice sorceress with pale blue hair, frost crystals floating around her, icy blue gown',
  tor: 'Tor Stonehide, a massive earth giant tank made partly of stone, brown leather and rock armor, giant stone hammer',
  sable: 'Sable Nightveil, a shadow assassin warrior with purple hood and mask, twin daggers, dark violet smoke',
  wren: 'Wren Brightleaf, a cheerful nature druid support with leaf crown, green robes, vines and small glowing spirits',
  goran: 'Goran Thunderfist, a muscular barbarian warrior with lightning crackling around his gauntlets, golden armor, wild hair',
  ysolde: 'Ysolde Moonpetal, a moon priestess healer with lilac robes, silver crescent moon staff, flower petals floating',
  arkos: 'Arkos the Unbroken, a legendary golden paladin tank with ornate gold armor, glowing shield and great sword, crown helm',
  zephra: 'Zephra Skyrend, a sky archer woman with teal feathered wings motif, wind swirling around her bow, teal armor',
};
const MONSTERS = {
  goblin: 'Goblin Raider, a small green goblin with a rusty cleaver and wooden shield, mischievous grin',
  wolf: 'Ash Wolf, a big grey wolf with glowing ember eyes and smoky fur, snarling',
  skeleton: 'Bone Guard, an undead skeleton soldier with cracked helmet, round shield and spear, glowing blue eyes',
  shaman: 'Bog Shaman, a swamp goblin shaman with a skull staff, green magic glow, feathers and bones',
  imp: 'Ember Imp, a small red fire imp with bat wings, holding a fireball, mischievous',
  troll: 'Cave Troll, a huge grey-green cave troll with a giant wooden club, tusks, heavy body',
  wraith: 'Hollow Wraith, a floating ghostly wraith in tattered dark robes, pale cyan glow, empty hood',
  drake: 'Cinder Drake, a young red dragon drake with glowing lava cracks, wings spread, breathing smoke',
};
const BACKGROUNDS = {
  bg1: 'Whisperwood Edge, a sunny enchanted forest clearing battlefield, wide grassy ground, tall trees on the sides, light rays',
  bg2: 'Emberfall Pass, a volcanic mountain pass battlefield, glowing lava rivers in the distance, dark rocks, orange sky',
  bg3: 'Hollow Crown Keep, a ruined haunted castle courtyard battlefield at dusk, broken pillars, purple sky, torches',
};

const jobs = [
  ...Object.entries(HEROES).map(([k, d]) => ({ name: 'hero_' + k, prompt: `${d}. ${PORTRAIT}. ${STYLE}`, w: 768, h: 1024 })),
  ...Object.entries(MONSTERS).map(([k, d]) => ({ name: 'enemy_' + k, prompt: `${d}. ${PORTRAIT.replace('facing right', 'facing left')}. ${STYLE}`, w: 768, h: 1024 })),
  ...Object.entries(BACKGROUNDS).map(([k, d]) => ({ name: k, prompt: `${d}. Side-view game battle background, empty ground in the lower third for fighters, no characters, no text. ${STYLE}`, w: 1344, h: 768 })),
].filter(j => !ONLY.length || ONLY.some(o => j.name === o || j.name.endsWith('_' + o)));

async function call(url, body) {
  const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  if (!r.ok) throw new Error(`RunPod ${r.status}: ${t.slice(0, 300)}`);
  return JSON.parse(t);
}

// Finds the picture in whatever shape the endpoint returns (URL or base64).
function findImage(o) {
  if (!o) return null;
  if (typeof o === 'string') return o.startsWith('http') || o.startsWith('data:') || o.length > 1000 ? o : null;
  if (Array.isArray(o)) { for (const x of o) { const f = findImage(x); if (f) return f; } return null; }
  for (const k of ['image_url', 'image', 'url', 'images', 'output', 'result', 'data']) if (o[k] !== undefined) { const f = findImage(o[k]); if (f) return f; }
  return null;
}

async function make(job) {
  const base = `https://api.runpod.ai/v2/${ENDPOINT}`;
  const input = { prompt: job.prompt, width: job.w, height: job.h, num_inference_steps: 4, guidance: 3.5, seed: Math.floor(Math.random() * 1e9), image_format: 'png' };
  let res = await call(base + '/runsync', { input });
  for (let i = 0; res.status && res.status !== 'COMPLETED' && i < 90; i++) {
    if (res.status === 'FAILED' || res.status === 'CANCELLED') throw new Error('RunPod job ' + res.status + ': ' + JSON.stringify(res.error || res).slice(0, 300));
    await new Promise(r => setTimeout(r, 2000));
    res = await call(`${base}/status/${res.id}`);
  }
  const img = findImage(res.output);
  if (!img) throw new Error('No image in RunPod reply: ' + JSON.stringify(res).slice(0, 300));
  let buf;
  if (img.startsWith('http')) buf = Buffer.from(await (await fetch(img)).arrayBuffer());
  else buf = Buffer.from(img.replace(/^data:image\/\w+;base64,/, ''), 'base64');
  const ext = buf[0] === 0x89 ? 'png' : buf[0] === 0xff ? 'jpg' : 'webp';
  const file = path.join(OUT, `${job.name}.${ext}`);
  fs.writeFileSync(file, buf);
  return file;
}

(async () => {
  console.log(`Making ${jobs.length} images on RunPod endpoint "${ENDPOINT}" into ${OUT}`);
  let ok = 0, fail = 0;
  for (const job of jobs) {
    const exists = ['png', 'jpg', 'webp'].some(e => fs.existsSync(path.join(OUT, `${job.name}.${e}`)));
    if (exists && !FORCE) { console.log('skip  ', job.name, '(already there)'); continue; }
    try { const f = await make(job); ok++; console.log('done  ', job.name, '->', path.basename(f)); }
    catch (e) { fail++; console.log('FAILED', job.name, '-', e.message); }
  }
  console.log(`\nFinished: ${ok} made, ${fail} failed.`);
  if (ok) console.log('Next: git add public/art && git commit -m "Game art from RunPod" && git push');
})();
