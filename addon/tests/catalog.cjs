const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const {createHash} = require('node:crypto');
require.extensions['.ts'] = (module, filename) => {
    module._compile(ts.transpile(fs.readFileSync(filename, 'utf8'), {
        target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS,
    }), filename);
};
const catalog = require('../src/vscripts/og/catalog.ts');
const {operations, triggers} = require('../src/vscripts/og/p5.ts');
const {cards, rules, heroes, stockSpells, schools, shopWeights, validateCatalog} = catalog;
assert.equal(cards.length, 150);
const fields = 'id tags maxLevel school rarity kind effect price value cooldown mana range'.split(' ');
const baseline = [rules, schools, heroes.slice(0, 12), stockSpells, cards.slice(0, 36).map(c => fields.map(k => c[k]))];
const digest = createHash('sha256').update(JSON.stringify(baseline)).digest('hex');
assert.equal(digest, '6fb76c3d315d1e4d159e7f9c8f57b73d32fdd4ceebe29c9d895794bcd0c8c7a1');
assert.deepEqual(shopWeights, {stages: [
    {round: 1, rarity: [80,17,3]}, {round: 6, rarity: [65,27,8]}, {round: 12, rarity: [50,35,15]},
], affinity: 2});
for (const c of cards) {
    assert.equal(catalog.card(c.id), c);
    assert.equal(c.scalePerRank, c.effect === 'rune' ? 0.15 : 0.45);
    assert.equal(validateCatalog([c]), true, c.id);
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
    const names = new Set();
    const descriptions = new Set();
    const script = language === 'english' ? /[A-Za-z]/ : /[А-Яа-яЁё]/;
    for (const c of cards) {
        assert.equal(c.nameToken, `og_${c.id}`);
        assert.equal(c.descriptionToken, ['native', 'rune'].includes(c.effect) ? `og_${c.id}_effect` : `og_${c.effect}`);
        for (const key of [c.nameToken, c.descriptionToken]) assert.ok(tokens.get(key), `${language}: ${key}`);
        if (c.effect !== 'rune') continue;
        for (const [key, seen] of [[c.nameToken, names], [c.descriptionToken, descriptions]]) {
            assert.equal(text.split(`"${key}"`).length, 2, key);
            const value = tokens.get(key);
            assert.match(value, script, key);
            assert(!seen.has(value), value);
            seen.add(value);
        }
        const values = tokens.get(c.descriptionToken).match(/\d+(?:[.,]\d+)?/g)?.map(s => Number(s.replace(',', '.'))) ?? [];
        for (const r of c.runes) {
            for (const [k, n] of Object.entries(r)) {
                if (typeof n !== 'number' || (k === 'amount' && ['freeze','stun','silence','dispel','purge'].includes(r.op))) continue;
                const percent = k === 'chance' || (k === 'amount' && n < 1);
                assert(values.includes(percent ? Math.round(n * 100) : n), `${language}: ${c.id} ${k}=${n}`);
            }
        }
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
const additions = cards.slice(36);
const signatures = new Map();
for (const c of additions) {
    assert.equal(c.effect, 'rune', c.id);
    assert(c.id.length <= 32 && c.runes.length > 0 && c.direction, c.id);
    const pairs = c.runes.map(r => `${r.trigger}:${r.op}`);
    assert.equal(new Set(pairs).size, pairs.length, c.id);
    const key = pairs.sort().join('|');
    assert(!signatures.has(key), `${c.id} duplicates ${signatures.get(key)}`);
    signatures.set(key, c.id);
    for (const r of c.runes) {
        assert(triggers.includes(r.trigger) && operations.includes(r.op), c.id);
        assert.equal(r.trigger === 'timer', r.interval !== undefined, c.id);
        for (const bad of [
            {op:'broken'}, {trigger:'broken'}, {amount:NaN}, {amount:0}, {amount:Infinity},
            {trigger:'timer', interval:undefined}, {trigger:'hurt', interval:2}, {cd:-1}, {duration:0},
            {every:1.5}, {stacks:0}, {limit:-1}, {chance:0}, {chance:1.1},
        ]) assert(!validateCatalog([{...c, runes:[{...r, ...bad}]}]), `${c.id} ${JSON.stringify(bad)}`);
    }
    for (const bad of [{runes:[]}, {runes:undefined}, {direction:'other'}, {descriptionToken:'og_rune'}]) {
        assert(!validateCatalog([{...c, ...bad}]), c.id);
    }
}
assert(!validateCatalog([{...first, runes:additions[0].runes}]));
assert(!validateCatalog([{...first, effects:['strike','rune']}]));
assert.equal(new Set(additions.map(c => c.direction)).size, 13);
for (const d of new Set(additions.map(c => c.direction))) {
    const group = additions.filter(c => c.direction === d);
    assert(group.length >= 8, d);
    assert(group.some(c => c.runes.some(r => r.stacks > 1)), d);
    assert(group.some(c => c.runes.some(r => ['purge','dispel','weaken','antiheal','silence','slow','reflect','stun'].includes(r.op))), d);
    assert.deepEqual([...new Set(group.map(c => c.rarity))].sort(), [1,2,3], d);
    assert(group.some(c => c.tags.length === 2 && c.runes.length > 1), d);
    assert(group.some(c => c.runes.some(r => !['start','timer'].includes(r.trigger))), d);
}
assert.deepEqual(new Set(additions.flatMap(c => c.runes.map(r => r.op))), new Set(operations));
for (const c of additions) {
    assert(c.runes.some(r => !['silence','stun','freeze','purge','dispel'].includes(r.op)), `${c.id}: no scalable effect`);
    for (const r of c.runes) {
        if (['poison','regen','shield','freeze','stun','silence','summon','illusion'].includes(r.op) || (r.op === 'rage' && r.duration !== undefined)) assert(r.duration > 0, c.id);
        if (['save','revive'].includes(r.op)) assert.equal(r.limit, 1, c.id);
        if (r.stacks) assert.notEqual(r.trigger, 'start', c.id);
    }
}
assert.ok(validateCatalog());
console.log(`Catalog OK (${cards.length} cards, EN/RU)`);
