const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname,name),'utf8').trim();
const ts=require('../../addon/node_modules/typescript');
const modules=new Map();
function load(name) {
  if (modules.has(name)) return modules.get(name);
  const source=read('../../addon/src/vscripts/og/'+name+'.ts');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}});
  const result={};
  modules.set(name,result);
  new Function('exports','require',outputText)(result,load);
  return result;
}
const {gear,artifacts,profiles}=load('./loot');
const {heroes,rules}=load('./catalog');
const {directions}=load('./rune_cards');
const {craftTriggers,craftOps,craft}=load('./p5');
const {schedule,potentialLoss}=load('./schedule');
const recipes={};
for (const t of craftTriggers) for (const op of craftOps) {
  const key=t+'_'+op;
  const recipe=craft(key);
  if (recipe) recipes[key]=recipe;
}
const losses=Array.from({length:101},(_,round)=>potentialLoss(round));
const crests=Object.fromEntries([...new Set(heroes.map(h=>h.school))].map(k=>[k,read('../../addon/content/panorama/images/custom_game/'+k+'.svg')]));
const labels=Object.fromEntries([['ru','russian'],['en','english']].map(([key,lang])=>[key,Object.fromEntries(
  [...read('../../addon/game/resource/addon_'+lang+'.txt').matchAll(/"og_direction_(\w+)"\s+"([^"]+)"/g)].map(([,id,title])=>[id,title])
)]));
const data={crests,heroes,gear,artifacts,profiles,recipes,craftTriggers,craftOps,schedule,losses,rules,directions,labels,temple:read('temple.svg')};
const json=JSON.stringify(data,(key,value)=>key==='runes'?undefined:value).replace(/</g,'\\u003c');
console.log(`Preview: ${heroes.length} profiles, ${gear.length} gear, ${artifacts.length} artifacts, ${Object.keys(recipes).length} recipes`);
fs.writeFileSync(path.join(__dirname,'index.html'),`<!doctype html>
<html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Open Gladiators · Offline HUD</title>
<style>${read('ui-preview.css')}</style>
<main id="preview"></main>
<script>globalThis.ogData=${json};</script>
<script>${read('ui-preview.js')}</script>
<script>OpenGladiatorsUiPreview.mount(document.getElementById('preview'));</script>
</html>\n`);