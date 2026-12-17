const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const source = readFileSync(require.resolve('../../tools/ui-preview/ui-preview.js'), 'utf8');
const context = { globalThis: {}, console };
runInNewContext(source, context);
const preview = context.globalThis.OpenGladiatorsUiPreview;
assert.ok(preview, 'preview API is exported');
assert.deepEqual(Object.keys(preview.labels).sort(), ['en', 'ru']);
for (const locale of ['ru', 'en']) {
  const labels = preview.labels[locale];
  for (const required of ['title', 'note', 'sync', 'error', 'delay', 'offers', 'phases', 'phaseHelp']) {
    assert.ok(labels[required], `${locale} has ${required}`);
  }
  assert.equal(labels.offers.length, 3, `${locale} has three offers`);
  assert.deepEqual(Object.keys(labels.phases).sort(), ['battle', 'prepare', 'result', 'select']);
}
assert.match(preview.labels.ru.note, /не нативн/);
assert.match(preview.labels.en.note, /not native/);
assert.match(source, /1280×720/);
assert.match(source, /1920×1080/);
assert.match(source, /ultrawide/);
assert.match(source, /Progression|Прогрессия/);
assert.match(source, /error|ошибк/i);
assert.match(source, /delay|задержк/i);
preview.mount({ innerHTML: '', querySelectorAll() { return []; } });
assert.equal(preview.state.phase, 'prepare');
console.log('PASS: offline Phase 4 preview exposes RU/EN, phases, offers, progression, errors/delay and viewport controls');
