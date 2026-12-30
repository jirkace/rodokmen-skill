"""Test stromu předků (template/web/src/lib/strom-predku.js): stavy, nejistá větev, opakovaný předek, rozbalování.
Potřebuje Node. Spuštění z kořene repozitáře: python3 tests/strom_predku/test_strom_predku.py"""
import os, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LIB = os.path.join(ROOT, "skills", "rodokmen", "template", "web", "src", "lib", "strom-predku.js")
JS = r"""
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { sestavUzly, otevritGenerace, rozvrhni, kresli } =
  await import('data:text/javascript;base64,' + readFileSync(process.env.LIB).toString('base64'));
const os = (st, father = null, mother = null, dalsi = {}) => ({ name: `<${st}>`, years: '1800', st, father, mother, ...dalsi });
const people = {
  ja: os('fam', 'otec', 'matka'), otec: os('doc', 'ded', null, { motherUnknown: true }), matka: os('prob', 'ded'),
  ded: os('doc', 'praded'), praded: os('mh'),
};
const uzly = sestavUzly({ people, root: { slug: 'ja' }, lineByK: {}, href: { person: (s) => `/osoba/${s}/` } });

// předek na dvou místech (4 a 6) má na obou i svou větev; neuvedená matka je „neznámá“ bez odkazu
assert.deepEqual(Object.keys(uzly).map(Number), [1, 2, 3, 4, 5, 6, 8, 12]);
assert.equal(uzly[5].s, 'unk'); assert.equal(uzly[5].h, undefined);
// doložený předek za pravděpodobným: větev nejistá; tentýž předek na doložené větvi ne
assert.equal(uzly[6].w, 1); assert.equal(uzly[4].w, undefined);

const vse = kresli(uzly, otevritGenerace(uzly, 99));
assert.equal((vse.svg.match(/class="uzel /g) ?? []).length, 8);
assert.equal((vse.svg.match(/větev nejistá/g) ?? []).length, 1);
assert.match(vse.svg, /class="uzel s-doc" data-k="2"/);
assert.match(vse.svg, /class="uzel s-prob" data-k="3"/);
assert.match(vse.svg, /class="vetev s-prob"/);
assert.ok(vse.svg.includes('&lt;doc&gt;') && !vse.svg.includes('<doc>'), 'jména se escapují');

// sbalený strom: jen výchozí osoba s počtem známých předků (bez „neuvedena“); karty se nepřekrývají
const sbaleny = kresli(uzly, new Set());
assert.equal((sbaleny.svg.match(/class="uzel /g) ?? []).length, 1);
assert.match(sbaleny.svg, />\+6</);
const mista = [...rozvrhni(uzly, otevritGenerace(uzly, 99)).pozice.values()];
for (const a of mista) for (const b of mista) if (a !== b && a.x === b.x) assert.ok(Math.abs(a.y - b.y) > 46);
console.log('OK strom předků');
"""
node = shutil.which("node")
if not node:
    sys.exit("Chybí Node – test stromu nejde spustit.")
sys.exit(subprocess.run([node, "--input-type=module", "-e", JS], env={**os.environ, "LIB": LIB}).returncode)
