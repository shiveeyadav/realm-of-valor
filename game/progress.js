// Hero progression beyond levels and stars (like Hero Wars): skill levels, gear slots and colour ranks.
const RANKS = [
  { name: 'White', color: '#d8d8d8' }, { name: 'Green', color: '#4fd06a' }, { name: 'Blue', color: '#4aa3ff' },
  { name: 'Violet', color: '#b46bff' }, { name: 'Orange', color: '#ff9a3a' }, { name: 'Red', color: '#ff4b4b' },
];
const SLOTS = [
  { id: 'blade', name: 'Blade', icon: '🗡️', stat: 'attack', add: { atk: 0.05 } },
  { id: 'plate', name: 'Plate', icon: '🥋', stat: 'health', add: { hp: 0.06 } },
  { id: 'helm', name: 'Helm', icon: '⛑️', stat: 'armor', add: { armor: 0.10 } },
  { id: 'charm', name: 'Charm', icon: '📿', stat: 'attack + health', add: { atk: 0.025, hp: 0.03 } },
];
const RANK_BONUS = 0.12, SKILL_MAX = 10;
const itemsNeeded = rank => rank + 1;                         // items of that kind to fill one slot
const promoteCost = rank => 2000 * (rank + 1) * (rank + 1);   // gold
const skillCost = lv => Math.round(600 * Math.pow(lv, 1.6));  // gold to go from lv to lv+1
const skillNeedsLevel = lv => lv * 3 - 1;                         // hero level needed to go to lv+1
// multipliers for a hero record { rank, gear: { blade: true, ... }, skill }
function gearMul(h) {
  const r = (h && h.rank) || 0, g = (h && h.gear) || {}, m = { hp: 1 + RANK_BONUS * r, atk: 1 + RANK_BONUS * r, armor: 1 + RANK_BONUS * r };
  for (const s of SLOTS) if (g[s.id]) for (const k in s.add) m[k] += s.add[k] * (r + 1);
  const pb = h && h.petBonus; if (pb) for (const k in pb) if (k in m) m[k] += pb[k]; // pet patron
  const ar = h && h.art; if (ar) for (const a of ARTIFACTS) { const lv = ar[a.id] || 0; for (const k in a.per) m[k] += a.per[k] * lv; } // artifacts
  return m;
}
// Artifacts (like Hero Wars): every hero has a Weapon, a Book and a Ring that unlock at hero level 20 and level up to 40
// with Artifact Essence (from Airship Expeditions, Outland and the Tower) and gold.
const ARTIFACTS = [
  { id: 'weapon', name: 'Weapon', icon: '⚔️', stat: 'attack', per: { atk: 0.015 } },
  { id: 'book', name: 'Book', icon: '📖', stat: 'health + attack', per: { hp: 0.012, atk: 0.006 } },
  { id: 'ring', name: 'Ring', icon: '💍', stat: 'armor', per: { armor: 0.02 } },
];
const ART_UNLOCK = 20, ART_MAX = 40;
const artCost = lv => ({ essence: Math.ceil(5 * Math.pow(lv, 1.25)), gold: Math.round(400 * Math.pow(lv, 1.4) / 10) * 10 }); // to go from lv to lv+1
const skillMul = h => 1 + 0.1 * (((h && h.skill) || 1) - 1);
module.exports = { RANKS, SLOTS, itemsNeeded, promoteCost, skillCost, skillNeedsLevel, gearMul, skillMul, SKILL_MAX, ARTIFACTS, ART_UNLOCK, ART_MAX, artCost };
