let ogState: OgPublic | undefined;
let ogPrivate: OgPrivate | undefined;
let ogCatalogue: OgCatalogue | undefined;
let ogHistory: OgHistory | undefined;
let ogSequence = 0;
let ogPending: OgCommand | undefined;
let ogSyncing=false;
let ogError='';
let ogShopSignature='';
function ogSync(): void {
    if (ogSyncing) return;
    ogSyncing=true;
    GameEvents.SendCustomGameEventToServer('og_sync',{});
    $.Schedule(2,()=>{
        if (ogSyncing) { ogSyncing=false; ogSync(); }
    });
}
let ogShowHistory = false;
let ogFilter = 'all';
let ogCameraDistance = 0;

function ogText(key: string): string {
    const token = '#og_' + key;
    const value = $.Localize(token);
    if (value !== token) return value;
    return key.replace(/_/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
}
function ogLabel(id: string,text: string): void { ($(id) as LabelPanel).text = text; }
function ogChild(parent: Panel,text: string, style?: string): LabelPanel {
    const node = $.CreatePanel('Label',parent,'');
    node.text = text;
    if (style) node.AddClass(style);
    return node;
}
function ogButton(parent: Panel,text: string,action: () => void,style?: string): Panel {
    const button = $.CreatePanel('Button',parent,'');
    button.AddClass('OgButton');
    if (style) button.AddClass(style);
    ogChild(button,text);
    button.SetPanelEvent('onactivate',action);
    return button;
}
function ogSend(kind: OgKind,key?: string,slot?: number): void {
    if (!ogPrivate || ogPending || ogSyncing) return;
    const payload: OgCommand = {kind,seq:++ogSequence};
    if (key !== undefined) payload.key = key;
    if (slot !== undefined) payload.slot = slot;
    if (kind !== 'pick' && kind !== 'altar') payload.rev = ogPrivate.rev;
    ogPending=payload;
    ogError='';
    ogLabel('#OgStatus',ogText('pending'));
    GameEvents.SendCustomGameEventToServer('og_command',payload);
    $.Schedule(2,()=>{ if (ogPending === payload) ogSync(); });
}
function ogChoice(parent: Panel,g: OgGladiator): void {
    const name=ogText(g.id);
    const choice=ogButton(parent,name,()=>ogSend('pick',g.id),'OgChoice');
    choice.AddClass(`school-${g.school}`);
    if (ogPrivate?.hero === g.id) choice.AddClass('OgSelected');
    ogPortrait(choice,g.id,'OgCardIcon');
    ogChild(choice,`${g.hp} HP · ${g.attack} DMG`,'OgCardMeta');
}
const ogSchools = ['ember','tide','storm','stone'];
const ogIcons: Record<string,string> = {ember:'lina_dragon_slave',tide:'morphling_waveform',storm:'razor_plasma_field',stone:'tiny_avalanche'};
function ogImage(parent: Panel,path: string,style: string): void {
    const image = $.CreatePanel('Image',parent,'');
    image.AddClass(style);
    image.SetImage(`file://{images}/${path}.png`);
}
function ogPortrait(parent: Panel,hero: string,style: string): void {
    if (/^[a-z_]+$/.test(hero)) ogImage(parent,`heroes/icons/npc_dota_hero_${hero}`,style);
}
function ogCardName(c: Pick<OgCard,'key' | 'effect'>): string {
    if (c.effect === 'native') {
        const token = '#DOTA_Tooltip_ability_'+c.key;
        const localized = $.Localize(token);
        if (localized !== token) return localized;
    }
    return ogText(c.key);
}
function ogCard(parent: Panel,c: OgCard,slot: number,level: number): void {
    const card = $.CreatePanel('Button',parent,'');
    card.AddClass('OgCard');
    card.AddClass(`rarity-${c.rarity}`);
    card.AddClass(`school-${c.school}`);
    const icon=c.effect === 'native' ? c.key : ogIcons[c.school];
    if (icon) ogImage(card,`spellicons/${icon}`,'OgCardIcon');
    ogChild(card,ogCardName(c),'OgCardName');
    const tags=Object.keys(c.tags).map(i=>ogText(c.tags[Number(i)])).join(' / ');
    ogChild(card,`${tags} · ${ogText('rarity_'+c.rarity)}`,'OgCardMeta');
    ogChild(card,c.effect === 'native' ? ogText(c.key+'_effect') : `${ogText(c.effect)} ${c.value}` + (c.cooldown ? ` · ${c.mana} MP · ${c.cooldown}s` : ''),'OgCardDetail');
    ogChild(card,`${ogText('level')} ${level}/${c.maxLevel}`,'OgCardMeta');
    ogChild(card,`${c.price} ${ogText('gold')}`,'OgPrice');
    card.SetPanelEvent('onmouseover',()=>{
        const detail=c.effect==='native' ? ogText(c.key+'_effect') : `${ogText(c.effect)} ${c.value} · ${ogText('range')} ${c.range} · ${c.mana} MP · ${c.cooldown}s`;
        ogLabel('#OgTooltip',`${ogCardName(c)} · ${tags} · ${detail} · ${ogText('level')} ${level} → ${Math.min(level+1,c.maxLevel)}`);
    });
    card.SetPanelEvent('onmouseout',()=>ogLabel('#OgTooltip',''));
    card.SetPanelEvent('onactivate',()=>ogSend('buy',undefined,slot));
}
function ogRender(): void {
    const state=ogState;
    const self=ogPrivate;
    const phase=state?.phase ?? 'lobby';
    const distance = phase === 'battle' ? 1075 : phase === 'selection' || phase === 'prepare' ? 870 : 1200;
    if (ogCameraDistance !== distance) {
        GameUI.SetCameraDistance(distance);
        GameUI.SetCameraPitchMin(58);
        GameUI.SetCameraPitchMax(58);
        GameUI.SetCameraLookAtPositionHeightOffset(96);
        ogCameraDistance = distance;
    }
    const round=state?.round ?? 0;
    ogLabel('#OgPhase',ogText(phase));
    ogLabel('#OgRound',round ? `${ogText('round')} ${round}` : 'Open Gladiators');
    ogLabel('#OgGold',`${ogText('gold')}: ${self?.gold ?? '—'} · ${ogText('bank')} +${self?.bank ?? '—'}`);
    ogLabel('#OgIdentity', self?.hero ? `${ogText(self.hero)} · ${ogText('level')} ${self.progression.gladiatorLevel}` : ogText('no_pick'));
    const offers=$('#OgOffers');
    const actions=$('#OgActions');
    const build=$('#OgBuild');
    const list=$('#OgPlayers');
    const history=$('#OgHistory');
    const schools=$('#OgSchools');
    const portrait=$('#OgPortrait');
    [build,list,history,schools,portrait].forEach(node=>node.RemoveAndDeleteChildren());
    if (self?.hero) ogPortrait(portrait,self.hero,'OgSelfPortrait');
    const players = state?.players ?? {};
    const seat = self ? players[self.id+1] : undefined;
    const foe=seat?.opponent ?? -2;
    ogLabel('#OgPrompt',phase==='battle' && foe>=-1 ? `${ogText('opponent')} · ${ogName(foe)}` : phase === 'selection' ? ogText(self?.hero ? 'picked_prompt' : 'pick_prompt') :
        phase === 'prepare' && seat && seat.hp > 0 ? ogText('shop_prompt') + (self?.locked ? ` · ${ogText('locked')}` : '') : '');
    if (phase!=='battle') ogLabel('#OgFight','');
    ogLabel('#OgStatus',phase === 'finished' ? `${ogText('winner')}: ${ogName(state?.winner ?? -1)} · ${ogText('place')} ${seat?.rank ?? '—'}` : seat && seat.hp <= 0 ? ogText('eliminated') : ogPending ? ogText('pending') : ogError);
    const ledger=$('#OgLedger');
    ledger.RemoveAndDeleteChildren();
    if (self && (phase==='finished' || ogShowHistory)) {
        ogChild(ledger,ogText('ledger'),'OgHeading');
        Object.keys(self.ledger ?? {}).reverse().forEach(i=>{
            const entry=self.ledger[Number(i)];
            ogChild(ledger,`${entry.round} · ${ogText(entry.source)} ${entry.delta>0?'+':''}${entry.delta}`);
        });
    }
    const signature=JSON.stringify([phase,seat && seat.hp>0,ogFilter,self?.hero,self?.offers,self?.build,self?.locked,self?.reroll,ogCatalogue]);
    if (signature!==ogShopSignature) {
        ogShopSignature=signature;
        offers.RemoveAndDeleteChildren();
        actions.RemoveAndDeleteChildren();
        ogLabel('#OgTooltip','');
        if (phase === 'selection' && self && ogCatalogue) {
            Object.keys(ogCatalogue.heroes).forEach(i=>ogChoice(offers,ogCatalogue!.heroes[Number(i)]));
        }
        if (phase === 'prepare' && self && seat && seat.hp > 0) {
            for (const [id,label] of [['all','all'],['skill','skills'],['item','items'],['artifact','artifacts']]) {
                ogButton(actions,ogText(label),()=>{ogFilter=id;ogRender();});
            }
            const toggle=self.locked ? 'unlock' : 'lock';
            ogButton(actions,ogText(toggle),()=>ogSend(toggle));
            if (!self.locked) ogButton(actions,`${ogText('reroll')} · ${self.reroll}`,()=>ogSend('reroll'));
            for (let slot=1;slot<=self.slots;slot++) {
                const c=self.offers?.[slot];
                if (c && (ogFilter === 'all' || c.kind === ogFilter)) ogCard(offers,c,slot,self.build?.[c.key] ?? 0);
            }
        }
    }
    for (const school of ogSchools) {
        const active=state?.active?.[school] === 1;
        const selectable = active && self && !self.altar && phase === 'prepare' && seat && seat.hp > 0;
        const row = $.CreatePanel(selectable ? 'Button' : 'Panel',schools,'');
        row.AddClass('OgSchool');
        if (selectable) row.SetPanelEvent('onactivate',()=>ogSend('altar',school));
        row.AddClass(`school-${school}`);
        if (self?.altar === school) row.AddClass('OgSelected');
        ogImage(row,`spellicons/${ogIcons[school]}`,'OgSchoolIcon');
        const info=$.CreatePanel('Panel',row,'');
        info.AddClass('OgColumn');
        if (!active) row.AddClass('OgDim');
        const status=active ? 'active' : 'school_blocked';
        ogChild(info,`${ogText(school)} · ${ogText(status)}`,'OgSchoolName');
        const p=self?.progression;
        if (active && p) {
            const next=p.next?.[school] ?? ogText('max');
            ogChild(info,`${p.levels[school]} / ${next} · ${ogText('bonus')} +${p.bonuses[school]} · ${ogText('rarity_'+p.rarities[school])}`,'OgSchoolCount');
        }
    }
    Object.keys(self?.build ?? {}).forEach(key=>{
        const rank=self!.build[key];
        const c=self?.owned?.[key];
        const label=`${c ? ogCardName(c) : ogText(key)} · ${ogText('level')} ${rank}/${c?.maxLevel ?? "—"}`;
        if (phase === 'prepare' && seat && seat.hp > 0) ogButton(build,`${label}  /  ${ogText('sell')} ${c ? c.sell : ''}`,()=>ogSend('sell',key));
        else ogChild(build,label);
    });
    Object.keys(players).sort((a,b)=>players[Number(a)].rank-players[Number(b)].rank).forEach(i=>{
        const p=players[Number(i)];
        const name = p.hero ? ogText(p.hero) : `#${p.id+1}`;
        const row=$.CreatePanel('Panel',list,'');
        row.AddClass('OgPlayer');
        if (self?.id === p.id) row.AddClass('OgSelected');
        if (p.hp <= 0) row.AddClass('OgDim');
        const avatar=$.CreatePanel('Panel',row,'');
        avatar.AddClass('OgAvatar');
        if (p.hero) ogPortrait(avatar,p.hero,'OgRowPortrait');
        else ogChild(avatar,`${p.id+1}`,'OgSeat');
        const info=$.CreatePanel('Panel',row,'');
        info.AddClass('OgPlayerInfo');
        ogChild(info,`${p.rank}. ${name}`,'OgPlayerName');
        if (p.id===foe) row.AddClass('OgOpponent');
        const status=p.hp <= 0 ? ogText('eliminated') : p.bot === 1 ? ogText(p.strategy || 'bot') : p.connected === 0 ? ogText('offline') : '';
        ogChild(info,`${p.wins}–${p.losses}${status ? ` · ${status}` : ''}`,'OgPlayerMeta');
        ogChild(row,`${p.hp}`,'OgHealth');
    });
    if (ogShowHistory) {
        Object.keys(ogHistory?.rounds ?? {}).reverse().slice(0,8).forEach(i=>{
            const r=ogHistory!.rounds[Number(i)];
            ogChild(history,`${r.round}  ${ogName(r.a)} / ${ogName(r.b)}  →  ${ogName(r.winner)}`);
        });
    }
}
function ogName(id: number): string {
    if (id === -2) return ogText('draw');
    if (id < 0) return ogText('neutral');
    const name=ogState?.players?.[id+1]?.hero;
    return name ? `${id+1} ${ogText(name)}` : `#${id+1}`;
}
function OgToggleHistory(): void { ogShowHistory=!ogShowHistory;ogRender(); }
function ogClock(): void {
    const remaining = Math.max(0,Math.ceil((ogState?.ends ?? 0)-Game.GetGameTime()));
    ogLabel('#OgClock',remaining > 0 ? `${remaining}s` : '');
    $.Schedule(0.25,ogClock);
}

const initial = CustomNetTables.GetTableValue('og_match','state');
const initialCatalogue = CustomNetTables.GetTableValue('og_match','catalogue');
const initialHistory = CustomNetTables.GetTableValue('og_match','history');
ogState = initial ?? undefined;
ogCatalogue = initialCatalogue ?? undefined;
ogHistory = initialHistory ?? undefined;
CustomNetTables.SubscribeNetTableListener('og_match',(_,key,value)=>{
    const previous = key === 'state' ? ogState : key === 'catalogue' ? ogCatalogue : ogHistory;
    if (JSON.stringify(value) === JSON.stringify(previous)) return;
    if (key === 'state') {
        const next=value as OgPublic;
        if (next.phase!==ogState?.phase) ogError='';
        ogState=next;
    }
    else if (key === 'catalogue') ogCatalogue=value as OgCatalogue;
    else if (key === 'history') ogHistory=value as OgHistory;
    else return;
    ogRender();
});
function ogConfirm(next:OgPrivate,full:boolean): void {
    if (ogPrivate && next.version<=ogPrivate.version) return;
    ogPrivate=next;
    ogSequence=Math.max(ogSequence,next.seq);
    if (full && ogSyncing || ogPending && next.seq>=ogPending.seq) ogPending=undefined;
    if (full) ogSyncing=false;
    ogRender();
}
GameEvents.Subscribe('og_private',data=>ogConfirm(data as OgPrivate,true));
GameEvents.Subscribe('og_delta',data=>{
    const {version,base,seq,rev,changes}=data as OgDelta;
    if (ogPrivate && version<=ogPrivate.version) return;
    if (!ogPrivate || base!==ogPrivate.version || version!==base+1) { ogSync(); return; }
    ogConfirm({...ogPrivate,...changes,version,seq,rev},false);
});
GameEvents.Subscribe('og_result',data=>{
    if (!ogPending || data.kind!==ogPending.kind || data.requestSeq!==ogPending.seq) return;
    if (data.code==='ok') return;
    ogPending=undefined;
    ogError=ogText('error_'+data.code);
    if (data.seq!==ogPrivate?.seq || data.rev!==ogPrivate?.rev) ogSync();
    ogRender();
});
GameEvents.Subscribe('og_live',data=>{
    if (ogState?.phase!=='battle' || ogState.round!==data.round) return;
    const fighters=(data as OgLive).fighters ?? {};
    ogLabel('#OgFight',Object.keys(fighters).map(key=>{
        const f=fighters[Number(key)];
        const effects=Object.keys(f.effects ?? {}).map(i=>ogText(f.effects[Number(i)])).join(', ');
        return `${ogName(Number(key)-1)} · ${f.hp}/${f.maxHp} HP · ${ogText('shield')} ${f.shield} · ${ogText('dealt')} ${Math.round(f.damage)} · ${ogText('taken')} ${Math.round(f.taken)} · ${ogText('healing')} ${Math.round(f.healing)} · ${ogText('absorbed')} ${Math.round(f.absorbed)} · ${ogText('procs')} ${f.procs} ${effects}`;
    }).join('\n'));
});
ogSync();
for (const part of [DotaDefaultUIElement_t.DOTA_DEFAULT_UI_TOP_BAR,
    DotaDefaultUIElement_t.DOTA_DEFAULT_UI_ACTION_PANEL,
    DotaDefaultUIElement_t.DOTA_DEFAULT_UI_ACTION_MINIMAP,
    DotaDefaultUIElement_t.DOTA_DEFAULT_UI_INVENTORY_PANEL,
    DotaDefaultUIElement_t.DOTA_DEFAULT_UI_INVENTORY_SHOP,
    DotaDefaultUIElement_t.DOTA_DEFAULT_UI_INVENTORY_QUICKBUY,
    DotaDefaultUIElement_t.DOTA_DEFAULT_UI_QUICK_STATS,
    DotaDefaultUIElement_t.DOTA_DEFAULT_UI_INVENTORY_GOLD]) {
    GameUI.SetDefaultUIEnabled(part,false);
}
ogRender();
ogClock();
