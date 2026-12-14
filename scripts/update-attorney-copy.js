// One-off: swap the attorney name and neutralize gendered wording.
//   node scripts/update-attorney-copy.js files [--dry]   -> rewrites seed/default copy in the repo
//   node scripts/update-attorney-copy.js db    [--dry]   -> rewrites content already stored in the database
const fs = require('fs');
const path = require('path');

const RULES = [
  [/Latoya Renae Stephenson, Esq\./g, 'Crespo Abraham, Esq.'],
  [/Latoya Renae Stephenson/g, 'Crespo Abraham'],
  // sentences whose later verbs need a singular subject keep "the attorney"
  [/If she accepts your matter, she helps/g, 'If the attorney accepts your matter, the attorney helps'],
  [/\bshe confirms\b/g, 'the attorney confirms'],
  [/if she accepts the matter/g, 'if the attorney accepts the matter'],
  [/for matters she accepts files/g, 'for matters the attorney accepts files'],
  [/for matters (?:she|the attorney) accepts and follows/g, 'for accepted matters and follows'],
  // everywhere else: singular "they"
  [/\b(matters|appeals) she accepts\b/g, '$1 they accept'],
  [/(?<!For )\b(matters|appeals) the attorney accepts\b(?! files)/g, '$1 they accept'],
  [/\bshe accepts\b/g, 'the attorney accepts'],
  [/Conozca a nuestra abogada/g, 'Conozca a nuestro(a) abogado(a)'],
  [/Nuestra abogada/g, 'Nuestro(a) abogado(a)'],
  [/una abogada con licencia/g, 'un(a) abogado(a) con licencia'],
  [/para los casos que ella acepta/g, 'para los casos que el abogado(a) acepta'],
  [/Attorney at her desk/g, 'Attorney at a desk'],
];
const apply = (s) => RULES.reduce((t, [re, to]) => t.replace(re, to), s);

const [mode, flag] = process.argv.slice(2);
const dry = flag === '--dry';

if (mode === 'files') {
  const root = path.join(__dirname, '..');
  let total = 0;
  for (const f of ['scripts/seed-data.js', 'src/content.js', 'src/lib/i18n.js', 'scripts/smoke-test.js']) {
    const p = path.join(root, f), before = fs.readFileSync(p, 'utf8'), after = apply(before);
    const n = RULES.reduce((c, [re]) => c + (before.match(re) || []).length, 0);
    total += n;
    console.log(`${f}: ${n} replacement(s)`);
    if (!dry && after !== before) fs.writeFileSync(p, after);
  }
  console.log(`${dry ? 'would change' : 'changed'} ${total} place(s) in files`);
} else if (mode === 'db') {
  const db = require('../src/db');
  const targets = {
    settings: { pk: 'key', cols: ['value'] },
    nav_items: { pk: 'id', cols: ['label', 'label_es'] },
    services: { pk: 'id', cols: ['title', 'summary', 'body', 'who_for', 'what_to_expect', 'what_to_bring', 'meta_title', 'meta_description'] },
    pages: { pk: 'id', cols: ['title', 'eyebrow', 'body', 'excerpt', 'meta_title', 'meta_description'] },
    posts: { pk: 'id', cols: ['title', 'body', 'excerpt', 'meta_title', 'meta_description'] },
    faqs: { pk: 'id', cols: ['question', 'answer'] },
  };
  let total = 0;
  db.transaction(() => {
    for (const [table, { pk, cols }] of Object.entries(targets)) {
      let changed = 0;
      for (const row of db.prepare(`SELECT ${pk}, ${cols.join(', ')} FROM ${table}`).all()) {
        const sets = cols.filter((c) => typeof row[c] === 'string' && apply(row[c]) !== row[c]);
        if (!sets.length) continue;
        changed += 1;
        if (!dry) db.prepare(`UPDATE ${table} SET ${sets.map((c) => `${c}=?`).join(', ')} WHERE ${pk}=?`).run(...sets.map((c) => apply(row[c])), row[pk]);
      }
      console.log(`${table}: ${changed} row(s)`);
      total += changed;
    }
  })();
  console.log(`${dry ? 'would update' : 'updated'} ${total} row(s) in the database`);
} else {
  console.error('usage: node scripts/update-attorney-copy.js files|db [--dry]');
  process.exit(1);
}
