// Makes battle poses for each hero from their existing painting, using RunPod's
// Qwen Image Edit 2511 public endpoint ($0.02 per image). The same hero is redrawn
// in a new pose, so battles can switch frames (wind-up, strike, cast, hurt, walk).
//
// Run on your Mac, from the realm-of-valor folder:
//   RUNPOD_API_KEY=your-key node tools/runpod-poses.js kesh          (one hero, 6 images = $0.12)
//   RUNPOD_API_KEY=your-key node tools/runpod-poses.js all           (every hero still missing poses)
//   RUNPOD_API_KEY=your-key node tools/runpod-poses.js all --max 1.50   (stop after spending $1.50)
// Images are saved to tools/poses-out/<hero>_<pose>.jpg. Already-made images are skipped,
// so you can run it again tomorrow and it continues where it stopped.
// Needs Node 18+ (built-in fetch). No packages.

const fs = require('fs'), path = require('path');
const KEY = process.env.RUNPOD_API_KEY;
const ENDPOINT = 'https://api.runpod.ai/v2/qwen-image-edit-2511';
const SRC = 'https://realm-of-valor.shipvolta.com/art/'; // the original paintings, served by the live game
const OUT = path.join(__dirname, 'poses-out');
if (!KEY) { console.error('Set RUNPOD_API_KEY first, e.g.  RUNPOD_API_KEY=your-key node tools/runpod-poses.js kesh'); process.exit(1); }

const ROLE = {
  bram: 'tank', kesh: 'warrior', lyra: 'mage', oriel: 'healer', fen: 'archer', mirelle: 'mage', tor: 'tank',
  sable: 'warrior', wren: 'support', goran: 'warrior', ysolde: 'healer', arkos: 'tank', zephra: 'archer',
};
const KEEP = 'Keep exactly the same character: same face, same outfit, same colours, same weapon, same hand-painted game art style. ' +
  'Full body visible from head to feet, same size and position in the frame, facing right, standing on the same plain light cream background with a soft ground shadow. No text, no extra characters, no new objects.';
const POSES = {
  windup: {
    tank: 'raising the shield and pulling the weapon back, bracing to charge forward',
    warrior: 'pulling the weapon far back over the shoulder, body twisted, ready to strike',
    archer: 'drawing the bowstring back to full draw, aiming forward, arrow nocked',
    mage: 'gathering glowing magic energy between both hands, leaning back slightly',
    healer: 'raising the staff or hands, gathering soft glowing light',
    support: 'raising the staff or hands, gathering soft glowing light',
  },
  strike: {
    tank: 'lunging forward with a powerful shield bash, weapon thrust forward',
    warrior: 'mid-attack, lunging forward with the weapon swung fully forward in a strong slash',
    archer: 'having just released the arrow, bow arm fully extended forward, string hand pulled back by the ear',
    mage: 'throwing a magic blast forward with one hand stretched out, glowing spell leaving the palm',
    healer: 'stretching the staff or hand forward, releasing a beam of healing light',
    support: 'stretching the staff or hand forward, releasing a beam of light',
  },
  cast: {
    tank: 'battle cry with the shield raised high and the weapon lifted, heroic power pose',
    warrior: 'heroic power pose with the weapon raised high above the head, shouting a battle cry',
    archer: 'aiming the bow upward at the sky to fire a volley, heroic pose',
    mage: 'both arms raised high above the head casting a great spell, magic swirling around',
    healer: 'both arms raised high, eyes closed, glowing with holy light',
    support: 'both arms raised high, glowing with magical light',
  },
  hurt: { _: 'recoiling backwards after being hit, flinching, leaning back, one arm raised defensively' },
  walk1: { _: 'walking forward in mid-stride, left leg forward and right leg back, arms swinging naturally' },
  walk2: { _: 'walking forward in mid-stride, right leg forward and left leg back, arms swinging naturally' },
};

const args = process.argv.slice(2);
const maxIdx = args.indexOf('--max'); const MAX = maxIdx >= 0 ? parseFloat(args[maxIdx + 1]) : 1.9;
const who = args.filter((a, i) => !a.startsWith('--') && (maxIdx < 0 || i !== maxIdx + 1));
const heroes = !who.length || who[0] === 'all' ? Object.keys(ROLE) : who;
for (const h of heroes) if (!ROLE[h]) { console.error('Unknown hero: ' + h + '. Heroes: ' + Object.keys(ROLE).join(', ')); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function call(body) {
  let r = await fetch(ENDPOINT + '/runsync', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let j = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) throw new Error('RunPod refused the key (' + r.status + '). The key needs access to public endpoints.');
  for (let i = 0; j.id && (j.status === 'IN_QUEUE' || j.status === 'IN_PROGRESS') && i < 60; i++) {
    await sleep(3000);
    r = await fetch(ENDPOINT + '/status/' + j.id, { headers: { Authorization: 'Bearer ' + KEY } });
    j = await r.json().catch(() => ({}));
  }
  if (j.status !== 'COMPLETED' || !j.output || !j.output.result) throw new Error('RunPod: ' + (j.error || j.status || r.status) + ' ' + JSON.stringify(j).slice(0, 200));
  return j.output;
}

(async () => {
  let spent = 0, made = 0;
  const jobs = [];
  for (const h of heroes) for (const p of Object.keys(POSES)) {
    const file = path.join(OUT, `${h}_${p}.jpg`);
    if (!fs.existsSync(file)) jobs.push({ h, p, file });
  }
  console.log(`${jobs.length} images to make (about $${(jobs.length * 0.02).toFixed(2)}), budget $${MAX}`);
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      if (spent + 0.02 > MAX + 1e-9) return;
      const { h, p, file } = jobs[next++];
      const role = ROLE[h], pose = POSES[p][role] || POSES[p]._;
      try {
        spent += 0.02;
        const out = await call({ input: { prompt: `Redraw this character ${pose}. ${KEEP}`, images: [SRC + 'hero_' + h + '.jpg'], size: '1024*1024', seed: 7, output_format: 'jpeg' } });
        const img = await fetch(out.result); if (!img.ok) throw new Error('download ' + img.status);
        fs.writeFileSync(file, Buffer.from(await img.arrayBuffer()));
        made++; console.log(`ok  ${h} ${p}  (spent $${spent.toFixed(2)})`);
      } catch (e) { console.log(`ERR ${h} ${p}: ${e.message}`); if (/refused the key/.test(e.message)) process.exit(1); }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  const left = jobs.length - made;
  console.log(`\nDone: ${made} new images, about $${spent.toFixed(2)} spent.` + (left ? ` ${left} still to make: run the same command again later.` : ''));
  console.log('Next: git add tools/poses-out && git commit -m "Hero poses" && git push');
})();
