const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { runInNewContext } = require('node:vm');
const panels = new Map();
const byId = id => {
    if (!panels.has(id)) panels.set(id, { children: [], events: {}, text: '', AddClass() {}, SetImage(path) { this.image = path; }, RemoveAndDeleteChildren() { this.children = []; }, SetPanelEvent(event, fn) { this.events[event] = fn; } });
    return panels.get(id);
};
const subscriptions = new Map();
const sent = [];
const hiddenUi = [];
const cameraDistances = [];
let tableListener;
const $ = Object.assign(byId, { Msg(){}, Localize: token => token === '#DOTA_Tooltip_ability_sven_storm_bolt' ? 'Storm Hammer' : token, CreatePanel: (kind, parent, id) => {const panel = byId(id || Symbol(kind)); parent.children.push(panel);return panel;}, Schedule(){}});
runInNewContext(readFileSync('content/panorama/scripts/custom_game/hud.js','utf8'), {
    $, Game:{GetGameTime:()=>100}, GameEvents:{Subscribe:(name,fn)=>subscriptions.set(name,fn),SendCustomGameEventToServer:(name,data)=>sent.push({name,data})},
    CustomNetTables:{GetTableValue:()=>null,SubscribeNetTableListener:(_,fn)=>{tableListener=fn;}},
    GameUI:{SetCameraDistance:distance=>cameraDistances.push(distance),SetCameraPitchMin(){},SetCameraPitchMax(){},SetCameraLookAtPositionHeightOffset(){},SetDefaultUIEnabled:(element, visible)=>{assert.equal(typeof element,'number');if (!visible) hiddenUi.push(element);}},
    DotaDefaultUIElement_t:{DOTA_DEFAULT_UI_TOP_BAR:29,DOTA_DEFAULT_UI_ACTION_PANEL:3,DOTA_DEFAULT_UI_ACTION_MINIMAP:4,DOTA_DEFAULT_UI_INVENTORY_PANEL:5,DOTA_DEFAULT_UI_INVENTORY_GOLD:11,DOTA_DEFAULT_UI_INVENTORY_SHOP:6,DOTA_DEFAULT_UI_INVENTORY_QUICKBUY:8,DOTA_DEFAULT_UI_QUICK_STATS:25}
});
assert.ok(hiddenUi.includes(29) && hiddenUi.includes(11), 'replaced native scoreboard and gold do not compete with custom HUD');
assert.equal(sent[0].name, 'og_sync');
tableListener('og_match','state',{phase:'prepare',round:2,ends:120,winner:-1,players:{1:{id:0,hero:'axe',hp:40,wins:1,losses:0,bot:0,connected:1}}});
subscriptions.get('og_private')({id:0,hero:'axe',gold:10,seq:4,rev:8,altar:'',offers:{3:{key:'gale',price:5,rarity:2,school:'storm',kind:'skill',effect:'interrupt',value:55,cooldown:7,mana:35,range:610}},build:{},accepted:1});
assert.equal(byId('#OgOffers').children.length,1);
byId('#OgOffers').children[0].events.onactivate();
assert.deepEqual(JSON.parse(JSON.stringify(sent[1])),{name:'og_command',data:{kind:'buy',seq:5,slot:3,rev:8}});
assert.equal(byId('#OgGold').text.includes('10'),true);
const currentOffer = byId('#OgOffers').children[0];
assert.ok(currentOffer.children.some(node=>node.text === '5 Gold'), 'card price must have its own label');
assert.equal(byId('#OgRound').text,'Round 2');
assert.equal(byId('#OgPrompt').text,'Shop Prompt','the player gets a phase-specific action cue');
assert.equal(byId('#OgPlayers').children[0].children.some(node=>node.text === '40'),true,'roster shows HP in a separate badge');
tableListener('og_match','state',{phase:'prepare',round:2,ends:120,winner:-1,players:{1:{id:0,hero:'axe',hp:40,wins:1,losses:0,bot:0,connected:1}}});
assert.equal(byId('#OgOffers').children[0],currentOffer,'unchanged public snapshot must retain the focused shop button');
const reconnectSnapshot = {id:0,hero:'axe',gold:10,seq:4,rev:8,altar:'',offers:{3:{key:'gale',price:5,rarity:2,school:'storm',kind:'skill',effect:'interrupt',value:55,cooldown:7,mana:35,range:610}},build:{},accepted:1};
subscriptions.get('og_private')(reconnectSnapshot);
assert.equal(byId('#OgOffers').children[0],currentOffer,'unchanged periodic snapshot must retain the focused shop button');
subscriptions.get('og_private')({...reconnectSnapshot,seq:5,rev:9,gold:5,offers:{}});
assert.equal(byId('#OgOffers').children.length,0);
assert.match(byId('#OgGold').text, /5/);
const hammer = {key:'sven_storm_bolt',price:5,rarity:2,school:'stone',kind:'skill',effect:'native',value:0,cooldown:0,mana:0,range:0};
subscriptions.get('og_private')({...reconnectSnapshot,seq:5,rev:10,offers:{2:hammer},build:{sven_storm_bolt:1}});
const nativeCard = byId('#OgOffers').children[0];
assert.ok(nativeCard.children.some(node=>node.text === 'Storm Hammer'));
assert.ok(nativeCard.children.some(node=>node.image === 'file://{images}/spellicons/sven_storm_bolt.png'));
assert.ok(nativeCard.children.some(node=>node.text === 'Level 1'));
assert.ok(nativeCard.children.every(node=>node.text !== 'Native 0'));
const preparationDistance=cameraDistances.at(-1);
assert.ok(preparationDistance < 1000,'preparation uses a close camera');
tableListener('og_match','state',{phase:'battle',round:2,ends:120,winner:-1,players:{}});
assert.ok(cameraDistances.at(-1)>preparationDistance && cameraDistances.at(-1)<1200,'battle frames both fighters without returning to the default zoom');
console.log('PASS: Panorama preserves sparse slots, uses server revisions, retains identical views and reflects confirmed purchases');
