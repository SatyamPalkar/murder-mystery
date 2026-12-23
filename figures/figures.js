// Death at Blackmere: human figures.
// BlackmereFigures.svg(id, {view, phase, walk}) returns the inside of an <svg viewBox="-60 -182 120 194">.
// view: 'front' | 'back' | 'left' | 'right'.  phase: radians, one full stride is 2π.  walk: 0 (standing) to 1.
// The feet stand on y = 0, so place the figure by its feet and sort figures in a room by y.
const BlackmereFigures = (() => {
  const cast = {
    ash:   { name: 'Ash', accent: '#e0a54c', skin: ['#e2ab84', '#9a5f46'], hair: '#3a2418', cut: 'short', hat: 'fedora', wear: 'trench', cloth: ['#b08d5c', '#7a5c38', '#3f2d1d'], legs: ['#39343a', '#1f1c22'], shirt: '#ddd3c0', tie: '#8d3b2c', lantern: true },
    reed:  { name: 'Reed', accent: '#5cbcb4', skin: ['#f0c6a6', '#ae7560'], hair: '#8b3f22', cut: 'bob', hat: 'cloche', wear: 'coat', cloth: ['#2f827f', '#1d5559', '#0f2f37'], legs: ['#c39880', '#80584c'], shirt: '#e8dcc8', tie: '#e8dcc8', lantern: true, lips: '#a5383a' },
    third: { name: 'Third detective', accent: '#b98ad6', skin: ['#9a6242', '#583122'], hair: '#16100f', cut: 'short', hat: 'cap', wear: 'tweed', cloth: ['#76598c', '#4d3863', '#291d38'], legs: ['#4c4450', '#29242e'], shirt: '#e4dccd', tie: '#d1a14b', lantern: true, beard: true },
    fourth:{ name: 'Fourth detective', accent: '#e07a5f', skin: ['#d9a077', '#8c573f'], hair: '#1b1414', cut: 'plait', hat: 'beret', wear: 'cape', cloth: ['#b04a3b', '#782c2a', '#40171b'], legs: ['#4a3a3a', '#281e20'], shirt: '#e9dfcd', tie: '#2e2224', lantern: true, lips: '#8e3a35' },
    vera:  { name: 'Vera Vale', accent: '#d9b25f', skin: ['#f1cdb4', '#b17f6c'], hair: '#1c1518', cut: 'updo', wear: 'gown', cloth: ['#524860', '#2f2839', '#15111b'], legs: ['#211c27', '#0f0c13'], trim: '#d9b25f', lips: '#a02c36', pearls: true },
    felix: { name: 'Felix Grey', accent: '#c3ccd6', skin: ['#ecc4a2', '#a16f58'], hair: '#5a3a20', cut: 'slick', wear: 'dinner', cloth: ['#50526a', '#2d2e3d', '#14141c'], legs: ['#383a4a', '#1c1c25'], shirt: '#f2ede2', trim: '#c9d2dc', moustache: true },
    iris:  { name: 'Iris Bell', accent: '#a9b1b8', skin: ['#c98f68', '#7c4c37'], hair: '#2a1a14', cut: 'bun', wear: 'suit', cloth: ['#8b929a', '#5c636c', '#32373f'], legs: ['#a87b62', '#644234'], shirt: '#ece6da', trim: '#dfe5ea', glasses: true, book: true, lips: '#8b4038' }
  };
  const f = n => Math.round(n * 10) / 10;
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const L = (d, stroke, w, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const E = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
  const bodies = {}; // shapes that differ by garment: [front path, side path, hem y]
  bodies.trench = bodies.coat = ['M-8 -130C-15 -128 -18.500 -124 -18.500 -117L-14 -93L-19 -37Q0 -31 19 -37L14 -93L18.500 -117C18.500 -124 15 -128 8 -130Z', 'M-4 -130C-11 -127 -12 -118 -10.500 -106L-9.500 -93L-15 -37Q0 -32 14 -37L10 -93L12 -110C12 -120 9 -128 4 -130Z', -36];
  bodies.cape = ['M-7 -130C-14 -128 -17 -124 -17 -117L-13 -93L-17 -46Q0 -40 17 -46L13 -93L17 -117C17 -124 14 -128 7 -130Z', 'M-4 -130C-11 -127 -12 -118 -10 -106L-9 -93L-13 -46Q0 -41 12 -46L9.500 -93L11 -110C11 -120 9 -128 4 -130Z', -45];
  bodies.tweed = bodies.dinner = ['M-8 -130C-16 -128 -19 -124 -19 -117L-14.500 -95L-16 -73Q0 -69 16 -73L14.500 -95L19 -117C19 -124 16 -128 8 -130Z', 'M-4 -130C-11 -127 -12 -118 -10.500 -106L-10 -93L-12 -73Q0 -70 11 -74L10 -93L12 -110C12 -120 9 -128 4 -130Z', -72];
  bodies.suit = ['M-7 -129C-13 -127 -15.500 -123 -15.500 -117L-10.500 -96L-14.500 -78Q0 -73 14.500 -78L10.500 -96L15.500 -117C15.500 -123 13 -127 7 -129Z', 'M-4 -129C-9 -127 -10 -118 -8.500 -106L-7.500 -95L-12 -78Q0 -74 10 -78L7.500 -95L11.500 -110C11 -120 8 -127 4 -129Z', -77];
  bodies.gown = ['M-11 -126C-14 -122 -13.500 -115 -12 -109L-8.500 -96C-14 -82 -14 -60 -15 -40L-23 -3Q0 4 23 -3L15 -40C14 -60 14 -82 8.500 -96L12 -109C13.500 -115 14 -122 11 -126Q0 -112 -11 -126Z', 'M-5 -127C-9 -122 -9 -112 -7 -104L-6.500 -96C-14 -84 -13 -60 -14 -40L-26 -2Q-4 4 15 -2L11 -40C10 -60 9 -84 7 -96L11.500 -110C11 -118 8 -124 4 -127Z', -3];

  function defs(id) {
    const c = cast[id], g = (n, a, x2 = 1, y2 = 0) => `<linearGradient id="${id}-${n}" x1="1" y1="0" x2="${1 - x2}" y2="${y2}">${a.map((s, i) => `<stop offset="${i / (a.length - 1)}" stop-color="${s}"/>`).join('')}</linearGradient>`;
    return `<defs>${g('cloth', c.cloth, 1, .35)}${g('skin', c.skin, 1, .3)}<radialGradient id="${id}-glow"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".9"/><stop offset=".35" stop-color="#ffc765" stop-opacity=".3"/><stop offset="1" stop-color="#ffb84a" stop-opacity="0"/></radialGradient></defs>`;
  }
  function lantern(id, x, y) {
    return `<g transform="translate(${f(x)} ${f(y)})">${L('M-4 5Q0 -4 4 5', '#8a6a35', 1.3)}<circle cy="12" r="20" fill="url(#${id}-glow)"/>${P('M-5 5H5L4 8H-4Z', '#6d4f26')}${P('M-4.500 8H4.500V18H-4.500Z', '#ffdf8e')}${P('M0 10Q3 14 0 17Q-3 14 0 10Z', '#fffbe6')}${L('M-4.500 8V18M4.500 8V18M0 8V9', '#5c4120', 1.1)}${P('M-5.500 18H5.500V20.500H-5.500Z', '#6d4f26')}</g>`;
  }
  const shoe = (c, x, y, side) => side
    ? P(`M${f(x - 4)} ${f(y - 6)}H${f(x + 3)}Q${f(x + 5)} ${f(y - 4)} ${f(x + 10)} ${f(y - 2.500)}Q${f(x + 12)} ${f(y)} ${f(x + 9)} ${f(y)}H${f(x - 5)}Z`, '#17120f') + L(`M${f(x + 3)} ${f(y - 4.500)}L${f(x + 8)} ${f(y - 2.500)}`, '#6b5644', .8)
    : P(`M${f(x - 4)} ${f(y - 7)}H${f(x + 4)}Q${f(x + 6)} ${f(y)} ${f(x)} ${f(y + 1)}Q${f(x - 6)} ${f(y)} ${f(x - 4)} ${f(y - 7)}Z`, '#17120f') + L(`M${f(x + 1)} ${f(y - 4)}Q${f(x + 4)} ${f(y - 3)} ${f(x + 3.500)} ${f(y - 1)}`, '#6b5644', .8);
  const legW = c => ({ coat: 6.5, suit: 6.5 }[c.wear] || 9.5);

  function head(id, c, view) {
    const skin = `url(#${id}-skin)`, side = view === 'side', back = view === 'back', h = c.hair; let o = '';
    const shine = '#ffe2ae';
    if (side) {
      if (c.cut === 'bob') o += P('M-11 -154C-12 -140 -9 -134 -3 -134L3 -138V-160H-9Z', h);
      if (c.cut === 'bun') o += E(-12, -150, 5.5, 5.5, h);
      if (c.cut === 'updo') o += E(-9, -161, 7, 6, h);
      if (c.cut === 'plait') o += L('M-8 -146Q-13 -134 -10 -119', h, 5);
      o += P('M-4 -140L-5 -130Q1 -126 6 -130L5 -138Z', c.skin[1]);
      o += P('M-7 -161C-3 -166 6 -165 8.500 -159L9 -153.500L12 -148.800Q12 -147.500 9.500 -147.200L9.800 -144.500L9 -143.500L9.500 -141.500C9 -137.500 5 -136.500 1 -138C-5 -140 -8 -146 -7 -161Z', skin);
      o += P('M-9 -158C-10 -168 4 -170 8.500 -161C3 -162 1 -160 .5 -155L-1 -150L-3 -145C-8 -146 -9 -152 -9 -158Z', h);
      o += E(-1, -150, 2, 3, c.skin[1]) + E(6.300, -152.500, 1, 1.200, '#1b1212') + L('M4.500 -155.500L8.300 -155.800', h, 1.100) + L('M6.800 -143.800L9.300 -143.900', c.lips || '#7d4436', 1.300);
      if (c.moustache) o += L('M5.500 -145.500L9.500 -146', h, 1.500);
      if (c.beard) o += P('M-3 -147L0 -144L5 -141.500L9.500 -142C9 -137 5 -135.500 1 -137C-2 -139 -3 -143 -3 -147Z', h);
      if (c.glasses) o += `<circle cx="6.500" cy="-152.500" r="2.900" fill="#fff2" stroke="#d8c48c" stroke-width=".8"/>` + L('M3.500 -152.800L-1 -152', '#d8c48c', .8);
      if (c.lantern) o += L('M9 -157L9.200 -153.500L12 -149', shine, .7, 'opacity=".7"');
    } else {
      if (c.cut === 'bob') o += P('M-12 -154C-13 -142 -11 -136 -7 -135H7C11 -136 13 -142 12 -154Z', h);
      if (c.cut === 'updo') o += E(0, -167, 8, 6, h);
      if (c.cut === 'bun' && !back) o += E(0, -167, 5, 4, h);
      o += P('M-4.800 -142V-131Q0 -126 4.800 -131V-142Z', c.skin[1]);
      if (back) {
        o += E(-10, -150, 2, 3, c.skin[1]) + E(10, -150, 2, 3, c.skin[0]);
        o += P(c.cut === 'bob' ? 'M-12 -154C-12 -168 12 -168 12 -154C13 -143 11 -136 8 -134H-8C-11 -136 -13 -143 -12 -154Z' : 'M-10 -154C-10 -167 10 -167 10 -154C10 -145 7 -138 4 -137H-4C-7 -138 -10 -145 -10 -154Z', h);
        o += L('M3 -163Q8 -160 8 -152', '#fff', 1.500, 'opacity=".13"');
        if (c.cut === 'bun') o += E(0, -151, 6, 5.500, h, 'stroke="#0006" stroke-width=".8"');
        if (c.cut === 'updo') o += L('M-6 -156Q0 -150 6 -156M-5 -150Q0 -145 5 -150', '#fff', .8, 'opacity=".18"');
        if (c.cut === 'plait') o += L('M0 -142Q2 -130 0 -112', h, 5.500) + L('M-2 -136L2 -133M-2 -130L2 -127M-2 -124L2 -121M-2 -118L2 -115', '#fff', .7, 'opacity=".25"');
      } else {
        o += E(-9.800, -150, 1.800, 3, c.skin[1]) + E(9.800, -150, 1.800, 3, c.skin[0]);
        o += P('M-9.500 -157C-9.500 -166 9.500 -166 9.500 -157C10 -148 8 -141.500 4 -138Q0 -135.500 -4 -138C-8 -141.500 -10 -148 -9.500 -157Z', skin);
        const hair = { short: 'M-10 -150C-12 -168 12 -168 10 -150L8.500 -156Q3 -161 -4 -158.500Q-8 -157 -8.500 -154Z', slick: 'M-10 -151C-12 -169 12 -169 10 -151L8.500 -157Q4 -162 -5 -161Q-8 -159 -8.500 -155Z', bob: 'M-12 -142C-14 -170 14 -170 12 -142Q9 -141 8.500 -145L8 -155Q0 -159 -8 -155L-8.500 -145Q-9 -141 -12 -142Z', updo: 'M-10 -149C-13 -170 13 -170 10 -149Q9 -157 3 -160Q-2 -156 -8 -156Q-9 -153 -10 -149Z', bun: 'M-10 -150C-12 -168 12 -168 10 -150Q9 -157 0 -161Q-9 -157 -10 -150Z', plait: 'M-10 -147C-13 -169 13 -169 10 -147Q9 -156 2 -159Q-7 -157 -10 -147Z' }[c.cut];
        o += P(hair, h) + L('M2 -164.500Q7 -163 8.500 -158.500', '#fff', 1.200, 'opacity=".16"');
        for (const x of [-4, 4]) o += E(x, -151.500, 2, 1.300, '#efe4d6') + E(x + .2, -151.500, 1.100, 1.300, '#1b1212') + L(`M${x - 2.300} -152.300Q${x} -153.700 ${x + 2.300} -152.300`, '#1b1212', .8) + L(`M${x - 2.500} -154.800Q${x} -156 ${x + 2.500} -154.900`, h, c.lips ? .9 : 1.400);
        o += L('M.6 -151Q-1.800 -147.500 -.5 -146.800H1', c.skin[1], 1) + L('M-2.700 -142.700Q0 -141.800 2.700 -142.700', c.lips || '#7d4436', c.lips ? 1.700 : 1.200);
        if (c.moustache) o += L('M-3.800 -144.300Q-1.500 -145.600 0 -144.900Q1.500 -145.600 3.800 -144.300', h, 1.300);
        if (c.beard) o += P('M-9.500 -150C-9.500 -142 -7 -138.500 -4 -136.500Q0 -134.500 4 -136.500C7 -138.500 9.500 -142 9.500 -150L6.500 -145.500Q0 -147.500 -6.500 -145.500Z', h) + L('M-2.300 -142.500Q0 -141.900 2.300 -142.500', '#a4604b', 1.200);
        if (c.glasses) o += [-4, 4].map(x => `<circle cx="${x}" cy="-151.500" r="3.200" fill="#fff2" stroke="#d8c48c" stroke-width=".8"/>`).join('') + L('M-.8 -152H.8', '#d8c48c', .8);
      }
    }
    const k = side ? 1.500 : 0, cl = `url(#${id}-cloth)`;
    if (c.hat === 'fedora') o += P(`M${-9 + k} -160C-10 -173 -6 -176 -1 -173.500Q3 -177 7 -174C10 -172 ${9 + k} -165 ${9.500 + k} -160Z`, cl) + P(`M${-9.500 + k} -163Q0 -159 ${9.700 + k} -163V-159Q0 -156 ${-9.500 + k} -159Z`, '#2a1b13') + P(`M${-17 + k} -160Q0 -166 ${17 + k} -160Q${15 + k} -155 0 -155.500Q${-15 + k} -155 ${-17 + k} -160Z`, c.cloth[1]) + L(`M${3 + k} -156Q${14 + k} -156.500 ${16.500 + k} -160`, '#ffe2ae', .8, 'opacity=".6"');
    if (c.hat === 'cloche') o += P(`M-12 -153C-13 -176 13 -176 ${12 + k} -154Q0 -160 -12 -153Z`, cl) + P(`M-12.200 -157Q0 -164 ${12 + k} -158V-154Q0 -160 -12 -153Z`, '#e8dcc8') + E(side ? 2 : -8, -160, 2.800, 2.800, c.accent);
    if (c.hat === 'cap') o += P(`M-12 -158C-14 -169 -4 -172 3 -171C11 -170 14 -164 ${12 + k} -158Q0 -162 -12 -158Z`, cl) + L('M0 -171V-160M-7 -169L-8 -159M7 -169L8 -160', '#0004', .8) + (back ? '' : P(side ? 'M3 -160Q13 -161 17 -155Q10 -157 3 -156.500Z' : 'M-10 -158.500Q0 -164 10 -158.500Q8 -154.500 0 -155Q-8 -154.500 -10 -158.500Z', c.cloth[2]));
    if (c.hat === 'beret') o += P(side ? 'M-14 -161C-15 -172 2 -174 9 -165Q11 -160 8 -158Q-2 -161 -9 -157Q-13 -157 -14 -161Z' : 'M-14 -163C-14 -174 8 -175 12 -164Q13 -160 9 -158Q0 -162 -9 -158Q-14 -159 -14 -163Z', cl) + L('M-1 -171V-172.500', c.cloth[1], 1.800);
    return o;
  }

  function garment(id, c, view, sway) {
    const [front, sideP, hem] = bodies[c.wear], side = view === 'side', back = view === 'back', cl = `url(#${id}-cloth)`, dk = c.cloth[2], lt = c.cloth[0];
    let o = '';
    if (c.wear === 'suit') o += side ? P(`M-8 -80L${f(-9 + sway)} -37Q1 -33 ${f(9 + sway)} -37L8 -80Z`, c.cloth[1]) : P(`M-12.500 -80L${f(-10 + sway)} -37Q0 -33 ${f(10 + sway)} -37L12.500 -80Z`, c.cloth[1]) + L(`M4 -76L${f(3 + sway)} -37`, dk, 1);
    o += `<g transform="translate(0 -96) skewX(${f(-sway * .7)}) translate(0 96)">` + P(side ? sideP : front, cl) + `</g>`;
    if (side) {
      if (c.wear === 'gown') o += L('M4 -127L-4 -127M-6.500 -96Q0 -93 7 -96', c.trim, 1.500) + L(`M${f(-26 + sway)} -3Q-4 3 ${f(15 + sway)} -3`, c.trim, 1.600) + L('M0 -90Q-6 -50 -9 -8', '#fff', .8, 'opacity=".12"');
      else {
        o += P('M4 -130L8.500 -126L10.500 -112L6 -118Z', c.shirt);
        if (/trench|coat/.test(c.wear)) o += P('M-10 -97H10.500V-92H-10Z', dk) + L('M9 -92L12 -39', dk, .9);
        if (c.wear === 'suit') o += L('M8.500 -106V-106M8 -99V-99', c.trim, 2);
      }
      return o;
    }
    if (back) {
      if (c.wear === 'gown') o += P('M-9 -126Q0 -98 9 -126L6 -128H-6Z', `url(#${id}-skin)`) + L('M-10 -126Q0 -98 10 -126', c.trim, 1.400) + L('M-22 -4Q0 3 22 -4', c.trim, 1.600);
      else {
        o += L(`M0 -127V${hem - 1}`, dk, .9) + P('M-8 -131Q0 -126 8 -131L9 -126Q0 -121 -9 -126Z', c.cloth[1]);
        if (/trench|coat/.test(c.wear)) o += P('M-14.300 -97Q0 -94 14.300 -97V-92Q0 -89 -14.300 -92Z', dk) + (c.wear === 'trench' ? P('M-17 -124Q0 -118 17 -124L15 -112Q0 -106 -15 -112Z', c.cloth[1], 'opacity=".8"') : '');
      }
    } else if (c.wear === 'gown') {
      o += L('M-11 -126Q0 -112 11 -126M-8.500 -96Q0 -92 8.500 -96', c.trim, 1.500) + L('M-22 -4Q0 3 22 -4', c.trim, 1.600) + L('M4 -92Q9 -50 12 -8M-4 -92Q-7 -50 -9 -6', '#fff', .9, 'opacity=".13"') + L('M8.500 -96Q13 -80 14 -58', '#fff', .8, 'opacity=".25"');
    } else {
      const v = c.wear === 'suit' ? -106 : c.wear === 'dinner' ? -92 : -108;
      o += P(`M-6 -130L0 ${v}L6 -130Q0 -124 -6 -130Z`, c.shirt);
      if (c.wear === 'dinner') o += P('M-5 -127L0 -124.500L5 -127V-121.500L0 -124L-5 -121.500Z', '#0c0b10') + E(0, -114, .8, .8, '#222') + E(0, -106, .8, .8, '#222');
      else if (c.wear === 'coat') o += P('M-7 -130Q0 -120 8 -130L9 -124Q1 -115 -8 -124Z', '#d8c39a') + P('M2 -120L7 -121L8 -104L3 -105Z', '#d8c39a');
      else if (c.wear !== 'suit') o += P(`M-1.800 -126H1.800L2.200 ${v + 5}L0 ${v}L-2.200 ${v + 5}Z`, c.tie);
      const lap = c.wear === 'dinner' ? '#08080c' : c.cloth[1];
      o += P(`M-7 -131L-13 -121L-9 -118L0 ${v}L-4 -118Z`, lap) + P(`M7 -131L13 -121L9 -118L0 ${v}L4 -118Z`, c.wear === 'dinner' ? '#17171f' : lt);
      o += L(`M0 ${v}V${hem - 1}`, dk, 1);
      if (c.wear === 'trench') o += [-104, -86, -74].map(y => E(-5, y, 1.100, 1.100, '#2c1d12') + E(5, y, 1.100, 1.100, '#2c1d12')).join('');
      if (/trench|coat/.test(c.wear)) o += P('M-14.300 -98Q0 -94 14.300 -98V-92.500Q0 -88.500 -14.300 -92.500Z', dk) + P('M-3 -96.500H3V-90H-3Z', 'none', 'stroke="#d3ac5c" stroke-width="1.300"') + L('M-12 -80L-7 -78M12 -80L7 -78', dk, 1.400);
      if (c.wear === 'tweed') o += L('M-16 -88H-8M16 -88H8', dk, 1.400) + L('M-12 -118L-12 -76M12 -112V-76M7 -100V-74M-7 -100V-74', '#fff', .5, 'opacity=".16"') + L('M-4 -96Q2 -90 9 -96', '#e3bd66', .9);
      if (c.wear === 'suit') o += [-101, -94, -87].map(y => E(0, y, 1.400, 1.400, c.trim)).join('') + L('M-12 -84L-6 -83M12 -84L6 -83', dk, 1.200);
      if (c.wear === 'dinner') o += P('M-13 -114L-8 -115L-9 -111L-12 -110Z', '#f2ede2') + E(0, -88, 1.100, 1.100, '#777');
    }
    return o;
  }

  function cape(id, c, view) {
    if (c.wear !== 'cape') return '';
    const cl = `url(#${id}-cloth)`;
    if (view === 'side') return P('M-3 -131C-13 -126 -16 -108 -16 -88Q-2 -82 11 -88C13 -106 12 -124 5 -130Z', cl) + L('M-15 -90Q-2 -84 10.500 -90', c.accent, 1.200);
    return P('M-7 -131C-20 -126 -24 -108 -25 -88Q0 -78 25 -88C24 -108 20 -126 7 -131Q0 -126 -7 -131Z', cl) + L('M-24 -90Q0 -80 24 -90', c.accent, 1.300) + (view === 'back' ? L('M0 -127V-85', c.cloth[2], .9) : L('M0 -126L-2 -84', c.cloth[2], 1.200) + E(0, -125, 2.200, 2.200, '#d9b25f') + P('M-7 -131L-11 -122L0 -125L11 -122L7 -131L0 -126Z', c.cloth[1]));
  }

  function arm(id, c, sx, sy, a1, a2, near) {
    const r = Math.PI / 180, ex = sx + Math.sin(a1 * r) * 23, ey = sy + Math.cos(a1 * r) * 23, hx = ex + Math.sin(a2 * r) * 21, hy = ey + Math.cos(a2 * r) * 21;
    const slim = /gown|suit|coat/.test(c.wear), col = near ? c.cloth[1] : c.cloth[2], w = slim ? 6.500 : 8;
    let o = E(hx + Math.sin(a2 * r) * 3, hy + Math.cos(a2 * r) * 3, 3, 3.500, near ? c.skin[0] : c.skin[1]);
    if (c.wear === 'gown') { // bare shoulder, long glove-like sleeve
      o += L(`M${f(sx)} ${f(sy)}L${f(ex)} ${f(ey)}`, near ? c.skin[0] : c.skin[1], 5.500) + L(`M${f(ex)} ${f(ey)}L${f(hx)} ${f(hy)}`, col, 5.800);
    } else o += L(`M${f(sx)} ${f(sy)}L${f(ex)} ${f(ey)}L${f(hx)} ${f(hy)}`, col, w) + (near ? L(`M${f(sx + 1.800)} ${f(sy + 2)}L${f(ex + 1.800)} ${f(ey)}L${f(hx + 1.300)} ${f(hy - 1)}`, c.cloth[0], 2, 'opacity=".75"') : '');
    if (c.trim && c.wear !== 'suit') { // cuff trim: gold piping for Vera, silver chevrons for Felix
      const ux = Math.sin(a2 * r), uy = Math.cos(a2 * r), p = (t, n) => `${f(hx - ux * t + uy * n)} ${f(hy - uy * t - ux * n)}`;
      o += c.wear === 'dinner' ? [0, 3].map(t => L(`M${p(t, -3.500)}L${p(t + 2.500, 0)}L${p(t, 3.500)}`, c.trim, 1.100)).join('') : L(`M${p(0, -2.800)}L${p(0, 2.800)}`, c.trim, 1.400);
    }
    return [o, hx, hy];
  }

  function svg(id, opt = {}) {
    const c = cast[id], v0 = opt.view || 'front', walk = opt.walk || 0, ph = opt.phase || 0;
    const side = v0 === 'left' || v0 === 'right', view = side ? 'side' : v0, back = view === 'back';
    const s = Math.sin(ph) * walk, bob = -Math.abs(Math.cos(ph)) * 1.800 * walk, gown = c.wear === 'gown';
    const shY = -121, wide = { suit: 13.500, gown: 12.500 }[c.wear] || 16;
    let legs = '', under = '', over = '';
    if (side) {
      const leg = (k, near) => {
        const r = Math.PI / 180, q = ph + (k > 0 ? 0 : Math.PI), stride = walk * ({ gown: .35, suit: .6 }[c.wear] || 1), th = Math.sin(q) * 25 * stride, kn = th - (6 + Math.max(0, Math.cos(q)) * 42) * stride;
        const kx = Math.sin(th * r) * 39, ky = -82 + Math.cos(th * r) * 39, ax = kx + Math.sin(kn * r) * 37, ay = Math.min(-4, ky + Math.cos(kn * r) * 38);
        const w = legW(c), col = c.legs[near ? 0 : 1];
        return (gown ? '' : L(`M0 -82L${f(kx)} ${f(ky)}L${f(ax)} ${f(ay - 2)}`, col, w)) + shoe(c, ax, Math.min(0, ay + 4), true);
      };
      legs = leg(-1, false) + leg(1, true);
      const far = c.lantern ? arm(id, c, 1, shY, 22 + s * 5, 72 + s * 4, false) : arm(id, c, 0, shY, s * 26 + 3, s * 30 + 10, false);
      under = far[0] + (c.lantern ? lantern(id, far[1] + 3, far[2] + 1) : '');
      const near = c.book ? arm(id, c, -1, shY, 6 + s * 4, 88, true) : arm(id, c, -1, shY, -s * 26 - 2, -s * 24 + 8, true);
      over = (c.book ? P(`M${f(near[1] - 7)} ${f(near[2] - 13)}l13 -2l2 17l-13 2Z`, '#6e2f2b') + L(`M${f(near[1] - 5)} ${f(near[2] - 10)}l9 -1.400`, '#d9b25f', 1) : '') + near[0];
    } else {
      for (const k of [-1, 1]) {
        const lift = Math.max(0, k * s) * 7, x = k * (gown ? 5 : 6.200);
        if (!gown) legs += L(`M${f(x)} -80L${f(x * .95)} ${f(-6 - lift)}`, c.legs[k > 0 ? 0 : 1], legW(c));
        legs += back ? P(`M${f(x - 4)} ${f(-7 - lift)}H${f(x + 4)}L${f(x + 4.300)} ${f(-lift)}H${f(x - 4.300)}Z`, '#17120f') : shoe(c, x, -lift, false);
      }
      const m = back ? -1 : 1; // the lantern stays in the same hand when the figure turns round
      const A = arm(id, c, -m * wide, shY, -m * (9 - s * 3), -m * (2 - s * 10), m < 0), B = c.lantern ? arm(id, c, m * wide, shY, m * 16, m * (48 + s * 4), m > 0) : arm(id, c, m * wide, shY, m * (9 + s * 3), m * (2 + s * 10), m > 0);
      over = A[0] + (c.lantern ? lantern(id, B[1] + m * 2, B[2] + 1) : '') + B[0];
      if (c.book && !back) {
        const K = arm(id, c, -wide, shY, -14, 62, false);
        over = P('M-9 -115L8 -117L10 -95L-7 -93Z', '#6e2f2b') + L('M-5 -110L5 -111', '#d9b25f', 1.200) + P('M8 -117L10 -95L11.500 -96L9.500 -118Z', '#e9dfc9') + K[0] + B[0];
      }
      if (back) { under = over; over = ''; }
    }
    const pearls = c.pearls && !back ? (side ? E(3, -125.500, 1.300, 1.300, '#f7eee0') + E(6, -124, 1.300, 1.300, '#f7eee0') : [-6, -3.700, -1.300, 1.300, 3.700, 6].map(x => E(x, -122 - x * x * .1, 1.350, 1.350, '#f7eee0')).join('')) : '';
    const inner = legs + `<g transform="translate(0 ${f(bob)})">${under}${garment(id, c, view, s * (side ? 2 : 1.500))}${over}${cape(id, c, view)}${pearls}<g transform="translate(0 5)">${head(id, c, view)}</g></g>`;
    return `${defs(id)}<ellipse cx="2" cy="0" rx="21" ry="6" fill="#000" opacity=".45"/><g${v0 === 'left' ? ' transform="scale(-1 1)"' : ''}>${inner}</g>`;
  }
  return { cast, svg, viewBox: '-60 -182 120 194' };
})();
