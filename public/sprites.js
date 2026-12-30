// Chapter costumes (like Hero Wars skins): in chapters 4-6 heroes wear a frost / desert / sea outfit when one is painted.
// Winter Festival: from 1 December to 15 January the original heroes wear their winter outfit everywhere else.
window.RovSkin = (() => {
  const THEMES = [null, null, null, 'frost', 'desert', 'sea', null, null, null, null];
  const HAS = new Set(window.ROV_SKINS || []);
  return {
    theme: ch => THEMES[((ch || 1) - 1) % THEMES.length],
    festival: (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 15),
    key(k, ch) { const t = THEMES[((ch || 1) - 1) % THEMES.length]; if (t && HAS.has(k + '-' + t)) return k + '-' + t; return this.festival() && HAS.has(k + '-winter') ? k + '-winter' : k; },
    base: k => String(k).split('-')[0], list: () => [...HAS],
  };
})();
// Hand-drawn SVG fighters and battle backgrounds (no image files).
// Every sprite faces right in a 120x140 box; enemies are mirrored by the battle view.
(function () {
  let uid = 0;
  const shade = (hex, amt) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v + (amt > 0 ? (255 - v) * amt : v * amt)))));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  };
  const OUT = 'stroke="#1b1424" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"';

  function grad(id, color) {
    return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(color, .35)}"/><stop offset=".55" stop-color="${color}"/><stop offset="1" stop-color="${shade(color, -.35)}"/></linearGradient>`;
  }
  function eyes(x, y, col = '#1b1424', glow) {
    const g = glow ? `filter="url(#glow${uid})"` : '';
    return `<g ${g}><ellipse cx="${x}" cy="${y}" rx="3.2" ry="4.2" fill="${col}"/><ellipse cx="${x + 9}" cy="${y}" rx="3.2" ry="4.2" fill="${col}"/>${glow ? '' : `<circle cx="${x + 1}" cy="${y - 1.5}" r="1.2" fill="#fff"/><circle cx="${x + 10}" cy="${y - 1.5}" r="1.2" fill="#fff"/>`}</g>`;
  }

  // ---------- weapons (drawn inside the swinging arm group, hand at 0,0) ----------
  const W = {
    sword: (c = '#dfe6ee') => `<rect x="-3" y="-4" width="6" height="12" rx="2" fill="#6b4a2a" ${OUT}/><rect x="-9" y="-8" width="18" height="5" rx="2" fill="#c9a24a" ${OUT}/><path d="M-4 -8 L-4 -50 L0 -58 L4 -50 L4 -8 Z" fill="${c}" ${OUT}/><path d="M0 -12 L0 -52" stroke="#fff8" stroke-width="1.6"/>`,
    bigsword: () => `<rect x="-3" y="-4" width="6" height="14" rx="2" fill="#4a2f1a" ${OUT}/><rect x="-11" y="-9" width="22" height="6" rx="2" fill="#d8b04a" ${OUT}/><path d="M-6 -9 L-6 -62 L0 -72 L6 -62 L6 -9 Z" fill="#e8eef5" ${OUT}/><path d="M0 -14 L0 -64" stroke="#fff9" stroke-width="2"/>`,
    dagger: () => `<rect x="-2.5" y="-3" width="5" height="9" rx="2" fill="#3a2a4a" ${OUT}/><path d="M-3 -4 L-3 -26 L0 -32 L3 -26 L3 -4 Z" fill="#b8c0e0" ${OUT}/>`,
    hammer: () => `<rect x="-3" y="-50" width="6" height="56" rx="2" fill="#6b4a2a" ${OUT}/><rect x="-14" y="-64" width="28" height="18" rx="4" fill="#9aa3ad" ${OUT}/><path d="M-6 -60 l4 6 l-3 0 l4 6" stroke="#ffe25a" stroke-width="2.4" fill="none"/>`,
    staff: (orb) => `<rect x="-2.5" y="-62" width="5" height="72" rx="2" fill="#7a5530" ${OUT}/><circle cx="0" cy="-68" r="9" fill="${orb}" ${OUT}/><circle cx="-3" cy="-71" r="3" fill="#fff9"/><circle cx="0" cy="-68" r="15" fill="${orb}" opacity=".25"/>`,
    star: (orb) => `<rect x="-2.5" y="-58" width="5" height="68" rx="2" fill="#e8d7a0" ${OUT}/><path d="M0 -80 L5 -68 L18 -66 L8 -58 L11 -45 L0 -52 L-11 -45 L-8 -58 L-18 -66 L-5 -68 Z" fill="${orb}" ${OUT}/>`,
    wand: () => `<rect x="-2" y="-34" width="4" height="40" rx="2" fill="#5a8a3a" ${OUT}/><path d="M0 -36 C -12 -46 -6 -58 0 -60 C 6 -58 12 -46 0 -36 Z" fill="#9be06a" ${OUT}/>`,
    bow: (c = '#8a5a2a') => `<path d="M2 -42 C 24 -30 24 22 2 34" fill="none" stroke="#1b1424" stroke-width="7"/><path d="M2 -42 C 24 -30 24 22 2 34" fill="none" stroke="${c}" stroke-width="4"/><path d="M2 -42 L2 34" stroke="#eee" stroke-width="1.4"/>`,
    club: () => `<path d="M-4 6 L-7 -40 C -10 -62 14 -64 10 -40 L4 6 Z" fill="#7a5a3a" ${OUT}/><circle cx="-4" cy="-44" r="2.5" fill="#4a3420"/><circle cx="5" cy="-52" r="2.5" fill="#4a3420"/>`,
    shield: (c) => `<path d="M-18 -26 L18 -26 L18 4 C 18 22 0 32 0 32 C 0 32 -18 22 -18 4 Z" fill="${c}" ${OUT}/><path d="M-10 -18 L10 -18 L10 2 C 10 13 0 20 0 20 C 0 20 -10 13 -10 2 Z" fill="none" stroke="#fff6" stroke-width="2.4"/>`,
    skullstaff: () => `<rect x="-2.5" y="-56" width="5" height="66" rx="2" fill="#5a4a30" ${OUT}/><circle cx="0" cy="-62" r="9" fill="#e8e2c8" ${OUT}/><circle cx="-3" cy="-63" r="2.2" fill="#3a2a1a"/><circle cx="3.5" cy="-63" r="2.2" fill="#3a2a1a"/><circle cx="0" cy="-62" r="15" fill="#6ae0a0" opacity=".25"/>`,
  };

  // ---------- humanoid hero ----------
  function hero(o) {
    const id = ++uid, c = o.color, g = `g${id}`;
    const skin = o.skin || '#f3c9a2', hair = o.hair || shade(c, -.45);
    const cape = o.cape ? `<path d="M44 58 C 30 70 26 100 30 116 L 56 112 Z" fill="${shade(c, -.25)}" ${OUT}/>` : '';
    const robe = o.robe
      ? `<path d="M42 60 L78 60 L88 118 L32 118 Z" fill="url(#${g})" ${OUT}/><path d="M60 62 L60 116" stroke="${shade(c, -.4)}" stroke-width="2"/>`
      : `<path d="M44 60 L76 60 L80 98 L40 98 Z" fill="url(#${g})" ${OUT}/><rect x="40" y="88" width="40" height="7" rx="2" fill="${shade(c, -.5)}" ${OUT}/><rect x="45" y="98" width="11" height="20" rx="4" fill="#3a3040" ${OUT}/><rect x="64" y="98" width="11" height="20" rx="4" fill="#3a3040" ${OUT}/>`;
    const armor = o.armor ? `<path d="M44 60 L76 60 L74 78 L46 78 Z" fill="${o.armor}" ${OUT}/><circle cx="46" cy="62" r="8" fill="${o.armor}" ${OUT}/><circle cx="74" cy="62" r="8" fill="${o.armor}" ${OUT}/>` : '';
    const head = `<circle cx="60" cy="40" r="19" fill="${skin}" ${OUT}/>${eyes(60, 41)}<path d="M66 50 q3 2 6 0" stroke="#1b1424" stroke-width="2" fill="none"/>`;
    const hat = {
      helm: `<path d="M40 40 C 40 16 80 16 80 40 L80 44 L74 44 L74 36 L46 36 L46 44 L40 44 Z" fill="#aab4c0" ${OUT}/><rect x="57" y="16" width="6" height="12" rx="2" fill="${c}" ${OUT}/>`,
      hair: `<path d="M41 38 C 38 14 82 12 80 36 C 72 28 58 26 46 32 Z" fill="${hair}" ${OUT}/>`,
      wizard: `<path d="M38 32 L84 32 L66 -6 L76 -14 Z" fill="${c}" ${OUT}/><ellipse cx="61" cy="32" rx="26" ry="6" fill="${shade(c, -.3)}" ${OUT}/><circle cx="62" cy="14" r="3" fill="#ffe27a"/>`,
      hood: `<path d="M38 46 C 34 10 86 10 82 46 L76 40 C 74 24 46 24 44 40 Z" fill="${shade(c, -.2)}" ${OUT}/>`,
      halo: `<path d="M41 38 C 38 16 82 14 80 36 C 72 30 58 28 46 32 Z" fill="${hair}" ${OUT}/><ellipse cx="60" cy="14" rx="16" ry="5" fill="none" stroke="#ffe27a" stroke-width="3.5"/>`,
      leaf: `<path d="M41 38 C 38 16 82 14 80 36 C 72 30 58 28 46 32 Z" fill="${hair}" ${OUT}/><path d="M44 26 q6 -12 12 -2 q6 -12 12 -2 q6 -12 10 0" fill="#7ad06a" ${OUT}/>`,
      crown: `<path d="M41 38 C 38 16 82 14 80 36 C 72 30 58 28 46 32 Z" fill="${hair}" ${OUT}/><path d="M44 24 L46 8 L53 18 L60 4 L67 18 L74 8 L76 24 Z" fill="#ffd24a" ${OUT}/><circle cx="60" cy="12" r="2.5" fill="#e0533a"/>`,
      mask: `<path d="M41 38 C 38 14 82 12 80 36 C 72 28 58 26 46 32 Z" fill="${hair}" ${OUT}/><rect x="42" y="44" width="38" height="12" rx="5" fill="${shade(c, -.4)}" ${OUT}/>`,
    }[o.hat || 'hair'];
    const back = o.back || '';
    const front = o.front || '';
    return `<svg viewBox="0 0 120 140" class="spr"><defs>${grad(g, c)}</defs>
      <g class="back">${back}</g>${cape}
      <g class="body">${robe}${armor}${head}${hat}</g>
      <g class="arm" style="transform-origin:76px 70px"><path d="M74 64 L90 80" stroke="${skin}" stroke-width="9" stroke-linecap="round"/><path d="M74 64 L90 80" stroke="#1b1424" stroke-width="12" stroke-linecap="round" opacity=".0"/><g transform="translate(92 82) rotate(${o.weaponAngle ?? 20})">${o.weapon || ''}</g></g>
      <g class="front">${front}</g></svg>`;
  }

  const HEROES = {
    bram: c => hero({ color: c, hat: 'helm', armor: '#8e99a6', weapon: W.sword(), front: `<g transform="translate(48 84)">${W.shield('#5a6a80')}</g>` }),
    kesh: c => hero({ color: c, hat: 'hair', cape: true, weapon: W.bigsword(), hair: '#3a2414', skin: '#d9a072' }),
    lyra: c => hero({ color: c, hat: 'wizard', robe: true, weapon: W.staff('#ff7a3a'), hair: '#a02a1a' }),
    oriel: c => hero({ color: c, hat: 'halo', robe: true, weapon: W.star('#ffe27a'), hair: '#e8c060' }),
    fen: c => hero({ color: c, hat: 'hood', weapon: W.bow(), weaponAngle: 0, back: `<rect x="30" y="56" width="10" height="34" rx="3" fill="#7a5530" ${OUT}/><path d="M33 56 l2 -10 M37 56 l2 -10" stroke="#e8e8e8" stroke-width="2"/>` }),
    mirelle: c => hero({ color: c, hat: 'wizard', robe: true, weapon: W.staff('#9fe0ff'), hair: '#dff4ff' }),
    tor: c => hero({ color: c, hat: 'helm', armor: '#7a6a5a', weapon: W.hammer(), skin: '#c89a74', front: `<g transform="translate(46 86)">${W.shield('#6a5a4a')}</g>` }),
    sable: c => hero({ color: c, hat: 'mask', cape: true, weapon: W.dagger(), hair: '#1e1428' }),
    wren: c => hero({ color: c, hat: 'leaf', weapon: W.wand(), hair: '#6a4a2a' }),
    goran: c => hero({ color: c, hat: 'hair', armor: '#c8a040', weapon: W.hammer(), hair: '#f0d070', skin: '#e0b088' }),
    ysolde: c => hero({ color: c, hat: 'halo', robe: true, weapon: W.star('#d8b8ff'), hair: '#f0e8ff' }),
    arkos: c => hero({ color: c, hat: 'crown', armor: '#e0b040', cape: true, weapon: W.bigsword(), front: `<g transform="translate(46 86)">${W.shield('#c89030')}</g>` }),
    zephra: c => hero({ color: c, hat: 'hood', cape: true, weapon: W.bow('#3ac8c0'), weaponAngle: 0, hair: '#bff' }),
  };

  // ---------- monsters ----------
  function mon(body, defs = '') { return `<svg viewBox="0 0 120 140" class="spr"><defs>${defs}</defs>${body}</svg>`; }
  const ENEMIES = {
    goblin: c => { const g = 'g' + (++uid); return mon(`<g class="body">
        <rect x="47" y="100" width="10" height="20" rx="4" fill="#3a3020" ${OUT}/><rect x="63" y="100" width="10" height="20" rx="4" fill="#3a3020" ${OUT}/>
        <path d="M46 68 L76 68 L80 104 L42 104 Z" fill="#7a5a3a" ${OUT}/>
        <path d="M30 40 L44 50 L42 58 Z" fill="${c}" ${OUT}/><path d="M90 40 L76 50 L78 58 Z" fill="${c}" ${OUT}/>
        <circle cx="60" cy="52" r="20" fill="url(#${g})" ${OUT}/>${eyes(57, 50, '#ffd23a', true)}<path d="M62 62 l3 3 l3 -3 l3 3" stroke="#fff" stroke-width="2" fill="none"/></g>
        <g class="arm" style="transform-origin:76px 76px"><path d="M74 76 L88 86" stroke="${c}" stroke-width="8" stroke-linecap="round"/><g transform="translate(90 88) rotate(30)">${W.dagger()}</g></g>`,
      grad(g, c) + glowDef()); },
    wolf: c => { const g = 'g' + (++uid); return mon(`<g class="body">
        <path d="M20 76 C 8 62 14 50 22 56" stroke="${shade(c, -.2)}" stroke-width="9" fill="none" stroke-linecap="round"/>
        <rect x="28" y="96" width="9" height="24" rx="4" fill="${shade(c, -.3)}" ${OUT}/><rect x="72" y="96" width="9" height="24" rx="4" fill="${shade(c, -.3)}" ${OUT}/>
        <ellipse cx="54" cy="88" rx="32" ry="18" fill="url(#${g})" ${OUT}/>
        <path d="M70 60 L76 42 L84 58 Z" fill="${c}" ${OUT}/><path d="M80 62 L92 46 L94 64 Z" fill="${c}" ${OUT}/>
        <path d="M68 66 C 72 56 92 56 98 70 L112 76 C 112 84 100 88 92 86 C 82 90 70 84 68 76 Z" fill="url(#${g})" ${OUT}/>
        <circle cx="88" cy="68" r="3.2" fill="#ffd23a"/><circle cx="111" cy="76" r="3" fill="#1b1424"/><path d="M96 84 l3 4 l3 -4" stroke="#fff" stroke-width="2" fill="none"/></g>
        <g class="arm" style="transform-origin:90px 80px"></g>`, grad(g, c)); },
    skeleton: c => mon(`<g class="body">
        <rect x="49" y="98" width="7" height="22" rx="3" fill="#e8e2c8" ${OUT}/><rect x="64" y="98" width="7" height="22" rx="3" fill="#e8e2c8" ${OUT}/>
        <path d="M46 62 L74 62 L72 98 L48 98 Z" fill="#3a3a44" ${OUT}/>${[68, 76, 84].map(y => `<path d="M50 ${y} L70 ${y}" stroke="#e8e2c8" stroke-width="3"/>`).join('')}
        <circle cx="60" cy="42" r="18" fill="#efe9d2" ${OUT}/><circle cx="54" cy="42" r="5" fill="#1b1424"/><circle cx="67" cy="42" r="5" fill="#1b1424"/><circle cx="54" cy="42" r="1.6" fill="#ff5a3a"/><circle cx="67" cy="42" r="1.6" fill="#ff5a3a"/><path d="M54 54 L66 54" stroke="#1b1424" stroke-width="2"/>
        <g transform="translate(46 84)">${W.shield('#5a5040')}</g></g>
        <g class="arm" style="transform-origin:74px 68px"><path d="M72 66 L88 80" stroke="#e8e2c8" stroke-width="6" stroke-linecap="round"/><g transform="translate(90 82) rotate(20)">${W.sword('#b0b0a0')}</g></g>`),
    shaman: c => { const g = 'g' + (++uid); return mon(`<g class="body">
        <path d="M40 60 L80 60 L92 120 L28 120 Z" fill="url(#${g})" ${OUT}/>
        <path d="M36 52 C 30 14 90 14 84 52 L76 46 C 72 30 48 30 44 46 Z" fill="${shade(c, -.3)}" ${OUT}/>
        <ellipse cx="60" cy="48" rx="15" ry="13" fill="#1b2a24"/>${eyes(54, 47, '#7aff9a', true)}
        <path d="M44 80 L76 80" stroke="#c8b060" stroke-width="3"/></g>
        <g class="arm" style="transform-origin:76px 70px"><path d="M74 68 L88 80" stroke="${c}" stroke-width="8" stroke-linecap="round"/><g transform="translate(90 84) rotate(10)">${W.skullstaff()}</g></g>`, grad(g, c) + glowDef()); },
    imp: c => { const g = 'g' + (++uid); return mon(`<g class="body">
        <path d="M44 66 C 14 50 12 84 30 92 C 30 80 40 76 46 78 Z" fill="${shade(c, -.35)}" ${OUT}/>
        <path d="M54 100 C 40 118 26 106 20 112" stroke="${c}" stroke-width="4" fill="none"/><path d="M18 108 l2 8 l6 -4 Z" fill="${c}"/>
        <rect x="50" y="98" width="8" height="18" rx="3" fill="${shade(c, -.4)}" ${OUT}/><rect x="64" y="98" width="8" height="18" rx="3" fill="${shade(c, -.4)}" ${OUT}/>
        <ellipse cx="61" cy="84" rx="16" ry="18" fill="url(#${g})" ${OUT}/>
        <circle cx="62" cy="52" r="18" fill="url(#${g})" ${OUT}/><path d="M48 40 L42 22 L56 36 Z" fill="#3a1a1a" ${OUT}/><path d="M76 40 L84 22 L70 36 Z" fill="#3a1a1a" ${OUT}/>
        ${eyes(58, 51, '#ffe23a', true)}<path d="M58 62 q6 5 12 0" stroke="#1b1424" stroke-width="2.4" fill="#fff"/></g>
        <g class="arm" style="transform-origin:76px 80px"><path d="M74 80 L86 88" stroke="${c}" stroke-width="7" stroke-linecap="round"/><g transform="translate(88 86)"><circle r="8" fill="#ffb03a"/><circle r="13" fill="#ff7a2a" opacity=".35"/></g></g>`, grad(g, c) + glowDef()); },
    troll: c => { const g = 'g' + (++uid); return mon(`<g class="body">
        <rect x="38" y="104" width="16" height="18" rx="6" fill="${shade(c, -.35)}" ${OUT}/><rect x="66" y="104" width="16" height="18" rx="6" fill="${shade(c, -.35)}" ${OUT}/>
        <path d="M28 60 C 26 40 94 40 92 60 L90 108 L30 108 Z" fill="url(#${g})" ${OUT}/>
        <path d="M30 86 L90 86 L88 104 L32 104 Z" fill="#6a4a2a" ${OUT}/>
        <circle cx="64" cy="40" r="16" fill="url(#${g})" ${OUT}/>${eyes(58, 38, '#ffd23a', true)}<path d="M60 50 l2 -4 l2 4 M70 50 l2 -4 l2 4" stroke="#fff" stroke-width="2" fill="none"/></g>
        <g class="arm" style="transform-origin:86px 66px"><path d="M84 64 L98 84" stroke="${c}" stroke-width="13" stroke-linecap="round"/><g transform="translate(100 88) rotate(24)">${W.club()}</g></g>`, grad(g, c) + glowDef()); },
    wraith: c => { const g = 'g' + (++uid); return mon(`<g class="body" opacity=".92">
        <path d="M34 54 C 34 20 86 20 86 54 L90 118 L80 106 L72 120 L62 106 L52 120 L44 106 L30 118 Z" fill="url(#${g})" ${OUT}/>
        <ellipse cx="60" cy="50" rx="17" ry="15" fill="#120c1c"/>${eyes(53, 49, '#9af0ff', true)}</g>
        <g class="arm" style="transform-origin:80px 70px"><path d="M78 68 C 92 66 96 80 100 86" stroke="${shade(c, -.1)}" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M100 86 l6 -4 M100 86 l7 2 M100 86 l3 6" stroke="#e8f0ff" stroke-width="2.4"/></g>`, grad(g, c) + glowDef()); },
    drake: c => { const g = 'g' + (++uid); return mon(`<g class="body">
        <path d="M44 70 C 20 30 -6 40 4 70 C 16 60 26 66 30 78 Z" fill="${shade(c, -.3)}" ${OUT}/>
        <path d="M30 96 C 12 100 6 116 -4 112" stroke="${c}" stroke-width="10" fill="none" stroke-linecap="round"/>
        <rect x="38" y="100" width="12" height="20" rx="4" fill="${shade(c, -.4)}" ${OUT}/><rect x="66" y="100" width="12" height="20" rx="4" fill="${shade(c, -.4)}" ${OUT}/>
        <ellipse cx="56" cy="90" rx="30" ry="20" fill="url(#${g})" ${OUT}/><ellipse cx="62" cy="96" rx="16" ry="10" fill="#f0c070" opacity=".8"/>
        <path d="M70 80 C 74 56 82 46 92 44" stroke="${c}" stroke-width="14" fill="none" stroke-linecap="round"/>
        <path d="M84 38 C 92 30 112 32 118 44 C 114 52 100 54 90 52 Z" fill="url(#${g})" ${OUT}/><path d="M88 36 L84 22 L94 34 Z" fill="#e8d8b0" ${OUT}/>
        <circle cx="100" cy="40" r="3.4" fill="#ffe23a"/><path d="M106 50 l3 3 l3 -3" stroke="#fff" stroke-width="1.8" fill="none"/></g>
        <g class="arm" style="transform-origin:110px 46px"></g>`, grad(g, c) + glowDef()); },
  };
  function glowDef() { return `<filter id="glow${uid}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`; }

  // Painted art (made on RunPod) for every hero and monster; falls back to the SVG drawings.
  const ART = new Set(['arkos','bram','fen','goran','kesh','lyra','mirelle','oriel','sable','tor','wren','ysolde','zephra','ignar','nerith','gromm','aeris','kira','bjorn','zahra','amun','marina','thalos',
    'drake','goblin','imp','shaman','skeleton','troll','wolf','wraith','yeti','scorpion','naga','kraken']);
  const HEROKEYS = new Set(['arkos','bram','fen','goran','kesh','lyra','mirelle','oriel','sable','tor','wren','ysolde','zephra','ignar','nerith','gromm','aeris','kira','bjorn','zahra','amun','marina','thalos']);
  const artName = k => (HEROKEYS.has(String(k).split('-')[0]) ? 'hero_' : 'enemy_') + k;
  function art(key) { return ART.has(String(key).split('-')[0]) ? `<img class="art" src="/art/cut/${artName(key)}.webp" alt="" draggable="false">` : ''; }
  function face(key) { return ART.has(String(key).split('-')[0]) ? `/art/face/${artName(key)}.jpg` : ''; }
  // Battle rig: the painted figure split into hips-down and waist-up layers so the torso can
  // breathe, wind up, swing and recoil (like Hero Wars' skeletal animation, from one painting).
  function rig(key) {
    const src = `/art/cut/${artName(key)}.webp`;
    return `<span class="rig"><span class="leg l"><img class="art lo" src="${src}" alt="" draggable="false"></span><span class="leg r"><img class="art lo" src="${src}" alt="" draggable="false"></span><span class="up"><img class="art" src="${src}" alt="" draggable="false"></span></span>`;
  }
  function sprite(u) {
    if (ART.has(u.key)) return rig(u.key);
    const f = (u.side === 'a' ? HEROES : ENEMIES)[u.key];
    if (f) return f(u.color);
    return hero({ color: u.color, weapon: W.sword() });
  }
  const SIZE = { troll: 1.3, drake: 1.3, wolf: 1.05, imp: .92, goblin: .95, yeti: 1.3, kraken: 1.35, scorpion: 1.1 };

  // ---------- backgrounds ----------
  function scene(chapter) {
    const k = ((chapter || 1) - 1) % 10;
    // two layers drifting at different speeds give the field depth (parallax)
    return `<div class="bgart" style="background-image:url(/art/bg${k + 1}.jpg)"></div><div class="bgfg" style="background-image:url(/art/bg${k + 1}.jpg)"></div><div class="bgshade"></div>`;
  }
  function sceneSvg(chapter) {
    const k = ((chapter || 1) - 1) % 6; // hand-drawn fallback scenes exist for the first six places
    const P = [
      { sky: ['#7ec8f0', '#cfeaf7'], sun: '#fff6c8', far: '#7fa6b8', mid: '#4e8a5a', near: '#3a6e40', ground: ['#7aa84a', '#4d7a32'], trees: '#2f5a2e', deco: 'trees' },
      { sky: ['#3a1424', '#c0542a'], sun: '#ffb04a', far: '#5a2a30', mid: '#4a2420', near: '#2e1612', ground: ['#6a3a24', '#3a1e14'], trees: '#1e0e0a', deco: 'rocks' },
      { sky: ['#0e1030', '#3a2a6a'], sun: '#e8ecff', far: '#2a2a5a', mid: '#22224a', near: '#181838', ground: ['#3a3a5a', '#22223a'], trees: '#12122a', deco: 'ruins' },
      { sky: ['#9cc8ea', '#e8f4fc'], sun: '#ffffff', far: '#c8dcec', mid: '#a8c4da', near: '#86a8c4', ground: ['#f2f8fc', '#c8dcea'], trees: '#3a5a6a', deco: 'trees' },
      { sky: ['#f0b050', '#fce6a8'], sun: '#fff4c8', far: '#d8a060', mid: '#c88a48', near: '#b07438', ground: ['#e8c47a', '#c89a50'], trees: '#7a5a2a', deco: 'rocks' },
      { sky: ['#0a3a6a', '#2a8ab8'], sun: '#bff4ff', far: '#1a5a80', mid: '#14486a', near: '#0e3854', ground: ['#c8b88a', '#8a7a58'], trees: '#1a6a6a', deco: 'ruins' },
    ][k];
    const hills = (y, amp, col, seed) => {
      let d = `M0 600 L0 ${y}`;
      for (let x = 0; x <= 1000; x += 50) d += ` L${x} ${y - Math.abs(Math.sin((x + seed) / 97) * amp + Math.sin((x + seed) / 41) * amp * .35)}`;
      return `<path d="${d} L1000 600 Z" fill="${col}"/>`;
    };
    const deco = P.deco === 'trees'
      ? [60, 170, 820, 930, 300, 700].map((x, i) => `<g transform="translate(${x} ${300 + (i % 2) * 14})"><rect x="-6" y="0" width="12" height="40" fill="#4a3020"/><path d="M0 -70 L34 6 L-34 6 Z" fill="${P.trees}"/><path d="M0 -96 L26 -30 L-26 -30 Z" fill="${shade(P.trees, .12)}"/></g>`).join('')
      : P.deco === 'rocks'
        ? [80, 240, 760, 900].map((x, i) => `<path d="M${x - 50} 330 L${x - 20} ${250 - i * 10} L${x + 10} 280 L${x + 40} ${230 + i * 8} L${x + 60} 330 Z" fill="${P.trees}"/>`).join('') + [130, 520, 860].map(x => `<circle cx="${x}" cy="200" r="2" fill="#ffb04a"><animate attributeName="cy" values="330;150" dur="${4 + x % 3}s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="${4 + x % 3}s" repeatCount="indefinite"/></circle>`).join('')
        : [100, 260, 760, 900].map((x, i) => `<g fill="${P.trees}"><rect x="${x - 14}" y="${210 + i * 6}" width="28" height="120"/><rect x="${x - 22}" y="${200 + i * 6}" width="44" height="14"/></g>`).join('') + [...Array(30)].map((_, i) => `<circle cx="${(i * 137) % 1000}" cy="${(i * 53) % 200}" r="${i % 3 ? 1 : 1.8}" fill="#fff" opacity=".8"/>`).join('');
    return `<svg class="bg" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="sky${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.sky[0]}"/><stop offset="1" stop-color="${P.sky[1]}"/></linearGradient>
      <linearGradient id="grd${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.ground[0]}"/><stop offset="1" stop-color="${P.ground[1]}"/></linearGradient>
      <radialGradient id="sun${k}"><stop offset="0" stop-color="${P.sun}"/><stop offset=".4" stop-color="${P.sun}" stop-opacity=".5"/><stop offset="1" stop-color="${P.sun}" stop-opacity="0"/></radialGradient></defs>
      <rect width="1000" height="600" fill="url(#sky${k})"/>
      <circle cx="${k === 1 ? 500 : 780}" cy="${k === 1 ? 250 : 110}" r="150" fill="url(#sun${k})"/>
      <g class="clouds" opacity="${k === 2 ? .15 : .55}"><ellipse cx="200" cy="90" rx="90" ry="22" fill="#fff"/><ellipse cx="260" cy="80" rx="60" ry="20" fill="#fff"/><ellipse cx="640" cy="140" rx="80" ry="18" fill="#fff"/></g>
      ${hills(260, 70, P.far, 0)}${hills(300, 50, P.mid, 300)}${deco}${hills(345, 22, P.near, 900)}
      <path d="M0 340 Q 500 310 1000 340 L1000 600 L0 600 Z" fill="url(#grd${k})"/>
      <ellipse cx="500" cy="470" rx="460" ry="95" fill="#000" opacity=".12"/>
      ${[...Array(18)].map((_, i) => `<path d="M${(i * 61) % 1000} ${560 + (i % 4) * 10} l4 -16 l4 16" fill="${shade(P.ground[1], -.2)}" opacity=".7"/>`).join('')}
    </svg>`;
  }

  window.RovArt = { sprite, scene, sceneSvg, SIZE, shade, art, face, has: k => ART.has(k) };
})();
