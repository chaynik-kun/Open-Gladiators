const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const {createHash} = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname, '../src/vscripts/og/catalog.ts'), 'utf8');
const catalog = {};
new Function('exports', ts.transpile(source, {target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS}))(catalog);
const {cards, rules, heroes, stockSpells, schools, shopWeights, validateCatalog} = catalog;
const fields = 'id tags maxLevel school rarity kind effect price value cooldown mana range'.split(' ');
const baseline = [rules, schools, heroes, stockSpells, cards.map(c => fields.map(k => c[k]))];
const digest = createHash('sha256').update(JSON.stringify(baseline)).digest('hex');
assert.equal(digest, '6fb76c3d315d1e4d159e7f9c8f57b73d32fdd4ceebe29c9d895794bcd0c8c7a1');
assert.deepEqual(shopWeights, {stages: [
    {round: 1, rarity: [80,17,3]}, {round: 6, rarity: [65,27,8]}, {round: 12, rarity: [50,35,15]},
], affinity: 2});
for (const c of cards) {
    assert.equal(c.scalePerRank, 0.45);
    assert.deepEqual(c.effects, [c.effect]);
    assert.equal(c.copies, 12);
    assert.equal(c.weight, 1);
    assert.equal(c.availability.shop, true);
    assert.equal(c.metadata.source, c.effect === 'native' ? 'DOTA_BASE' : 'PROJECT');
    assert.match(c.icon, /^[a-z][a-z0-9_]+$/);
}

for (const language of ['english', 'russian']) {
    const file = path.join(__dirname, `../game/resource/addon_${language}.txt`);
    const text = fs.readFileSync(file, 'utf8');
    const tokens = new Map(Array.from(text.matchAll(/^\s*"(og_\w+)"\s+"((?:\\.|[^"\\])*)"/gm), m => [m[1], m[2].trim()]));
    for (const c of cards) {
        assert.equal(c.nameToken, `og_${c.id}`);
        assert.equal(c.descriptionToken, c.effect === 'native' ? `og_${c.id}_effect` : `og_${c.effect}`);
        for (const key of [c.nameToken, c.descriptionToken]) assert.ok(tokens.get(key), `${language}: ${key}`);
    }
}
const first = cards[0];
assert.equal(validateCatalog([first]), true);
assert.equal(validateCatalog([]), false);
assert.equal(validateCatalog([first, first]), false);
assert.equal(validateCatalog([{...first, effects: [first.effect, 'guard'], weight: 2, copies: 4}]), true);
for (const bad of [
    {copies: 0}, {copies: 1.5}, {weight: Infinity}, {weight: 0}, {scalePerRank: -1}, {scalePerRank: NaN},
    {price: 9}, {rarity: 4}, {maxLevel: 0}, {cooldown: -1}, {mana: NaN}, {value: Infinity}, {range: -1},
    {kind: 'unknown'}, {id: 'bad key'}, {effects: []}, {effects: ['guard']}, {effects: ['strike','unknown']},
    {effects: ['strike','strike']}, {effects: ['strike','native']}, {tags: undefined}, {tags: ['ember','bad']},
    {icon: 'missing'}, {metadata: {}}, {availability: {shop: 1}}, {nameToken: 'og_other'}, {descriptionToken: ''},
]) assert.equal(validateCatalog([{...first, ...bad}]), false, JSON.stringify(bad));
const native = catalog.card('sven_storm_bolt');
for (const bad of [{maxLevel: 5}, {kind: 'item'}, {rarity: 1, price: 100}, {school: 'ember', tags: ['ember']}]) {
    assert.equal(validateCatalog([{...native, ...bad}]), false);
}
for (const [obj, field, invalid] of [
    [stockSpells.sven_storm_bolt, 'owner', 'axe'], [stockSpells.sven_storm_bolt, 'mode', 'bad'],
    [stockSpells.razor_plasma_field, 'fallbackRadius', 0], [stockSpells, native.id, undefined],
    [shopWeights.stages[1], 'round', 1], [shopWeights.stages[0], 'rarity', [10,10,10]], [shopWeights, 'affinity', 0],
]) {
    const old = obj[field];
    obj[field] = invalid;
    assert.equal(validateCatalog(), false, field);
    obj[field] = old;
}
assert.ok(validateCatalog());
console.log(`Catalog OK (${cards.length} cards, EN/RU)`);
