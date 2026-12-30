// Strom předků: rozvržení a vykreslení do SVG. Používá se při sestavení webu i v prohlížeči
// (rozbalování větví), proto sem neimportovat data.js – do prohlížeče by se stáhl celý site.json.
//
// Uzly: { [k]: { n: jméno, y: roky, s: stav, h: adresa, w: 1 = cesta k němu vede přes nedoloženého předka, r: rod } }
// k = Kekulého číslo (otec 2k, matka 2k + 1).

export const KARTA = { w: 240, h: 46 };
const SLOUPEC = 296, RADEK = 62, OKRAJ = 24;

export const STAVY = {
  doc: { trida: 'doc', znak: '✓', popis: 'matrika', cely: 'doloženo zápisem v matrice nebo jiném prameni' },
  prob: { trida: 'prob', znak: '?', popis: 'pravděpodobné', cely: 'pravděpodobný předek, přímý doklad chybí' },
  mh: { trida: 'prob', znak: '?', popis: 'neověřeno', cely: 'převzato z cizího rodokmenu, neověřeno' },
  fam: { trida: 'fam', znak: '⌂', popis: 'od rodiny', cely: 'údaj od rodiny' },
  unk: { trida: 'unk', znak: '', popis: 'neznámý', cely: 'neznámý předek' },
};
const stav = (u) => STAVY[u.s] ?? STAVY.unk;

export const generace = (k) => 31 - Math.clz32(k);
export const rodice = (uzly, k) => [2 * k, 2 * k + 1].filter((r) => uzly[r]);

/** Uzly z exportovaných dat (jen při sestavení). Postupuje přes odkazy na rodiče, takže předek, který je v rodokmenu
 *  víckrát (SAME), má i na druhém místě celou svou větev. */
export function sestavUzly({ people, root, lineByK, href }) {
  const uzly = {};
  const pridej = (slug, k, nejista) => {
    const p = people[slug];
    uzly[k] = { n: p.name, y: p.years, s: p.st, h: href.person(slug), w: nejista ? 1 : undefined, r: lineByK[k]?.name };
    const dal = nejista || !['doc', 'fam'].includes(p.st);
    if (p.father) pridej(p.father, 2 * k, dal);
    else if (p.fatherUnknown) uzly[2 * k] = { n: 'otec neuveden', y: '', s: 'unk' };
    if (p.mother) pridej(p.mother, 2 * k + 1, dal);
    else if (p.motherUnknown) uzly[2 * k + 1] = { n: 'matka neuvedena', y: '', s: 'unk' };
  };
  pridej(root.slug, 1, false);
  return uzly;
}

/** Čísla k rozbalení, aby bylo vidět `pocet` generací (včetně výchozí osoby). */
export const otevritGenerace = (uzly, pocet) =>
  new Set(Object.keys(uzly).map(Number).filter((k) => generace(k) < pocet - 1 && rodice(uzly, k).length));

function pocty(uzly, k) {
  const c = { vse: 0, doc: 0, prob: 0 };
  const projdi = (x) => rodice(uzly, x).forEach((r) => {
    if (uzly[r].s !== 'unk') c.vse += 1;
    const t = stav(uzly[r]).trida;
    if (t in c) c[t] += 1;
    projdi(r);
  });
  projdi(k);
  return c;
}

/** Souřadnice levého horního rohu karet viditelných předků: Map k → { x, y }. */
export function rozvrhni(uzly, otevrene) {
  const pozice = new Map();
  let radek = 0;
  const umisti = (k, hloubka) => {
    const r = otevrene.has(k) ? rodice(uzly, k) : [];
    const ys = r.map((x) => umisti(x, hloubka + 1));
    const y = ys.length ? (ys[0] + ys[ys.length - 1]) / 2 : OKRAJ + RADEK * radek++;
    pozice.set(k, { x: OKRAJ + hloubka * SLOUPEC, y });
    return y;
  };
  umisti(1, 0);
  const sloupcu = Math.max(...[...pozice.values()].map((p) => p.x)) + SLOUPEC;
  return { pozice, sirka: sloupcu + OKRAJ, vyska: radek * RADEK + 2 * OKRAJ };
}

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const zkrat = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

function karta(u, k, { x, y }) {
  const s = stav(u);
  const nejista = u.w && s.trida === 'doc';
  const popis = `${s.znak} ${s.popis}${nejista ? ', větev nejistá' : ''}`.trim();
  const cely = `${u.n}${u.y ? ` (${u.y})` : ''} – ${s.cely}`
    + (nejista ? '; spojení s rodem ale vede přes pravděpodobného předka' : '');
  const obsah = `<title>${esc(cely)}</title>
<rect class="ram" width="${KARTA.w}" height="${KARTA.h}" rx="7"/><rect class="pruh" x="1" y="1" width="6" height="${KARTA.h - 2}" rx="3"/>
<text class="jm" x="15" y="19">${esc(zkrat(u.n, 28))}</text><text class="ro" x="15" y="37">${esc(u.y)}</text>
<text class="sv" x="${KARTA.w - 9}" y="37" text-anchor="end">${esc(popis)}</text>`;
  const rod = u.r ? `<text class="rod" x="2" y="-4">${esc(u.r)}</text>` : '';
  const telo = u.h ? `<a href="${esc(u.h)}">${obsah}</a>` : obsah;
  return `<g class="uzel s-${s.trida}" data-k="${k}" transform="translate(${x},${y})">${rod}${telo}</g>`;
}

function prepinac(uzly, k, { x, y }, otevreny) {
  const c = pocty(uzly, k);
  const popis = otevreny ? `Sbalit předky: ${uzly[k].n}`
    : `Rozbalit předky: ${uzly[k].n} – dalších ${c.vse} (doloženo ${c.doc}, pravděpodobných ${c.prob})`;
  return `<g class="prepinac" data-t="${k}" role="button" tabindex="0" aria-expanded="${otevreny}" aria-label="${esc(popis)}" transform="translate(${x + KARTA.w + 3},${y + KARTA.h / 2})">
<title>${esc(popis)}</title><rect y="-10" width="36" height="20" rx="10"/><text x="18" y="4" text-anchor="middle">${otevreny ? '−' : `+${c.vse}`}</text></g>`;
}

/** Vnitřek SVG a rozměry stromu. */
export function kresli(uzly, otevrene) {
  const plan = rozvrhni(uzly, otevrene);
  const cary = [], karty = [], tlacitka = [];
  for (const [k, p] of plan.pozice) {
    karty.push(karta(uzly[k], k, p));
    const r = rodice(uzly, k);
    if (!r.length) continue;
    tlacitka.push(prepinac(uzly, k, p, otevrene.has(k)));
    if (!otevrene.has(k)) continue;
    const y0 = p.y + KARTA.h / 2, x0 = p.x + KARTA.w, xm = x0 + 44;
    for (const q of r) {   // čára patří rodiči: její barva a typ říká, jak jisté je napojení
      const c = plan.pozice.get(q);
      cary.push(`<path class="vetev s-${stav(uzly[q]).trida}" d="M${x0},${y0}H${xm}V${c.y + KARTA.h / 2}H${c.x}"/>`);
    }
  }
  return { ...plan, svg: `<g>${cary.join('')}</g><g>${karty.join('')}</g><g>${tlacitka.join('')}</g>` };
}
