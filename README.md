# Realm of Valor

A browser hero-collection RPG (original heroes and art), inspired by the idle-RPG genre.

- Register / log in, progress saved on the server
- 13 heroes (tank, warrior, mage, healer, archer, support) with skills, rarities and stars
- Campaign: 3 chapters × 5 stages with bosses, then endless scaling
- Server-side auto battles (speed gauge, energy, skills, shields, heals, crits) animated in the browser
- Summon (free daily + gems, ×10), hero level-up with gold, idle camp rewards, daily gift, leaderboard

No npm dependencies — plain Node 18+.

```
node server.js          # http://localhost:3000
PORT=8080 DATA_DIR=/data node server.js
```
Data is stored in `DATA_DIR/db.json`. A `Dockerfile` is included for Shipvolta/Coolify.

## Battle renderer (Phaser 3)
Battles are drawn with [Phaser 3.90](https://phaser.io) (MIT licence, bundled in `public/vendor/phaser.min.js`, no CDN).
`public/pbattle.js` builds each fighter as a sprite rig (legs + a breathing torso pivoting at the waist) and swaps in
the painted RunPod pose frames. It also adds GPU particles, camera shake/zoom/pan on supers, a spotlight dim and smooth 60 fps tweens.
The fight logic is still `engine.js`, so the server's result check is unchanged.
On WebGL each hero body is a bendable strip (Phaser Rope) driven by springs, so it leans and curves with follow-through instead of moving as one stiff picture. It also adds:
- hit-stop on impacts
- a slow-motion, zoomed-in finishing blow
- deaths that dissolve into drifting motes
- light rays, fog and parallax in the backgrounds
- a soft-focus background, colour wash and speed lines on supers
- sparkles around heroes whose super is ready

`?stiff` turns the bending rig off.
If Phaser can't start (very old browser) the older page-element battle in `public/battle.js` is used. Add `?classic` to the URL to force it.
