
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  /* ---- ribbon helper: four strokes of one path = soft 3D tube ---- */
  function ribbon(svg, d, w, opts = {}) {
    const g = document.createElementNS(NS, 'g');
    const layers = [['sh', w * 1.05, 0, w * .22], ['base', w, 0, 0], ['body', w * .8, -w * .05, -w * .07], ['hi', w * .2, -w * .08, -w * .26]];
    const paths = layers.map(([c, sw, dx, dy]) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('class', c); p.setAttribute('d', d); p.setAttribute('stroke-width', sw);
      p.setAttribute('transform', `translate(${dx} ${dy})`);
      if (opts.clip) p.setAttribute('clip-path', `url(#${opts.clip})`);
      g.appendChild(p); return p;
    });
    svg.appendChild(g);
    const len = paths[1].getTotalLength();
    const draw = t => paths.forEach(p => { p.style.strokeDasharray = len; p.style.strokeDashoffset = len * (1 - t); });
    return { g, paths, len, draw };
  }

  /* ---- the main path: one flat blue band, the same width all the way down ---- */
  function band(svg, d, w) {
    const g = document.createElementNS(NS, 'g');
    g.innerHTML = `<path class="base" d="${d}" style="fill:none;stroke:var(--sun);stroke-width:${w}px;stroke-linecap:round;stroke-linejoin:round"></path>`;
    svg.appendChild(g);
    const pth = g.querySelector('path'), len = pth.getTotalLength();
    pth.style.strokeDasharray = len + w;
    const draw = t => { pth.style.strokeDashoffset = ((len + w) * (1 - t)).toFixed(2); };
    return { g, paths: [null, pth], len, draw };
  }

  /* ---- 0 · intro ---- */
  const intro = document.getElementById('intro');
  let introDone = reduce, heroAnimDone = reduce, heroProgress = 0, lastSizeSig = '';
  const startPuppets = () => { if (typeof window.__startPuppets === 'function') window.__startPuppets(); };
  if (!reduce) {
    const heroImg = document.querySelector('.hero-pic img');
    const waitHero = heroImg
      ? (heroImg.complete && heroImg.naturalWidth ? (heroImg.decode ? heroImg.decode().catch(() => {}) : Promise.resolve()) : new Promise(res => { heroImg.addEventListener('load', () => (heroImg.decode ? heroImg.decode().catch(() => {}).finally(res) : res()), { once: true }); heroImg.addEventListener('error', res, { once: true }); }))
      : Promise.resolve();
    const waitFonts = document.fonts?.ready || Promise.resolve();
    const minHold = new Promise(res => setTimeout(res, 800));
    const maxHold = new Promise(res => setTimeout(res, 1500));
    Promise.race([Promise.all([minHold, waitHero, waitFonts]), maxHold]).then(() => {
      sizeFoot();
      const sig = `${innerWidth}x${innerHeight}|${hero.offsetHeight}|${story.offsetHeight}`;
      if (sig !== lastSizeSig) buildRibbon();
      requestAnimationFrame(() => {
        intro.classList.add('done');
        introDone = true;
        heroProgress = 0;
        floatsReady = true;
        floatCheck();
        setTimeout(() => intro.remove(), 550);
      });
    });
  } else {
    intro.remove();
  }

  /* ---- 1+2 · one ribbon: starts behind me in the hero, then winds under each pose's feet ---- */
  const story = document.getElementById('story'), storySvg = document.getElementById('storyRibbon');
  const hero = document.getElementById('hero'), pathSec = document.getElementById('path');
  let rib = null, samples = [], milestones = [[0, 0]], heroEnd = 0, cur = 0, winds = [], isSnapping = false;
  /* proportional smooth Bézier spline → round, organic loops without stiff flat spots */
  function catmullRom(pts, tension = 0.85) {
    if (!pts || pts.length < 2) return '';
    const n = pts.length;
    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const p0 = i > 0 ? pts[i - 1] : [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = i < n - 2 ? pts[i + 2] : [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]];

      const d1 = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]) || 1;
      const d2 = Math.hypot(p3[0] - p1[0], p3[1] - p1[1]) || 1;
      const seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);

      const cp1x = p1[0] + (p2[0] - p0[0]) * (seg / d1) * tension * 0.5;
      const cp1y = p1[1] + (p2[1] - p0[1]) * (seg / d1) * tension * 0.5;
      const cp2x = p2[0] - (p3[0] - p1[0]) * (seg / d2) * tension * 0.5;
      const cp2y = p2[1] - (p3[1] - p1[1]) * (seg / d2) * tension * 0.5;

      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)} ${cp2x.toFixed(1)} ${cp2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d;
  }
  /* one size factor for the chrome: 1 at every canvas board's size, smaller when the window is narrower or shorter than
     the boards were designed for (tablet/laptop/desktop: 834 wide, 768 tall; phone: 390 wide, 664 tall) */
  const FLOK = { "dk": ["brown wave|pen nib"], "lap": ["brown wave|pen nib"], "sl": ["brown wave|pen nib", "monstera leaf|pose2"], "tab": ["brown wave|pen nib", "monstera leaf|pose2"], "ph": ["brown wave|pen nib", "film reel|pose0"] };   // overlaps on each canvas board that are there on purpose
  function uiScale() {
    const W = innerWidth, H = innerHeight, phone = W < 761 && W / H <= 1.1;
    return Math.max(.6, Math.min(1, phone ? Math.min(W / 390, H / 664) : Math.min(W / 834, H / 768)));
  }
  // the page's working width: the window's, except when the window is short for its width — then the width the boards'
  // shape would give at this height (desktop/laptop 16:10, small laptop/tablet 4:3), centred, so everything scales together
  function frameW() {
    const W = innerWidth, H = innerHeight;
    if (W < 761 && W / H <= 1.1) return W;
    return Math.min(W, H * (W >= 1100 ? 1.6 : 4 / 3));
  }
  function setUI() {
    const r = document.documentElement.style, fw = frameW();
    r.setProperty('--ui', uiScale().toFixed(3)); r.setProperty('--fw', fw.toFixed(1) + 'px');
    r.setProperty('--u', (Math.min(fw, innerWidth) / 100).toFixed(3) + 'px'); r.setProperty('--fk', (fw / innerWidth).toFixed(4));
    document.documentElement.classList.toggle('short', fw < innerWidth - .5);
  }
  function buildRibbon() {
    storySvg.innerHTML = '';
    story.classList.add('measuring');   // measure characters and cards at full size, even before they've popped in
    const sb = story.getBoundingClientRect(), W = sb.width, H = story.offsetHeight;
    storySvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const rel = el => { const r = el.getBoundingClientRect(); return { x: r.left - sb.left, y: r.top - sb.top, w: r.width, h: r.height }; };
    const narrow = W < 761 && W / innerHeight <= 1.1;   // phone layout: narrow AND portrait-shaped
    const img = rel(hero.querySelector('.hero-pic img')), hb = rel(hero);
    story.style.setProperty('--sheet-top', (hb.y + hb.h) + 'px');
    const words = rel(hero.querySelector('.words'));
    const poses = [...pathSec.querySelectorAll('.pose .fig > img:first-child')].map(el => ({ ...rel(el), left: el.closest('.beat').classList.contains('l') }));
    const f = n => n.toFixed(1);
    const RW = narrow ? 80 : 150;                                  // ribbon thickness
    const m = narrow ? 18 + RW * .35 : 40 + RW * .45;                  // how close the turns come to the page edge
    const iw = img.w, ih = img.h;
    const cards = [...pathSec.querySelectorAll('.card')].map(rel);
    // The line's route for each screen size, as drawn on the canvas: a chain of crests, each a fraction of the width
    // across and hung off something on the page (the hero photo, a character, a card) so it follows the layout down.
    const bp = W >= 1100 ? 'desktop' : narrow ? 'phone' : 'tablet';
    const desktopRoute = [
      /* # 1 */[.81, 'top'],
      /* # 2 */[.86, 'words', .36],
      /* # 3 */[.66, 'img', .60],
      /* # 4 */[.32, 'img', .12],
      /* # 5 */[.10, 'img', .46],
      /* # 6 */[.35, 'img', .91],
      /* # 7 */[.76, 'img', 1.15],
      /* # 8 */[.85, 'pose0', .40],
      /* # 9 */[.50, 'pose0', .88],
      /* #10 */[.11, 'pose0', .54],
      /* #11 */[.28, 'pose0', -.06],
      /* #12 */[.48, 'pose0', .54],
      /* #13 */[.52, 'pose0', 1.18],
      /* #14 */[.64, 'pose1', .58],
      /* #15 */[.85, 'pose1', .87],
      /* #16 */[1.01, 'pose1', .73],
      /* #17 */[1.00, 'pose1', .35],
      /* #18 */[.82, 'pose1', .20],
      /* #19 */[.65, 'pose1', .40],
      /* #20 */[.55, 'pose1', .76],
      /* #21 */[.39, 'pose1', .94],
      /* #22 */[.21, 'pose1', 1.00],
      /* #23 */[.06, 'pose1', 1.16],
      /* #24 */[.02, 'pose1', 1.48],
      /* #25 */[.07, 'pose2', .62],
      /* #26 */[.25, 'pose2', .78],
      /* #27 */[.45, 'pose2', .70],
      /* #28 */[.61, 'pose2', .32],
      /* #29 */[.78, 'pose2', .12],
      /* #30 */[.94, 'pose2', .29],
      /* #31 */[.96, 'pose2', .64],
      /* #32 */[.85, 'pose2', 1.02],
    ];
    const ROUTES = {
      desktop: desktopRoute,
      tablet: desktopRoute,
      phone: [
        [.759, 'top'],
        [.141, 'img', -.173],
        [.831, 'img', .79],
        [.179, 'pose0', .169],
        [.792, 'card0', .35],
        [.21, 'pose1', .579],
        [.764, 'pose2', .007],
        [.326, 'pose2', .621],
        [.405, 'pose2', 1.012]
      ]
    };
    const R = { img, words: rel(hero.querySelector('h1')) }; poses.forEach((p, i) => R['pose' + i] = p); cards.forEach((c, i) => R['card' + i] = c);
    const BW = (narrow ? 100 : 175) * uiScale();   // thickness shrinks with a small window, like the top bar
    const stage = Math.min(W, 1440, frameW()), off = (W - stage) / 2;   // past 1440 the content stays centred, so the route does too
    const pts = ROUTES[bp].map(([fx, an, fy]) => [off + stage * fx, an === 'top' ? -BW * 0.6 : R[an].y + R[an].h * fy]);
    // the line ends at its last bend, behind the third character; the old tail's depth still sets where
    // "and that builds a..." sits, so everything below keeps its place
    const tailY = pts.at(-1)[1];
    const d = catmullRom(pts);
    rib = band(storySvg, d, BW);

    // =========================================================================
    // ROUTE NUMBER BADGES & DRAGGING LOGIC (COMMENTED OUT FOR PRODUCTION)
    // In the future, if you want to edit points live on screen again,
    // just uncomment the block below:
    // =========================================================================
    // const badgesSvg = document.getElementById('routeBadgesOverlay');
    // if (badgesSvg) {
    //   badgesSvg.innerHTML = '';
    //   badgesSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    // }
    // const dbgG = document.createElementNS(NS, 'g');
    // dbgG.setAttribute('id', 'routePointBadges');
    // dbgG.setAttribute('class', 'route-point-badges');
    // const inspector = document.getElementById('routeInspector');
    // const inspectorTitle = document.getElementById('inspectorTitle');
    // const inspectorCode = document.getElementById('inspectorCode');
    // const copyBtn = document.getElementById('inspectorCopyBtn');
    // const copyAllBtn = document.getElementById('inspectorCopyAllBtn');
    // let currentLineText = '';
    // const formatCodeLine = (n, fx, an, fy) => {
    //   const pNum = n < 10 ? ' ' + n : n;
    //   const fxs = (+fx).toFixed(2).replace(/^0\./, '.');
    //   const fys = an === 'top' ? '' : ', ' + (+fy).toFixed(2).replace(/^0\./, '.');
    //   return `/* #${pNum} */[${fxs}, '${an}'${fys}],`;
    // };
    // const showPointInfo = (n, fx, an, fy) => {
    //   if (!inspector) return;
    //   inspector.style.display = 'block';
    //   inspectorTitle.textContent = `📍 Point #${n} Selected`;
    //   currentLineText = `/* #${n} */[${(+fx).toFixed(2).replace(/^0\./, '.')}, '${an}'${an === 'top' ? '' : ', ' + (+fy).toFixed(2).replace(/^0\./, '.')}],`;
    //   inspectorCode.textContent = formatCodeLine(n, fx, an, fy);
    // };
    // if (copyBtn) {
    //   copyBtn.onclick = () => {
    //     if (!currentLineText) return;
    //     navigator.clipboard.writeText(currentLineText);
    //     copyBtn.textContent = '✅ Copied!';
    //     setTimeout(() => { copyBtn.textContent = '📋 Copy Line'; }, 1500);
    //   };
    // }
    // if (copyAllBtn) {
    //   copyAllBtn.onclick = () => {
    //     const lines = ROUTES.desktop.map((pt, i) => {
    //       return '      ' + formatCodeLine(i + 1, pt[0], pt[1], pt[2] || 0);
    //     }).join('\n');
    //     navigator.clipboard.writeText(`    desktop: [\n${lines}\n    ]`);
    //     copyAllBtn.textContent = '✅ All Copied!';
    //     setTimeout(() => { copyAllBtn.textContent = '📑 Copy All'; }, 1500);
    //   };
    // }
    // pts.forEach(([x, y], idx) => {
    //   const num = idx + 1;
    //   const gP = document.createElementNS(NS, 'g');
    //   gP.setAttribute('transform', `translate(${f(x)}, ${f(y)})`);
    //   gP.style.cursor = 'grab';
    //   gP.style.pointerEvents = 'auto';
    //   gP.innerHTML = `<circle r="15" fill="#1D4ED8" stroke="#FFFFFF" stroke-width="2.5" filter="drop-shadow(0 2px 6px rgba(0,0,0,0.35))"/>` +
    //     `<text text-anchor="middle" dominant-baseline="central" fill="#FFFFFF" font-size="12" font-weight="bold" font-family="sans-serif">${num}</text>` +
    //     `<title>Point #${num}: [${ROUTES[bp][idx][0]}, '${ROUTES[bp][idx][1]}', ${ROUTES[bp][idx][2] || 0}]</title>`;
    //   let isDragging = false;
    //   gP.addEventListener('pointerdown', e => {
    //     e.preventDefault();
    //     e.stopPropagation();
    //     isDragging = true;
    //     try { gP.setPointerCapture(e.pointerId); } catch (_) {}
    //     gP.style.cursor = 'grabbing';
    //     gP.querySelector('circle').setAttribute('fill', '#EF4444');
    //     gP.querySelector('circle').setAttribute('r', '18');
    //     const curPt = ROUTES[bp][idx];
    //     showPointInfo(num, curPt[0], curPt[1], curPt[2] || 0);
    //   });
    //   gP.addEventListener('pointermove', e => {
    //     if (!isDragging) return;
    //     e.preventDefault();
    //     e.stopPropagation();
    //     const rootSvg = badgesSvg || storySvg;
    //     const pt = rootSvg.createSVGPoint();
    //     pt.x = e.clientX;
    //     pt.y = e.clientY;
    //     const svgP = pt.matrixTransform(rootSvg.getScreenCTM().inverse());
    //     pts[idx] = [svgP.x, svgP.y];
    //     gP.setAttribute('transform', `translate(${svgP.x.toFixed(1)}, ${svgP.y.toFixed(1)})`);
    //     const newD = catmullRom(pts);
    //     rib.paths[1].setAttribute('d', newD);
    //     rib.len = rib.paths[1].getTotalLength();
    //     const fx = +((svgP.x - off) / stage).toFixed(2);
    //     const an = ROUTES[bp][idx][1];
    //     let fy = 0;
    //     if (an !== 'top') {
    //       fy = +((svgP.y - R[an].y) / R[an].h).toFixed(2);
    //     }
    //     ROUTES[bp][idx][0] = fx;
    //     if (an !== 'top') ROUTES[bp][idx][2] = fy;
    //     showPointInfo(num, fx, an, fy);
    //   });
    //   const onEndDrag = e => {
    //     if (!isDragging) return;
    //     isDragging = false;
    //     try { gP.releasePointerCapture(e.pointerId); } catch (_) {}
    //     gP.style.cursor = 'grab';
    //     gP.querySelector('circle').setAttribute('fill', '#1D4ED8');
    //     gP.querySelector('circle').setAttribute('r', '15');
    //   };
    //   gP.addEventListener('pointerup', onEndDrag);
    //   gP.addEventListener('pointercancel', onEndDrag);
    //   gP.addEventListener('click', e => {
    //     e.stopPropagation();
    //     const curPt = ROUTES[bp][idx];
    //     showPointInfo(num, curPt[0], curPt[1], curPt[2] || 0);
    //   });
    //   dbgG.appendChild(gP);
    // });
    // if (badgesSvg) {
    //   badgesSvg.appendChild(dbgG);
    // } else {
    //   storySvg.appendChild(dbgG);
    // }
    // =========================================================================
    // wind strands: thin swooshes that trace just outside the yellow (alternating sides) and curl off at the end
    winds = [];
    const g = rib.paths[1], RL = rib.len, sc0 = Math.min(1, Math.pow(W / 1440, .7)), gap = 380 * Math.max(.7, sc0);
    const pt = l => g.getPointAtLength(Math.max(0, Math.min(RL, l)));
    const along = (l, off) => {
      const a = pt(l - 2), b = pt(l + 2), c = pt(l), tl = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / tl, uy = (b.y - a.y) / tl;
      return { x: c.x - uy * off, y: c.y + ux * off, ux, uy };
    };
    const loopAt = (P, q, side, r, turns) => {
      const nx = -q.uy * side, ny = q.ux * side, cx = q.x + nx * r, cy = q.y + ny * r, a0 = Math.atan2(q.y - cy, q.x - cx);
      const dir = (q.ux * ny - q.uy * nx) > 0 ? 1 : -1, n = Math.round(16 * turns);   // curls outward, away from the line
      for (let m = 1; m <= n; m++) { const a = a0 + dir * m / 16 * Math.PI * 2; P.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    };
    const sz = BW / (narrow ? 112 : 250);
    // a traced edge is only drawn where it flows: no segment turns more than ~40° from the last, and none doubles back
    const smooth = P => {
      for (let m = 2; m < P.length; m++) {
        const ax = P[m - 1][0] - P[m - 2][0], ay = P[m - 1][1] - P[m - 2][1], bx = P[m][0] - P[m - 1][0], by = P[m][1] - P[m - 1][1];
        const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); if (la < .5 || lb < .5) return false;
        if ((ax * bx + ay * by) / (la * lb) < .76) return false;
      }
      return true;
    };
    const strand = (kind, l0, i, side) => {
      // sizes follow the window like the yellow does: width (sc0) and the same width-and-height factor as its thickness (sz)
      const P = [], k0 = Math.max(.45, Math.min(sc0, sz)), k1 = Math.max(.55, Math.min(sc0, sz));
      if (kind === 'edge') {
        // a strand never runs past the end of the yellow: past it there's no edge to follow, and the strand used to
        // snap sideways into the line's tip (the little L-shaped hook at the bottom)
        const len = Math.min((150 + 110 * ((i * 53) % 10) / 10) * k0, RL - 8 - l0);
        if (len < 70) return null;
        const off = (BW / 2 + (14 + 16 * ((i * 29) % 10) / 10) * k1) * side;
        let q; for (let k = 0; k <= 18; k++) { q = along(l0 + len * k / 18, off); P.push([q.x, q.y]); }
        if (!smooth(P)) return null;   // on the inside of a tight bend the traced edge folds back on itself — skip that spot
        if (i % 2 === 0) loopAt(P, q, side, 9 * k1, .75);   // every other one ends in a curl turning away from the line; the rest are plain lines
      } else {                                             // same swoosh and curl, riding on the yellow itself
        const len = (150 + 100 * ((i * 41) % 10) / 10) * k0, off = BW * (.1 + .14 * ((i * 17) % 10) / 10) * side;
        let q; for (let k = 0; k <= 18; k++) { q = along(l0 + len * k / 18, off); P.push([q.x, q.y]); }
        loopAt(P, q, side, 9 * k1, .75);
      }
      return P;
    };
    const plan = [];
    {
      let side = 1, i = 0;
      for (let l0 = BW * 1.5 + 120; l0 < RL - 160; l0 += gap * (.85 + .3 * ((i * 37) % 10) / 10), side = -side, i++) plan.push(['edge', l0, i, side]);
    }
    // "and that builds a…" sits exactly halfway between the end of the line and the top of the photo
    const lead = document.getElementById('leadLine'); lead.style.translate = '';
    const lineEnd = tailY + BW / 2, photoTop = rel(document.getElementById('photoBox')).y, lr = rel(lead);
    lead.style.translate = `0 ${f((lineEnd + photoTop) / 2 - (lr.y + lr.h / 2))}px`;
    // floating bits: each keeps the spot it has on the desktop canvas — same share of the width across, same distance
    // from the thing it sits beside (scaled to that thing's size here), and shrinks with it on smaller screens
    const brandsH = document.querySelector('.brands h2');
    const projH = document.querySelector('.projects h2');
    Object.assign(R, {
      lead: rel(lead), photo: rel(document.getElementById('photoBox')), ...(brandsH ? { brandsH: rel(brandsH) } : {}),
      ...(projH ? { projH: rel(projH) } : {}),
      svcH: rel(document.querySelector('.services h2'))
    });
    {
      const sv = [...document.querySelectorAll('.svc')], rs = rel(document.getElementById('services')), a = sv[0], z = sv.at(-1);   // the fanned hand, ignoring each card's tilt
      if (a) R.hand = { x: rs.x + a.offsetLeft, y: rs.y + a.offsetTop, w: z.offsetLeft + z.offsetWidth - a.offsetLeft, h: a.offsetHeight };
    }
    // 1 · each bit goes where the desktop canvas puts it (scaled to this screen)
    const sc = Math.min(1, Math.pow(W / 1440, .7));   // shrink with the screen: 1440 wide = full size, 834 ≈ 68%, 390 ≈ 40%
    const fbp = W >= 1360 ? 'dk' : W >= 1100 ? 'lap' : W >= 920 ? 'sl' : !narrow ? 'tab' : 'ph';
    // a window shorter than its board shrinks the characters, so the bits shrink with them (phones only once below ~585 tall)
    const hs = Math.max(.55, Math.min(1, innerHeight / { dk: 900, lap: 800, sl: 768, tab: 900, ph: 585 }[fbp]));
    const bits = [...document.querySelectorAll('.fl')].map(el => {
      // five canvas boards — desktop 1440, laptop 1280, small laptop 1024, tablet 834, phone 390 — each covers a range of widths
      const own = el.dataset[fbp];
      el.style.display = own === 'hide' ? 'none' : '';
      if (own === 'hide') return null;
      if (own) {
        const [an, dx, dy, aw, ah, w0, h0, r, fy, cn, bw] = own.split(','), A = R[an]; if (!A) return null;
        // size follows the screen width, and shrinks further when its anchor (photo, character) was shrunk to fit a short window
        const q = Math.min(1, Math.max(.5, A.w / (+aw * stage / +bw)));
        const k = Math.min(1.2, Math.max(.75, Math.pow(stage / +bw, .7))) * Math.min(q, hs), w = +w0 * k, h = +h0 * k;
        el.style.setProperty('--r', r + 'deg'); el.style.setProperty('--fy', fy);
        if (cn) return { el, w, h, x: (cn[1] === 'l' ? A.x : A.x + A.w) + +dx * k, y: (cn[0] === 't' ? A.y : A.y + A.h) + +dy * k, pinned: true };
        return { el, w, h, x: A.x + A.w / 2 + +dx * (A.w / +aw), y: A.y + A.h / 2 + +dy * (A.h / +ah), pinned: true };
      }
      const A = R[el.dataset.a]; if (!A) return null;
      el.style.setProperty('--r', el.dataset.r + 'deg'); el.style.setProperty('--fy', el.dataset.fy);
      const w = +el.dataset.w * sc, h = +el.dataset.h * sc, sx = A.w / +el.dataset.aw, sy = A.h / +el.dataset.ah;
      const cn = el.dataset.corner;
      if (cn) {   // pinned to a corner of the photo, the same distance in at every size
        return { el, w, h, x: (cn[1] === 'l' ? A.x : A.x + A.w) + +el.dataset.dx * sc, y: (cn[0] === 't' ? A.y : A.y + A.h) + +el.dataset.dy * sc, pinned: true };
      }
      const x = bp === 'desktop' && el.parentElement.classList.contains('back') ? off + stage * +el.dataset.fx : A.x + A.w / 2 + +el.dataset.dx * sx;
      return { el, w, h, x, y: A.y + A.h / 2 + +el.dataset.dy * sy };
    }).filter(Boolean);
    // 2 · keep them from crowding: anything that overlaps another bit, a card, the words or a character here — but did
    //     NOT overlap it on that size's canvas board — is nudged apart. Overlaps you placed on purpose (listed in FLOK,
    //     read off the boards) are left alone, so at each board's own size nothing moves at all.
    {
      const q = (sel, key) => [...document.querySelectorAll(sel)].map((e, i) => ({ ...rel(e), k: key + i }));
      const walls = [{ ...R.words, k: 'words' }, ...q('.hero .say', 'say'), ...q('.cue', 'cue'), ...cards.map((c, i) => ({ ...c, k: 'card' + i })),
      ...q('.card .prop', 'prop'), { ...R.lead, k: 'lead' }, ...(R.brandsH ? [{ ...R.brandsH, k: 'brandsH' }] : []), ...(R.projH ? [{ ...R.projH, k: 'projH' }] : []), { ...R.svcH, k: 'svcH' }, ...q('.services .hint', 'hint'),
      ...(bp !== 'desktop' ? poses.map((p, i) => ({ ...p, k: 'pose' + i })) : [])];
      const ok = new Set(FLOK[fbp] || []), pad = 6;
      bits.forEach(b => b.t = b.el.title);
      const pk = (a, b) => a < b ? a + '|' + b : b + '|' + a;
      const hitW = (b, o) => [Math.min(b.x + b.w / 2 + pad, o.x + o.w) - Math.max(b.x - b.w / 2 - pad, o.x), Math.min(b.y + b.h / 2 + pad, o.y + o.h) - Math.max(b.y - b.h / 2 - pad, o.y)];
      const hitB = (b, c) => [(b.w + c.w) / 2 + pad - Math.abs(b.x - c.x), (b.h + c.h) / 2 + pad - Math.abs(b.y - c.y)];
      const seen = [];   // what overlaps before any nudging (used to read the allowed list off the boards)
      bits.forEach((b, n) => {
        walls.forEach(o => { const [ox, oy] = hitW(b, o); if (ox > 0 && oy > 0) seen.push(pk(b.t, o.k)); });
        bits.slice(n + 1).forEach(c => { const [ox, oy] = hitB(b, c); if (ox > 0 && oy > 0) seen.push(pk(b.t, c.t)); });
      });
      window.__flSeen = { fbp, pairs: seen };
      for (let it = 0; it < 90; it++) {
        let moved = false;
        for (const b of bits) {
          for (const o of walls) {
            if (ok.has(pk(b.t, o.k))) continue;
            const [ox, oy] = hitW(b, o); if (ox <= 0 || oy <= 0) continue;
            const roomL = o.x - b.w - pad, roomR = W - (o.x + o.w) - b.w - pad;          // can it clear sideways on either side?
            const side = b.x < o.x + o.w / 2 ? roomL : roomR;
            if (ox < oy * 1.4 && side > 0) b.x += b.x < o.x + o.w / 2 ? -ox : ox; else b.y += b.y < o.y + o.h / 2 ? -oy : oy;
            moved = true;
          }
          for (const c of bits) {
            if (c === b || ok.has(pk(b.t, c.t))) continue;
            const [ox, oy] = hitB(b, c); if (ox <= 0 || oy <= 0) continue;
            if (ox < oy) { const d = (b.x < c.x ? -1 : 1) * ox / 2; b.x += d; c.x -= d; } else { const d = (b.y < c.y ? -1 : 1) * oy / 2; b.y += d; c.y -= d; }
            moved = true;
          }
          b.x = Math.min(W - b.w / 2 - 4, Math.max(b.w / 2 + 4, b.x));
        }
        if (!moved) break;
      }
    }
    bits.forEach(b => {
      b.x = Math.min(W - b.w / 2 - 4, Math.max(b.w / 2 + 4, b.x));
      b.el.style.left = f(b.x - b.w / 2) + 'px'; b.el.style.top = f(b.y - b.h / 2) + 'px'; b.el.style.width = f(b.w) + 'px';
    });
    // now the wind strands: edge ones exactly where planned; ones on the yellow slide along until they're clear of the
    // floating bits and the middles of the characters and cards (or are left out)
    const boxes = bits.map(b => [b.x - b.w / 2 - 10, b.y - b.h / 2 - 10, b.x + b.w / 2 + 10, b.y + b.h / 2 + 10]);
    for (const o of [...poses, ...cards]) boxes.push([o.x + o.w * .12, o.y + o.h * .04, o.x + o.w * .88, o.y + o.h * .96]);
    const clear = P => !boxes.some(([a, b, c, d]) => P.some(([x, y]) => x > a && x < c && y > b && y < d));
    for (const [kind, l0, i, side] of plan) {
      let P = null, at = l0;
      if (kind === 'edge') { for (const dl of [0, 50, -50, 100, -100]) { const Q = strand(kind, l0 + dl * sc0, i, side); if (Q) { P = Q; at = l0 + dl * sc0; break; } } }
      else for (const dl of [0, 60, -60, 120, -120, 180]) { const Q = strand(kind, l0 + dl * sc0, i, side); if (clear(Q)) { P = Q; at = l0 + dl * sc0; break; } }
      if (!P) continue;
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('d', 'M ' + P.map(([x, y]) => f(x) + ' ' + f(y)).join(' L '));
      el.setAttribute('class', kind === 'on' ? 'wind on-line' : 'wind');
      storySvg.appendChild(el);
      const gl = el.getTotalLength();
      // dash + a longer gap, and offsets a hair past the ends, so no zero-length dash is left showing as a dot with the round cap
      el.style.strokeDasharray = `${gl} ${gl * 2}`; el.style.setProperty('--gl', (gl + 1) + 'px'); el.style.strokeDashoffset = gl + 1;
      el.style.setProperty('--gd', (.65 + (i % 3) * .08) + 's');
      el.addEventListener('animationend', () => { el.classList.remove('blow'); blowLater(el, at); });
      let y0 = 1e9, y1 = -1e9; for (const [, y] of P) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      winds.push([at, el, y0, y1]);
      blowLater(el, at, true);
    }
    // length ↔ height lookup so the ribbon stays evenly paced across every beat without stalling or rushing
    samples = []; const n = Math.ceil(rib.len / 12);
    for (let i = 0; i <= n; i++) { const L = rib.len * i / n; samples.push([L, rib.paths[1].getPointAtLength(L).y]); }
    heroEnd = (samples.find(s => s[1] > hb.y + hb.h) || samples.at(-1))[0];
    {
      const beatBoxes = [...pathSec.querySelectorAll('.beat')].map(el => rel(el));
      const vh = innerHeight;
      let idx = samples.findIndex(s => s[0] >= heroEnd);
      if (idx < 0) idx = 0;
      milestones = [[0, heroEnd]];
      beatBoxes.forEach((b, bi) => {
        const scrollTarget = Math.max(0, Math.round(sb.top + scrollY + b.y - Math.max(0, (vh - b.h) / 2)));
        let len;
        if (bi === beatBoxes.length - 1) {
          len = rib.len;
        } else {
          const stopY = b.y + b.h * .98;
          while (idx < samples.length - 1 && samples[idx][1] <= stopY) idx++;
          len = samples[idx][0];
        }
        milestones.push([scrollTarget, len]);
      });
    }
    // each floating bit along the line remembers how far the line has to draw before it reaches the bit (the
    // nearest point of the line to it); the bit pops the moment the drawing gets there. Bits further down the page,
    // past the end of the line, keep popping as you scroll to them.
    {
      const pe = rib.paths[1], xy = [];
      for (let i = 0; i <= n; i++) { const L = rib.len * i / n, q = pe.getPointAtLength(L); xy.push([L, q.x, q.y]); }
      const lineBottom = xy.at(-1)[2] + BW / 2;
      bits.forEach(b => {
        if (b.y - b.h / 2 > lineBottom || b.y < hb.y + hb.h) { delete b.el.dataset.touch; return; }
        // distance from the line's centre to the bit's box, all the way along; the yellow is BW/2 thick either side,
        // so the bit is touched at the first point where that distance drops under BW/2. Bits just off the line pop
        // as the yellow comes level with them.
        const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, y0 = b.y - b.h / 2, y1 = b.y + b.h / 2;
        const ds = xy.map(([L, x, y]) => [L, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1))]);
        const reach = Math.max(BW / 2, Math.min(...ds.map(d => d[1])) + BW * .25);
        b.el.dataset.touch = ((ds.find(d => d[1] <= reach) || ds.at(-1))[0]).toFixed(0);
      });
    }
    story.classList.remove('measuring');
    lastSizeSig = `${innerWidth}x${innerHeight}|${hero.offsetHeight}|${story.offsetHeight}`;
    rib.draw(cur ? cur / rib.len : 0);
  }
  function targetLen() {
    if (!rib) return 0;
    if (reduce) return rib.len;
    if (!introDone) return 0;
    const y = scrollY;
    if (y <= milestones[0][0]) return milestones[0][1];
    for (let i = 1; i < milestones.length; i++) {
      const [y0, l0] = milestones[i - 1], [y1, l1] = milestones[i];
      if (y <= y1) {
        const p = y1 > y0 ? clamp((y - y0) / (y1 - y0)) : 1;
        return l0 + (l1 - l0) * p;
      }
    }
    return rib.len;
  }
  let onDraw = null, lastTick = 0;   // set further down: pops the floating bits the line has reached
  (function tick(now) {
    const rawDt = lastTick ? (now - lastTick) / 1000 : 1 / 60;
    const dt = Math.min(.033, Math.max(0, rawDt));
    lastTick = now;
    if (rib && introDone) {
      if (reduce) {
        if (cur !== rib.len) { cur = rib.len; rib.draw(1); }
      } else if (!heroAnimDone && scrollY <= 5) {
        heroProgress = clamp(heroProgress + dt / .85);
        const heroEase = 1 - Math.pow(1 - heroProgress, 3);
        cur = heroEnd * heroEase;
        rib.draw(cur / rib.len);
        if (heroProgress >= 1) { heroAnimDone = true; startPuppets(); }
      } else {
        if (!heroAnimDone) { heroAnimDone = true; startPuppets(); }
        const t = targetLen();
        if (Math.abs(t - cur) > .5) {
          cur += (t - cur) * (1 - Math.pow(1 - .16, dt * 60));
          rib.draw(cur / rib.len);
        } else if (cur !== t) {
          cur = t;
          rib.draw(cur / rib.len);
        }
      }
      if (onDraw) onDraw(cur);
    }
    requestAnimationFrame(tick);
  })(performance.now());

  /* ---- 3 · one simple ring round me: front half over my cut-out, back half under it ---- */
  const back = document.getElementById('loopBack'), front = document.getElementById('loopFront');
  const CX = 640, CY = 560, RX = 440, RY = 70, TILT = -0.05;
  const ring = th => { const x = CX + RX * Math.cos(th); return [x, CY + RY * Math.sin(th) + TILT * (x - CX)]; };
  const arcD = (a, b) => { const n = 48; let d = ''; for (let i = 0; i <= n; i++) { const [x, y] = ring(a + (b - a) * i / n); d += (i ? ' L ' : 'M ') + x.toFixed(1) + ' ' + y.toFixed(1); } return d; };
  const frontD = arcD(Math.PI, 0), backD = arcD(0, -Math.PI);
  front.innerHTML = '<defs></defs>';
  const pieces = [ribbon(front, frontD, 54), ribbon(back, backD, 54)];
  const total = pieces.reduce((a, p) => a + p.len, 0);
  const loopDraw = t => { let acc = 0; pieces.forEach(p => { p.draw(clamp((t * total - acc) / p.len)); acc += p.len; }); };
  const tpath = document.createElementNS(NS, 'path');
  tpath.setAttribute('id', 'loopText'); tpath.setAttribute('d', frontD); front.querySelector('defs').appendChild(tpath);
  const tEl = document.createElementNS(NS, 'text'); tEl.setAttribute('dy', '10'); tEl.setAttribute('text-anchor', 'middle');
  tEl.innerHTML = '<textPath href="#loopText" startOffset="50%">creative generalist</textPath>';
  front.appendChild(tEl);

  /* ---- puppet pins: each 3D me is a soft WebGL mesh, pinned at the feet (or hips mid-jump), gently swaying ---- */
  const puppets = [];
  const VS = `attribute vec2 uv; uniform float t, pin, sway, legs, flt, arm, bob, pad; varying vec2 v_uv;
void main(){
  float above = clamp((pin - uv.y) / max(pin, .001), 0., 1.), below = clamp((uv.y - pin) / max(1. - pin, .001), 0., 1.);
  float wa = above*above*(3. - 2.*above), wb = below*below;
  float s = sin(t), s2 = sin(2.*t + .6);
  vec2 d = vec2(sway*s*wa - legs*sway*sin(t + .9)*wb, -bob*(.5 + .5*s2)*above - flt*sin(t*.9));
  float side = uv.x - .5, armW = smoothstep(.26, .48, abs(side)) * clamp((.42 - uv.y)/.42, 0., 1.);
  float fl = sin(2.3*t);
  d += vec2(sign(side)*arm*.35*fl*armW, -arm*fl*armW);
  vec2 p = pad + (uv + d)*(1. - 2.*pad);
  gl_Position = vec4(p.x*2. - 1., 1. - p.y*2., 0., 1.);
  v_uv = uv;
}`;
  const FS = `precision mediump float; varying vec2 v_uv; uniform sampler2D tex; void main(){ gl_FragColor = texture2D(tex, v_uv); }`;
  function makePuppet(fig) {
    const img = fig.querySelector('img'), cfg = JSON.parse(fig.dataset.puppet), PAD = .07;
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
    if (!gl) return;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const NX = 24, NY = 36, verts = [], idx = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) verts.push(i / NX, j / NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, e = c + 1; idx.push(a, b, c, b, e, c); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'uv'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const U = n => gl.getUniformLocation(prog, n);
    const u = { t: U('t'), pin: U('pin'), sway: U('sway'), legs: U('legs'), flt: U('flt'), arm: U('arm'), bob: U('bob'), pad: U('pad') };
    gl.uniform1f(u.pin, cfg.pin); gl.uniform1f(u.sway, cfg.sway); gl.uniform1f(u.legs, cfg.legs); gl.uniform1f(u.flt, cfg.float);
    gl.uniform1f(u.arm, cfg.arm); gl.uniform1f(u.bob, cfg.bob); gl.uniform1f(u.pad, PAD);
    fig.insertBefore(cv, img.nextSibling); fig.classList.add('puppet');
    const P = {
      fig, img, cv, gl, u, cfg, n: idx.length, visible: false, phase: Math.random() * 6,
      size() {
        const w = img.offsetWidth, h = img.offsetHeight, k = 1 / (1 - 2 * PAD), dpr = Math.min(devicePixelRatio || 1, 2);
        cv.style.width = w * k + 'px'; cv.style.height = h * k + 'px'; cv.style.left = -(w * k - w) / 2 + 'px'; cv.style.top = -(h * k - h) / 2 + 'px';
        cv.width = Math.round(w * k * dpr); cv.height = Math.round(h * k * dpr); gl.viewport(0, 0, cv.width, cv.height);
      },
      draw(time) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(u.t, time * cfg.speed * 1.6 + this.phase); gl.drawElements(gl.TRIANGLES, this.n, gl.UNSIGNED_SHORT, 0); }
    };
    P.size(); P.draw(0);
    new IntersectionObserver(es => es.forEach(e => P.visible = e.isIntersecting), { rootMargin: '100px' }).observe(fig);
    puppets.push(P);
  }
  if (!reduce) {
    let puppetsStarted = false;
    window.__startPuppets = () => {
      if (puppetsStarted) return;
      puppetsStarted = true;
      const puppetObs = new IntersectionObserver(es => {
        es.forEach(e => {
          if (!e.isIntersecting) return;
          const fig = e.target;
          puppetObs.unobserve(fig);
          const img = fig.querySelector('img');
          const go = () => { try { makePuppet(fig); } catch (err) { } };
          img.complete && img.naturalWidth ? go() : img.addEventListener('load', go, { once: true });
        });
      }, { rootMargin: '500px' });
      document.querySelectorAll('.fig[data-puppet]').forEach(fig => puppetObs.observe(fig));
      (function loop(now) { const t = now / 1000; puppets.forEach(p => p.visible && p.draw(t)); requestAnimationFrame(loop); })(0);
      addEventListener('resize', () => puppets.forEach(p => { p.size(); p.draw(performance.now() / 1000); }));
    };
    setTimeout(startPuppets, 2500);
  }

  /* ---- the ring only starts once you've actually reached the photo (it's centred on screen);
          it resets when the photo drops back below the screen, so it plays again next time you arrive ---- */
  loopDraw(reduce ? 1 : 0); tEl.style.opacity = reduce ? 1 : 0; tEl.style.transition = 'opacity .35s ease';
  let ringState = reduce ? 'done' : 'idle', ringT0 = 0;
  function ringCheck() {
    if (reduce) return;
    const r = document.getElementById('photoBox').getBoundingClientRect(), vh = innerHeight;
    const arrived = r.top <= Math.max(vh * .08, (vh - r.height) / 2 + 24);
    if (ringState === 'idle' && arrived) { ringState = 'playing'; ringT0 = performance.now(); requestAnimationFrame(ringStep); }
    if (ringState === 'done' && r.top > vh) { ringState = 'idle'; loopDraw(0); tEl.style.opacity = 0; }
  }
  function ringStep(now) {
    const t = clamp((now - ringT0) / 550); loopDraw(ease(t));
    if (t < 1) requestAnimationFrame(ringStep); else { ringState = 'done'; tEl.style.opacity = 1; }
  }
  addEventListener('scroll', ringCheck, { passive: true }); addEventListener('load', ringCheck);

  /* ---- "and that builds a…": words pop up one by one when it comes into view, then the dots keep thinking ---- */
  const lead = document.querySelector('.lead-in');
  new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { lead.classList.add('in'); setTimeout(() => lead.classList.add('wave'), 1400); } }),
    { threshold: .8 }).observe(lead);

  /* ---- 4 · selected works showcase + preview modal ---- */
  const PROJECTS = [
    {
      id: 'portfolio',
      badge: '01 · 3d + web',
      vibe: 'live site',
      title: 'dev portfolio',
      img: 'assets/proj-portfolio.webp',
      alt: '3D cream browser window wrapped in a royal-blue ribbon around a toy camera',
      short: 'my personal dev site built with clean ui & real-world craft.',
      detail: 'live at sujal1057.vercel.app—built as a b.tech cse student showcasing projects, clean frontend architecture, and interactive visuals.',
      tags: ['portfolio', 'frontend', 'b.tech cse', 'vercel'],
      url: 'https://sujal1057.vercel.app',
      urlLabel: 'visit site ↗'
    },
    {
      id: 'kanverse',
      badge: '02 · product + web',
      vibe: 'live platform',
      title: 'kanverse',
      img: 'assets/proj-kanverse.webp',
      alt: '3D cream invitation card sliding out of an envelope with a royal-blue star wax seal',
      short: 'custom editorial digital invitations & celebration sites.',
      detail: 'live at kanverse.live—custom-designed digital invitation platforms for weddings, birthdays, proposals & milestones with tactile storytelling.',
      tags: ['editorial ui', 'celebrations', 'storytelling', 'kanverse.live'],
      url: 'https://kanverse.live',
      urlLabel: 'visit kanverse.live ↗'
    },
    // {
    //   id: 'garden',
    //   badge: '03 · ai + react',
    //   vibe: 'github',
    //   title: 'flower garden',
    //   img: 'assets/proj-garden.webp',
    //   alt: '3D royal-blue and sky-blue clay flowers sprouting next to an open hand gesture',
    //   short: 'interactive magical garden powered by mediapipe hand tracking.',
    //   detail: 'an offline-first interactive garden powered by mediapipe ai hand tracking, react & python—use real-time hand gestures to bloom & interact with flowers.',
    //   tags: ['mediapipe ai', 'hand tracking', 'react', 'python'],
    //   url: 'https://github.com/Sujal1057/flower-garden',
    //   urlLabel: 'view repo ↗'
    // },
    {
      id: 'class',
      badge: '03 · ui + product',
      vibe: 'web app',
      title: 'class management',
      img: 'assets/proj-class.webp',
      alt: '3D stacked white and royal-blue schedule cards with a calendar cube and check badge',
      short: 'batches, attendance & schedules without spreadsheet chaos.',
      detail: 'a calm, tactile dashboard designed for teachers and cohorts—turning daily attendance, fees, and timetables into two-tap flows.',
      tags: ['product ui', 'design system', 'schedules', 'frontend']
    },
    {
      id: 'login',
      badge: '04 · java · epj',
      vibe: 'coursework',
      title: 'epj java login',
      img: 'assets/proj-login.webp',
      alt: '3D matte-white card with a royal-blue padlock, smiling clay key, and espresso toggle switch',
      short: 'servlet & jsp authentication system built for my epj subject.',
      detail: 'built for my enterprise programming with java (epj) subject—full login & validation flow using java servlets, jsp, jdbc & session handling (local build, not pushed to github yet).',
      tags: ['java', 'jsp & servlets', 'jdbc', 'epj subject']
    }
    // ,{
    //   id: 'next',
    //   badge: '06 · open slot',
    //   vibe: 'let’s collab',
    //   title: 'your idea next?',
    //   blank: true,
    //   short: 'got a wild idea that needs design, 3d, or code? let’s ship it.'
    // }
  ];
  const workGrid = document.getElementById('workGrid');
  const workModal = document.getElementById('workModal');
  if (workGrid) {
    const rots = [-1.2, .9, -1.0, 1.1, -.8, 1.2];
    PROJECTS.forEach((p, i) => {
      if (p.blank) {
        const a = document.createElement('a');
        a.className = 'work-card blank';
        a.href = 'mailto:sujalvaria2007@gmail.com?subject=Let%27s%20build%20something!';
        a.style.setProperty('--i', i);
        a.style.setProperty('--rot', rots[i % rots.length] + 'deg');
        a.innerHTML = `<span class="work-tag">${p.badge}</span><span class="work-plus" aria-hidden="true">+</span><h3>${p.title}</h3><p>${p.short}</p>`;
        workGrid.appendChild(a);
        return;
      }
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'work-card';
      card.style.setProperty('--i', i);
      card.style.setProperty('--rot', rots[i % rots.length] + 'deg');
      card.innerHTML =
        `<span class="work-tag">${p.badge}</span>` +
        `<div class="work-thumb"><img src="${p.img}" alt="${p.alt}" width="800" height="500" loading="lazy" decoding="async"><span class="work-peek">${p.url ? 'peek & visit ↗' : 'peek ↗'}</span></div>` +
        `<div class="work-meta"><h3>${p.title}</h3><span class="work-vibe">${p.vibe}</span></div>` +
        `<p class="work-desc">${p.short}</p>`;
      card.addEventListener('click', () => openProject(p, card));
      workGrid.appendChild(card);
    });
  }
  let lastProjTrigger = null;
  function openProject(p, trigger) {
    if (!workModal || p.blank) return;
    lastProjTrigger = trigger || document.activeElement;
    document.getElementById('wmImg').src = p.img;
    document.getElementById('wmImg').alt = p.alt;
    document.getElementById('wmBadge').textContent = p.badge;
    document.getElementById('wmTitle').textContent = p.title;
    document.getElementById('wmVibe').textContent = p.vibe;
    document.getElementById('wmDesc').textContent = p.detail;
    document.getElementById('wmTags').innerHTML = p.tags.map(t => `<span>${t}</span>`).join('');
    const live = document.getElementById('wmLive');
    const cta = document.getElementById('wmCta');
    if (live) {
      if (p.url) {
        live.href = p.url;
        live.textContent = p.urlLabel || 'visit live ↗';
        live.hidden = false;
        if (cta) { cta.classList.remove('pill'); cta.classList.add('ghost'); }
      } else {
        live.hidden = true;
        if (cta) { cta.classList.remove('ghost'); cta.classList.add('pill'); }
      }
    }
    if (cta) cta.href = `mailto:sujalvaria2007@gmail.com?subject=${encodeURIComponent('About your ' + p.title + ' project')}`;
    workModal.hidden = false;
    workModal.querySelector('.wm-close')?.focus();
  }
  function closeProject() {
    if (!workModal || workModal.hidden) return;
    workModal.hidden = true;
    lastProjTrigger?.focus?.();
  }
  if (workModal) {
    workModal.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', closeProject));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !workModal.hidden) closeProject(); });
  }
  const contactModal = document.getElementById('contactModal');
  if (contactModal) {
    const cmGmail = document.getElementById('cmGmail');
    const cmMailto = document.getElementById('cmMailto');
    const cmCopy = document.getElementById('cmCopy');
    let lastCmTrigger = null, copyTimer = 0;
    const openContact = (subject, trigger) => {
      lastCmTrigger = trigger || document.activeElement;
      const su = subject || "I wanna work with you!";
      if (cmGmail) cmGmail.href = `https://mail.google.com/mail/?view=cm&to=sujalvaria2007@gmail.com&su=${encodeURIComponent(su)}`;
      if (cmMailto) cmMailto.href = `mailto:sujalvaria2007@gmail.com?subject=${encodeURIComponent(su)}`;
      if (cmCopy) { cmCopy.textContent = 'copy'; cmCopy.classList.remove('ok'); }
      if (workModal && !workModal.hidden) workModal.hidden = true;
      contactModal.hidden = false;
      contactModal.querySelector('.wm-close')?.focus();
    };
    const closeContact = () => {
      if (contactModal.hidden) return;
      contactModal.hidden = true;
      lastCmTrigger?.focus?.();
    };
    contactModal.querySelectorAll('[data-cm-close]').forEach(el => el.addEventListener('click', closeContact));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !contactModal.hidden) closeContact(); });
    if (cmCopy) {
      cmCopy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText('sujalvaria2007@gmail.com'); } catch (_) { }
        cmCopy.textContent = 'copied ✓';
        cmCopy.classList.add('ok');
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => { cmCopy.textContent = 'copy'; cmCopy.classList.remove('ok'); }, 1800);
      });
    }
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="mailto:"]');
      if (!a || contactModal.contains(a)) return;
      e.preventDefault();
      let su = "I wanna work with you!";
      try { su = new URL(a.href).searchParams.get('subject') || su; } catch (_) { }
      openContact(su, a);
    });
  }
  document.querySelectorAll('[data-proj]').forEach(link => {
    link.addEventListener('click', e => {
      const p = PROJECTS.find(x => x.id === link.dataset.proj);
      if (!p) return;
      e.preventDefault();
      document.getElementById('projects')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      openProject(p, link);
    });
  });

  /* ---- 5 · services: one playing card per service (rename / reorder here) ---- */
  const services = ['websites & apps', 'ui / ux design', '3d & motion', 'creative coding', 'video editing'];
  const ranks = ['A', '2', '3', '4', '5', '6'], hand = document.getElementById('hand'), canHover = matchMedia('(hover: hover)');
  services.forEach((name, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'svc';
    b.style.setProperty('--o', (i - (services.length - 1) / 2).toFixed(2)); b.style.setProperty('--n', i); b.style.setProperty('--t', [-3, 2.5, 2, -2.5, -2, 3][i % 6]);
    b.setAttribute('aria-label', name);
    b.innerHTML = `<span class="svc-in"><span class="side back"><img src="assets/logo.png" alt="" width="256" height="256" loading="lazy" decoding="async"></span>` +
      `<span class="side face" aria-hidden="true"><span class="idx tl">${ranks[i] || i + 1}<i></i></span><span class="name">${name}</span><span class="idx br">${ranks[i] || i + 1}<i></i></span></span></span>`;
    // touch: tap a card to open it, tap it again to close it; opening one closes any other
    b.addEventListener('click', () => {
      if (canHover.matches) return;
      const open = !b.classList.contains('flip');
      hand.querySelectorAll('.svc.flip').forEach(o => { o.classList.remove('flip'); o.setAttribute('aria-pressed', 'false'); });
      b.classList.toggle('flip', open); b.setAttribute('aria-pressed', String(open));
    });
    hand.appendChild(b);
  });

  // hover flips only where there's a real pointer; on touch screens the tap alone decides, and a tap anywhere outside closes it
  const syncHover = () => hand.classList.toggle('can-hover', canHover.matches); syncHover(); canHover.addEventListener('change', syncHover);
  document.addEventListener('click', e => { if (!e.target.closest('.svc')) hand.querySelectorAll('.svc.flip').forEach(o => { o.classList.remove('flip'); o.setAttribute('aria-pressed', 'false'); }); });

  // the bulb: a light switch. the "off" picture is the same bulb, so swapping the two never moves anything
  {
    const b = document.getElementById('bulb');
    if (b) b.addEventListener('click', () => {
      const off = !b.classList.contains('off');
      b.classList.toggle('off', off); b.setAttribute('aria-pressed', String(!off));
      b.setAttribute('aria-label', off ? 'light bulb: switch it on' : 'light bulb: switch it off');
      b.classList.remove('click'); void b.offsetWidth; b.classList.add('click');
    });
  }

  // phone menu: opens and closes on the button, closes on a tap outside, on Escape, or when a link is chosen
  {
    const btn = document.getElementById('menuBtn'), panel = document.getElementById('menuPanel');
    const set = open => { btn.setAttribute('aria-expanded', String(open)); panel.hidden = !open; };
    btn.addEventListener('click', e => { e.stopPropagation(); set(panel.hidden); });
    panel.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
    document.addEventListener('click', e => { if (!panel.hidden && !e.target.closest('#menuPanel')) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { set(false); btn.focus(); } });
    matchMedia('(max-width:760px) and (max-aspect-ratio:11/10)').addEventListener('change', () => set(false));
  }

  /* ---- 6 · footer reveal ---- */
  const foot = document.getElementById('foot'), sheet = document.getElementById('page');
  const sizeFoot = () => { };   // footer now scrolls in the normal flow; nothing to size

  /* ---- reveals ---- */
  // each beat triggers as a whole, so its card always goes first and its character follows, whatever the layout
  // …and only once it has scrolled up into the second quarter from the bottom (its top edge past the 3/4 line).
  // Measured on scroll rather than with an IntersectionObserver margin, which browsers ignore inside an embedded frame.
  // On desktop the card is the thing to watch (the tall character starts well above it); on a phone, the top of the stack.
  const beats = [...document.querySelectorAll('.beat')].map(el => ({ el, card: el.querySelector('.card'), frame: el.querySelector('.frame'), done: false }));
  function popCheck() {
    const line = innerHeight * .75, wide = !(innerWidth < 761 && innerWidth / innerHeight <= 1.1);
    if (workGrid && !workGrid.classList.contains('dealt') && workGrid.getBoundingClientRect().top <= line + 80) workGrid.classList.add('dealt');
    if (!hand.classList.contains('dealt') && hand.getBoundingClientRect().top <= line) hand.classList.add('dealt');
    beats.forEach(b => {
      if (b.done) return;
      const top = (wide ? b.card : b.frame).getBoundingClientRect().top;
      if (top <= line) { b.done = true; b.el.querySelectorAll('.reveal').forEach(r => r.classList.add('in')); }
    });
  }
  // floating bits: each one watches its own top, or — if it sits beside a card and character — that beat's trigger,
  // whichever comes first, against a lower line (90%), so the bits always land a moment before the card pops.
  // The ones on the first screen wait for the intro curtain to lift.
  const floats = [...document.querySelectorAll('.fl')].map(el => ({ el, done: false }));
  let floatsReady = reduce;
  function floatCheck() {
    if (!floatsReady) return;
    const line = innerHeight * .9, wide = !(innerWidth < 761 && innerWidth / innerHeight <= 1.1);
    const zones = beats.map(b => { const r = b.el.getBoundingClientRect(); return [r.top, r.bottom, (wide ? b.card : b.frame).getBoundingClientRect().top]; });
    let heroDelay = 0.10;
    floats.forEach(f => {
      if (f.done || f.el.dataset.touch) return;   // bits on the line wait for the line itself
      const r = f.el.getBoundingClientRect(), cy = (r.top + r.bottom) / 2;
      let top = r.top; zones.forEach(([t, bt, trig]) => { if (cy >= t && cy <= bt) top = Math.min(top, trig); });
      if (top <= line) {
        if (scrollY <= 5 && top < innerHeight) {
          popFloat(f, heroDelay);
          heroDelay = Math.min(0.40, heroDelay + 0.08);
        } else {
          popFloat(f);
        }
      }
    });
  }
  function popFloat(f, d) { f.done = true; f.el.style.setProperty('--pd', (d !== undefined ? d : Math.random() * .10).toFixed(2) + 's'); f.el.classList.add('in'); }
  onDraw = drawn => { if (!floatsReady) return; floats.forEach(f => { if (!f.done && f.el.dataset.touch && drawn >= +f.el.dataset.touch) popFloat(f); }); };
  // a nudge: with a mouse or trackpad, a bit drifts a little away from the cursor as it comes near (and tilts a touch),
  // then springs back. Clicks still pass straight through; on touch screens nothing happens.
  if (!reduce) {
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    let mx = -1e4, my = -1e4, raf = 0;
    const st = floats.map(() => ({ x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }));
    const tick = () => {
      let busy = false;
      floats.forEach((f, i) => {
        const s = st[i], el = f.el;
        let tx = 0, ty = 0, tr = 0;
        if (f.done && el.offsetWidth) {
          const b = el.getBoundingClientRect(), cx = b.left + b.width / 2 - s.x, cy = b.top + b.height / 2 - s.y;
          const dx = cx - mx, dy = cy - my, d = Math.hypot(dx, dy), reach = 80 + Math.max(b.width, b.height) / 2;
          if (d < reach) { const k = (1 - d / reach), push = 10 + Math.min(10, b.width / 12); tx = dx / (d || 1) * push * k; ty = dy / (d || 1) * push * k; tr = (dx >= 0 ? 1 : -1) * 5 * k; }
        }
        // a soft spring toward the target
        s.vx = (s.vx + (tx - s.x) * .12) * .78; s.vy = (s.vy + (ty - s.y) * .12) * .78; s.vr = (s.vr + (tr - s.r) * .12) * .78;
        s.x += s.vx; s.y += s.vy; s.r += s.vr;
        if (Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.r) + Math.abs(s.vx) + Math.abs(s.vy) > .05 || tx || ty) busy = true;
        else { s.x = s.y = s.r = s.vx = s.vy = s.vr = 0; }
        el.style.translate = s.x || s.y ? `${s.x.toFixed(2)}px ${s.y.toFixed(2)}px` : '';
        el.style.rotate = s.r ? s.r.toFixed(2) + 'deg' : '';
      });
      raf = busy ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };
    addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !fine.matches) return; mx = e.clientX; my = e.clientY; wake(); }, { passive: true });
    document.addEventListener('pointerleave', () => { mx = my = -1e4; wake(); });
    addEventListener('blur', () => { mx = my = -1e4; wake(); });
    addEventListener('scroll', () => { if (mx > -1e4) wake(); }, { passive: true });
  }
  addEventListener('scroll', () => { floatCheck(); popCheck(); }, { passive: true }); addEventListener('resize', () => { floatCheck(); popCheck(); }); floatCheck(); popCheck();

  /* ---- scroll ---- */
  const photoWrap = document.getElementById('photoWrap'), photoBox = document.getElementById('photoBox');
  function onScroll() {
    const vh = innerHeight, y = scrollY;

  }
  addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true });
  // wind: every strand keeps blowing on its own loop — a quick whoosh, then a random pause before the next one — but only
  // once the yellow line has reached it
  function blowLater(el, l, first) {
    setTimeout(() => {
      if (!el.isConnected) return;                       // the line was rebuilt (resize): this strand is gone
      if (reduce || l > cur + 200) { blowLater(el, l); return; }
      el.classList.remove('blow'); void el.getBoundingClientRect(); el.classList.add('blow');
    }, (first ? Math.random() * 1400 : 800 + Math.random() * 2200));
  }
  // const toggleBadgesBtn = document.getElementById('toggleRouteBadges');
  // if (toggleBadgesBtn) {
  //   let showB = true;
  //   toggleBadgesBtn.addEventListener('click', () => {
  //     showB = !showB;
  //     const overlay = document.getElementById('routeBadgesOverlay');
  //     const insp = document.getElementById('routeInspector');
  //     if (overlay) overlay.style.display = showB ? '' : 'none';
  //     if (insp && !showB) insp.style.display = 'none';
  //     toggleBadgesBtn.querySelector('span').textContent = showB ? 'Numbers: ON' : 'Numbers: OFF';
  //   });
  // }

  /* ---- Smooth Section Snapping (Hero + 3 Poses) ---- */
  let lastSnapTime = 0;
  const SNAP_COOLDOWN = 120;
  let snapRafId = 0, wheelAcc = 0, wheelTimer = 0;

  function getSectionTargets() {
    const heroEl = document.getElementById('hero');
    const beatEls = [...document.querySelectorAll('.beat')];
    if (!heroEl || beatEls.length === 0) return [0];

    const targets = [0];
    const vh = window.innerHeight;

    beatEls.forEach(el => {
      const r = el.getBoundingClientRect();
      const top = window.scrollY + r.top;
      const h = el.offsetHeight;
      const offset = Math.max(0, (vh - h) / 2);
      targets.push(Math.round(top - offset));
    });

    return targets;
  }

  function smoothScrollTo(targetY, duration) {
    cancelAnimationFrame(snapRafId);
    const startY = window.scrollY;
    const diff = targetY - startY;
    if (Math.abs(diff) < 2) {
      isSnapping = false;
      lastSnapTime = Date.now();
      return;
    }
    const dur = duration ?? Math.max(180, Math.min(450, Math.round(Math.abs(diff) * .55)));
    isSnapping = true;
    wheelAcc = 0;
    const startTime = performance.now();

    function step(now) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / dur);
      // Clean easeOutCubic: prompt reaction, smooth deceleration, solid landing (no bounce)
      const ease = 1 - Math.pow(1 - progress, 3);

      window.scrollTo(0, Math.round(startY + diff * ease));

      if (progress < 1) {
        snapRafId = requestAnimationFrame(step);
      } else {
        window.scrollTo(0, targetY);
        isSnapping = false;
        lastSnapTime = Date.now();
      }
    }
    snapRafId = requestAnimationFrame(step);
  }

  function triggerSectionJump(dir) {
    if (!introDone) return false;
    if (isSnapping || Date.now() - lastSnapTime < SNAP_COOLDOWN) return false;

    const targets = getSectionTargets();
    const y = window.scrollY;
    const lastTarget = targets[targets.length - 1]; // Pose 2 (Section 4)

    if (dir > 0) {
      // Scrolling DOWN
      // If we are at or below lastTarget, allow normal scroll down into rest of the page
      if (y >= lastTarget - 10) {
        return false;
      }
      const next = targets.find(t => t > y + 15);
      if (next !== undefined) {
        smoothScrollTo(next);
        return true;
      }
    } else if (dir < 0) {
      // Scrolling UP
      // Let native upward scroll carry cleanly until just below Pose 2
      if (y > lastTarget + 60) {
        return false;
      }
      if (y > lastTarget + 15) {
        smoothScrollTo(lastTarget, 180);
        return true;
      }
      // Otherwise snap to previous section
      const prev = [...targets].reverse().find(t => t < y - 15);
      if (prev !== undefined) {
        smoothScrollTo(prev);
        return true;
      } else if (y > 10) {
        smoothScrollTo(targets[0]);
        return true;
      }
    }
    return false;
  }

  window.addEventListener('wheel', e => {
    if (!introDone) return;
    if (isSnapping) {
      e.preventDefault();
      return;
    }
    const targets = getSectionTargets();
    const y = window.scrollY;
    const lastTarget = targets[targets.length - 1];

    // Inside snap zone: block native micro-scroll to prevent rubber-band bounce without freezing upward re-entry
    const inSnapZone = (y < lastTarget - 10) || (y <= lastTarget + 60 && e.deltaY < 0);
    if (inSnapZone) {
      e.preventDefault();
      if (Date.now() - lastSnapTime < SNAP_COOLDOWN) return;
      if ((wheelAcc > 0 && e.deltaY < 0) || (wheelAcc < 0 && e.deltaY > 0)) wheelAcc = 0;
      wheelAcc += e.deltaY;
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => { wheelAcc = 0; }, 180);
      if (Math.abs(wheelAcc) < 12) return;
      const dir = wheelAcc > 0 ? 1 : -1;
      wheelAcc = 0;
      triggerSectionJump(dir);
    }
  }, { passive: false });

  // Touch support for mobile/tablets
  let touchStartY = 0;
  let touchStartX = 0;
  window.addEventListener('touchstart', e => {
    if (e.touches && e.touches[0]) {
      touchStartY = e.touches[0].clientY;
      touchStartX = e.touches[0].clientX;
    }
  }, { passive: true });

  window.addEventListener('touchmove', e => {
    if (isSnapping && e.cancelable) {
      e.preventDefault();
    }
  }, { passive: false });

  window.addEventListener('touchend', e => {
    if (!introDone || isSnapping || Date.now() - lastSnapTime < SNAP_COOLDOWN) return;
    if (!e.changedTouches || !e.changedTouches[0]) return;
    const dy = touchStartY - e.changedTouches[0].clientY;
    const dx = touchStartX - e.changedTouches[0].clientX;
    if (Math.abs(dx) > Math.abs(dy)) return; // horizontal swipe
    if (Math.abs(dy) > 35) {
      triggerSectionJump(dy > 0 ? 1 : -1);
    }
  }, { passive: true });

  // Keyboard support (arrow keys, space, page down/up)
  window.addEventListener('keydown', e => {
    if (!introDone) return;
    if (['ArrowDown', 'PageDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey)) {
      const handled = triggerSectionJump(1);
      if (handled) e.preventDefault();
    } else if (['ArrowUp', 'PageUp'].includes(e.key) || (e.key === ' ' && e.shiftKey)) {
      const handled = triggerSectionJump(-1);
      if (handled) e.preventDefault();
    }
  });

  // Make "keep scrolling" cue in Hero clickable
  const heroCue = document.querySelector('.cue');
  if (heroCue) {
    heroCue.style.cursor = 'pointer';
    heroCue.addEventListener('click', () => {
      triggerSectionJump(1);
    });
  }

  window.addEventListener('resize', () => {
    isSnapping = false;
  });
  const rebuildIfChanged = () => {
    const sig = `${innerWidth}x${innerHeight}|${hero.offsetHeight}|${story.offsetHeight}`;
    if (sig !== lastSizeSig) { sizeFoot(); buildRibbon(); }
  };
  setUI(); let rz; addEventListener('resize', () => { setUI(); clearTimeout(rz); rz = setTimeout(() => { sizeFoot(); buildRibbon(); }, 150); });
  addEventListener('load', () => { clearTimeout(rz); rebuildIfChanged(); });
  document.fonts?.ready?.then(() => { clearTimeout(rz); rz = setTimeout(rebuildIfChanged, 50); });
  sizeFoot(); buildRibbon(); onScroll();
})();
