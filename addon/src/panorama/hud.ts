let ogState: OgPublic | undefined;
let ogPrivate: OgPrivate | undefined;
let ogCatalogue: OgCatalogue | undefined;
let ogHistory: OgHistory | undefined;
let ogSequence = 0;
let ogPending: OgCommand | undefined;
let ogSyncing=false;
let ogError='';
let ogShopSignature='';
let ogShopOpen=true;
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
let ogWatch:number | undefined;
let ogAnchor='';
let ogReceipt='';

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
    ogReceipt='';
    ogLabel('#OgStatus',ogText('pending'));
    GameEvents.SendCustomGameEventToServer('og_command',payload);
    $.Schedule(2,()=>{ if (ogPending === payload) ogSync(); });
}
const ogProfiles:Record<string,OgProfile>={};
const ogRewards:Record<string,OgReward>={};
const ogPages:Record<string,OgPage>={};
let ogBook='';
let ogInspect=0;
let ogPage=1;
let ogTrigger='';
let ogOperation='';
let ogLastChoice='';
let ogLastForge=0;
const ogRu=typeof $.Language==='function' && $.Language()==='russian';
function tr(en:string,ru:string):string { return ogRu ? ru : en; }
function ogValues<T>(obj?:OgList<T>):T[] { return Object.keys(obj ?? {}).map(i=>obj![Number(i)]); }
function ogHero(id:string):OgGladiator|undefined { return ogValues(ogCatalogue?.heroes).find(h=>h.id===id); }
function ogTitle(item:{ru:string;en:string}):string { return tr(item.en,item.ru); }
function ogHeroName(id:string):string {
    const profile=ogProfiles[id];
    return profile ? ogTitle(profile) : ogText(id);
}
function ogStatLine(g:OgGladiator):string {
    return `${ogText(g.school)} · ${g.hp} HP · ${tr('Attack','Атака')} ${g.attack} · ${tr('Speed','Скорость')} ${g.speed} · ${ogText('range')} ${g.range}`;
}
function ogDetail(item:OgReward):string { return `${ogTitle(item)}  ·  ${tr(item.descEn,item.descRu)}`; }
function ogKindName(kind:string):string {
    return kind==='gear' ? tr('Equipment','Снаряжение') : kind==='artifact' ? tr('Artifacts','Артефакты') : tr('Talent','Талант');
}
function ogWord(key:string):string {
    const words:Record<string,string>={crit:tr('Critical hit','Критический удар'),shield:tr('Shield','Щит'),dodge:tr('Dodge','Уклонение'),
        freeze:tr('Freeze','Заморозка'),rage:tr('Rage','Ярость'),attack:tr('Attack','Атака'),hurt:tr('Damage taken','Получение урона'),
        cast:tr('Spell cast','Заклинание'),heal:tr('Heal','Лечение'),poison:tr('Poison','Яд'),magical:tr('Magic damage','Магический урон')};
    return words[key] ?? ogText(key);
}
function ogRuneText(r:OgRune):string {
    const sec=tr('s','с');
    return `${ogWord(r.trigger)} → ${ogWord(r.op)} +${r.amount}` + (r.duration?` · ${r.duration}${sec}`:'') +
        (r.cd?` · ${tr('CD','КД')} ${r.cd}${sec}`:'') + (r.limit?` · ×${r.limit}`:'');
}
function ogReadPage(key:string, value:OgProfile|OgPage):void {
    if (key.startsWith('profile_')) {
        const profile=value as OgProfile;
        ogProfiles[key.slice(8)]=profile;
        for (const item of [profile.passive,profile.ultimate,...ogValues(profile.talents)]) ogRewards[item.id]=item;
    } else {
        ogPages[key]=value as OgPage;
        for (const item of ogValues(ogPages[key].entries)) ogRewards[item.id]=item;
    }
}
function ogReadCatalogue(c:OgCatalogue):void {
    ogCatalogue=c;
    for (const g of ogValues(c.heroes)) {
        const key=`profile_${g.id}` as const;
        const profile=CustomNetTables.GetTableValue('og_match',key);
        if (profile) ogReadPage(key,profile);
    }
    for (const kind of ['gear','artifact'] as const) {
        for (let i=1;i<=(c.pages?.[kind] ?? 0);i++) {
            const key=`${kind}_${i}` as const;
            const page=CustomNetTables.GetTableValue('og_match',key);
            if (page) ogReadPage(key,page);
        }
    }
}
function ogOpen(book:string):void { ogBook=book;ogPage=1;ogRender(); }
function ogLoadout(parent:Panel,id:string,kit:OgLoadout,expanded:boolean):void {
    const profile=ogProfiles[id];
    const g=ogHero(id);
    if (g) ogChild(parent,ogStatLine(g),'OgCardMeta');
    if (profile) {
        for (const [type,item] of [[tr('Passive','Пассивная'),profile.passive],[tr('Ultimate','Ультимейт'),profile.ultimate]] as const) {
            ogChild(parent,`${type} · ${expanded ? ogDetail(item) : ogTitle(item)}`,'OgTrait');
        }
    }
    for (const [kind,ids] of [['talent',kit.talents],['gear',kit.gear],['artifact',kit.artifacts]] as const) {
        const names=ogValues(ids).map(key=>ogRewards[key] ? ogTitle(ogRewards[key]) : ogText(key));
        const empty=kind==='talent' ? `${ogText('level')} ${ogCatalogue?.talentLevel ?? 2}` : '—';
        ogChild(parent,`${ogKindName(kind)} · ${names.join(' / ') || empty}`,'OgSlot');
        if (expanded) for (const key of ogValues(ids)) if (ogRewards[key]) ogChild(parent,ogDetail(ogRewards[key]),'OgEntry');
    }
    if (kit.custom) ogChild(parent,ogRuneText(kit.custom),'OgTrait');
}
function ogForge(body:Panel,c:OgCatalogue):void {
    const triggers=ogValues(c.triggers);
    if (!triggers.includes(ogTrigger)) ogTrigger=triggers[0];
    ogChild(body,tr('I   •   Trigger','I   •   Условие'),'OgHeading');
    for (const key of triggers) {
        const b=ogButton(body,ogWord(key),()=>{ogTrigger=key;ogOperation='';ogRender();});
        if (ogTrigger===key) b.AddClass('OgSelected');
    }
    ogChild(body,tr('II   •   Effect','II   •   Эффект'),'OgHeading');
    for (const key of ogValues(c.operations)) {
        const rune=c.recipes[`${ogTrigger}_${key}`];
        if (!rune) continue;
        const b=ogButton(body,`${ogWord(key)} +${rune.amount}`,()=>{ogOperation=key;ogRender();});
        if (ogOperation===key) b.AddClass('OgSelected');
    }
    const key=`${ogTrigger}_${ogOperation}`;
    const rune=c.recipes[key];
    if (rune) {
        ogChild(body,ogRuneText(rune),'OgHeading');
        ogButton(body,tr('Apply','Применить'),()=>ogSend('craft',key),'OgSelected');
    }
}
function ogBooks(self:OgPrivate|undefined,seat:OgPlayer|undefined,round:number,phase:string):void {
    const tools=$('#OgTools'),body=$('#OgBookBody'),nav=$('#OgBookNav'),profile=$('#OgProfile');
    for (const panel of [tools,body,nav,profile]) panel.RemoveAndDeleteChildren();
    const c=ogCatalogue;
    const prepare=self && seat && seat.hp>0 && phase==='prepare' && round===self.round;
    const choice=prepare ? self.choice : undefined;
    const signature=choice ? JSON.stringify([round,choice]) : '';
    const forge=prepare && c && round>=c.craftRound;
    if (ogBook==='forge' && !forge || ogBook==='choice' && !choice) ogBook='';
    if (forge && round===c.craftRound && ogLastForge!==round) { ogBook='forge';ogLastForge=round; }
    if (signature && signature!==ogLastChoice) ogBook='choice';
    ogLastChoice=signature;

    if (c) ogButton(tools,tr('Atlas','Атлас'),()=>ogOpen('gear'));
    if (phase==='finished') ogButton(tools,ogText('standings'),()=>ogOpen('standings'),'OgSelected');
    if (forge) ogButton(tools,tr('Forge','Кузница'),()=>ogOpen('forge'));
    if (self?.hero) {
        ogButton(profile,tr('View profile','Открыть профиль'),()=>{ogInspect=self.id;ogOpen('inspect');});
        ogLoadout(profile,self.hero,self,false);
    }
    $('#OgBook').visible=!!ogBook;
    $('#OgBook').SetHasClass('OgBookOpen',!!ogBook);
    if (!ogBook) return;
    ogButton(nav,tr('Close','Закрыть'),()=>ogOpen(''));
    if (ogBook==='standings') {
        ogChild(nav,ogText('standings'),'OgHeading');
        const results=ogValues(ogState?.players).sort((a,b)=>a.rank-b.rank);
        for (const p of results) {
            const name=p.name || ogHeroName(p.hero);
            const result=ogButton(body,`${p.rank}. ${name} · ${p.wins ?? 0}–${p.losses ?? 0}`,()=>{ogInspect=p.id;ogOpen('inspect');},'OgReward');
            ogPortrait(result,p.hero,'OgRowPortrait');
        }
    } else if (ogBook==='inspect') {
        const who=ogState?.players[ogInspect+1];
        if (!who) return;
        const kit=who.id===self?.id ? self : who;
        ogChild(nav,`${ogName(who.id)} · ${ogText('level')} ${who.level ?? '—'}`,'OgHeading');
        if (phase==='battle' && ogValues(ogState?.arenas).some(a=>a.a===who.id || a.b===who.id)) {
            ogButton(nav,ogText('watch_duel'),()=>{ogWatch=who.id;ogOpen('');});
        }
        ogLoadout(body,who.hero,kit,true);
        ogChild(body,tr('Cards','Карточки'),'OgHeading');
        for (const key of Object.keys(kit.build ?? {})) ogChild(body,`${ogText(key)} · ${kit.build[key]}`,'OgEntry');
    } else if (ogBook==='choice' && choice) {
        ogChild(nav,`${ogKindName(choice.kind)} · ${tr('Pick one before preparation ends','Выберите одно до конца подготовки')}`,'OgHeading');
        for (const key of ogValues(choice.options)) {
            const r=ogRewards[key];
            if (r) {
                const offer=ogButton(body,ogTitle(r),()=>ogSend(choice.kind,key),'OgReward');
                ogChild(offer,tr(r.descEn,r.descRu),'OgCardDetail');
            }
            else ogChild(body,ogText('pending'));
        }
    } else if (ogBook==='forge' && c) {
        ogChild(nav,tr('Forge a skill','Конструктор способности'),'OgHeading');
        ogForge(body,c);
    } else if (c && (ogBook==='gear'||ogBook==='artifact')) {
        for (const kind of ['gear','artifact']) ogButton(nav,ogKindName(kind),()=>ogOpen(kind),ogBook===kind?'OgSelected':undefined);
        const max=c.pages[ogBook];
        if (ogPage>1) ogButton(nav,'‹',()=>{ogPage--;ogRender();});
        ogChild(nav,`${ogPage} / ${max}`,'OgHeading');
        if (ogPage<max) ogButton(nav,'›',()=>{ogPage++;ogRender();});
        for (const item of ogValues(ogPages[`${ogBook}_${ogPage}`]?.entries)) {
            const entry=$.CreatePanel('Panel',body,'');
            entry.AddClass('OgEntry');
            ogChild(entry,ogTitle(item),'OgTrait');
            ogChild(entry,tr(item.descEn,item.descRu),'OgCardDetail');
        }
    }
}
function ogChoice(parent: Panel,g: OgGladiator): void {
    const name=ogHeroName(g.id);
    const choice=ogButton(parent,name,()=>ogSend('pick',g.id),'OgChoice');
    choice.AddClass(`school-${g.school}`);
    if (ogPrivate?.hero === g.id) choice.AddClass('OgSelected');
    ogPortrait(choice,g.id,'OgCardIcon');
    ogChild(choice,`${g.hp} HP · ${g.attack} DMG`,'OgCardMeta');
    choice.SetPanelEvent('onmouseover',()=>{
        const profile=ogProfiles[g.id];
        ogLabel('#OgTooltip',ogStatLine(g)+(profile ? `\n${ogDetail(profile.passive)}\n${ogDetail(profile.ultimate)}` : ''));
    });
    choice.SetPanelEvent('onmouseout',()=>ogLabel('#OgTooltip',''));
}
const ogRunes:Record<string,string>={attack:'†',crit:'✦',evasion:'›',health:'♥',recovery:'✚',shield:'⬡',rage:'▲',
    poison:'◈',freeze:'✧',chaos:'∿',vulnerability:'▽',ultimate:'★',spirits:'◌'};
const ogSchools = ['ember','tide','storm','stone'];
const ogIcons: Record<string,string> = {ember:'lina_dragon_slave',tide:'morphling_waveform',storm:'razor_plasma_field',stone:'tiny_avalanche'};
function ogImage(parent: Panel,path: string,style: string): void {
    const image = $.CreatePanel('Image',parent,'');
    image.AddClass(style);
    image.SetImage(`file://{images}/${path}.png`);
}
function ogPortrait(parent: Panel,hero: string,style: string): void {
    const g=ogHero(hero);
    const stock=ogProfiles[hero]?.portrait;
    if (stock) {
        ogImage(parent,`heroes/${style==='OgRowPortrait' ? 'icons/' : ''}npc_dota_hero_${stock}`,style);
        return;
    }
    if (g) {
        const image=$.CreatePanel('Image',parent,'');
        image.AddClass(style);
        image.SetImage(`file://{images}/custom_game/${g.school}.svg`);
        return;
    }
    const crest=$.CreatePanel('Panel',parent,'');
    crest.AddClass(style);
    crest.AddClass('OgCrest');
    ogChild(crest,ogHeroName(hero).slice(0,2).toUpperCase(),'OgSeat');
}
function ogCardName(c: Pick<OgCard,'key' | 'effect'>): string {
    if (c.effect === 'native') {
        const token = '#DOTA_Tooltip_ability_'+c.key;
        const localized = $.Localize(token);
        if (localized !== token) return localized;
    }
    return ogText(c.key);
}
function ogCard(parent: Panel,c: OgCard,slot: number,level: number, self:OgPrivate): void {
    const maxed=level>=c.maxLevel;
    const poor=self.gold<c.price;
    const full=level===0 && Object.keys(self.build ?? {}).length>=(ogCatalogue?.buildLimit ?? Infinity);
    const unavailable=maxed ? 'rank_maxed' : poor ? 'not_enough_gold' : full ? 'error_full' : '';
    const card = $.CreatePanel(unavailable ? 'Panel' : 'Button',parent,'');
    card.AddClass('OgCard');
    card.AddClass(`rarity-${c.rarity}`);
    card.AddClass(`school-${c.school}`);
    if (maxed) card.AddClass('OgMaxed');
    if (poor) card.AddClass('OgUnaffordable');
    if (full) card.AddClass('OgUnavailable');
    if (self.locked) card.AddClass('OgCardLocked');
    const icon=c.icon || (c.effect === 'native' ? c.key : ogIcons[c.school]);
    const banner=$.CreatePanel('Panel',card,'');
    banner.AddClass('OgCardBanner');
    if (icon) ogImage(card,`spellicons/${icon}`,'OgCardIcon');
    const tags=ogValues(c.tags);
    const tagNames=tags.map(ogText).join(' / ');
    ogChild(banner,`${ogText('rarity_'+c.rarity)}${self.locked ? ' · '+ogText('locked') : ''}`,'OgRarity');
    ogChild(card,ogCardName(c),'OgCardName');
    const ribbon=$.CreatePanel('Panel',card,'');
    ribbon.AddClass('OgTagRibbon');
    for (const tag of tags) {
        ogImage(ribbon,`spellicons/${ogIcons[tag]}`,'OgTag');
        ogChild(ribbon,ogText(tag),'OgCardMeta');
    }
    if (c.direction) ogChild(card,ogText('direction_'+c.direction),'OgEyebrow');
    const description=c.effect === 'native' || c.effect==='rune' ? ogText(c.key+'_effect') : `${ogText(c.effect)} ${c.value}` + (c.cooldown ? ` · ${c.mana} MP · ${c.cooldown}s` : '');
    ogChild(card,description,'OgCardDetail');
    ogChild(card,`${ogText('level')} ${level}/${c.maxLevel}`,'OgCardMeta');
    ogChild(card,maxed ? ogText('rank_maxed') : `${ogText('next_rank')} ${level+1}${level>0 && c.growth ? ` · +${Math.round(c.growth*100)}% ${ogText('of_base')}` : ''}`,'OgUpgrade');
    ogChild(card,`${c.price} ${ogText('gold')}`,'OgPrice');
    if (unavailable && !maxed) ogChild(card,ogText(unavailable),'OgCardState');
    card.SetPanelEvent('onmouseover',()=>{
        const detail=c.effect==='native' || c.effect==='rune' ? description : `${description} · ${ogText('range')} ${c.range}`;
        ogLabel('#OgTooltip',`${ogCardName(c)} · ${tagNames} · ${detail} · ${ogText('level')} ${level} → ${Math.min(level+1,c.maxLevel)}`);
    });
    card.SetPanelEvent('onmouseout',()=>ogLabel('#OgTooltip',''));
    if (!unavailable) card.SetPanelEvent('onactivate',()=>ogSend('buy',undefined,slot));
}
function ogVacant(parent:Panel,slot:number):void {
    const panel=$.CreatePanel('Panel',parent,'');
    panel.AddClass('OgCard');
    panel.AddClass('OgVacant');
    ogChild(panel,`0${slot}`,'OgSlotNumber');
    ogChild(panel,ogText('empty_offer'),'OgCardMeta');
}
function ogEncounter(round:number): string {
    if (round<=0 || !ogCatalogue) return '';
    const pve=ogValues(ogCatalogue.pve);
    const next=pve.find(r=>r>round);
    const kind=(r:number)=>ogText(r===ogCatalogue?.boss ? 'boss_round' : pve.includes(r) ? 'neutral_round' : r===ogCatalogue?.craftRound ? 'craft_round' : 'duel_round');
    return kind(round)+(next ? `  ·  ${ogText('up_next')}: ${kind(next)} ${next}` : '');
}
function ogCamera(phase:string):void {
    const distance = phase === 'battle' ? 1160 : phase === 'selection' || phase === 'prepare' ? 950 : 1200;
    if (ogCameraDistance !== distance) {
        GameUI.SetCameraDistance(distance);
        GameUI.SetCameraPitchMin(58);
        GameUI.SetCameraPitchMax(58);
        GameUI.SetCameraLookAtPositionHeightOffset(96);
        ogCameraDistance = distance;
    }
    const arenas=phase==='battle' ? ogValues(ogState?.arenas) : [];
    const who=ogWatch ?? ogPrivate?.id;
    const arena=arenas.find(a=>a.a===who || a.b===who) ?? arenas[0];
    if (!arena) {ogAnchor='';return;}
    const key=`${ogState?.round}:${arena.a}`;
    if (ogAnchor===key) return;
    ogAnchor=key;
    GameUI.SetCameraTargetPosition([arena.x,arena.y,arena.z],0.7);
}
function ogBar(parent:Panel,percent:number,tone:string):void {
    const track=$.CreatePanel('Panel',parent,'');
    track.AddClass('OgTrack');
    const fill=$.CreatePanel('Panel',track,'');
    fill.AddClass(`OgFill`);
    fill.AddClass(`tone-${tone}`);
    fill.style.width=`${Math.max(0,Math.min(100,percent))}%`;
}
function ogRender(): void {
    const state=ogState;
    const self=ogPrivate;
    const phase=state?.phase ?? 'lobby';
    ogCamera(phase);
    const round=state?.round ?? 0;
    ogLabel('#OgPhase',ogText(phase));
    ogLabel('#OgEncounter',phase==='finished' ? ogText('standings') : ogEncounter(round));
    ogLabel('#OgRound',round ? `${ogText('round')} ${round}` : 'Open Gladiators');
    ogLabel('#OgGold',`${ogText('gold')}: ${self?.gold ?? '—'} · ${ogText('bank')} +${self?.bank ?? '—'}`);
    ogLabel('#OgIdentity', self?.hero ? `${ogHeroName(self.hero)} · ${ogText('level')} ${self.progression.gladiatorLevel}` : ogText('no_pick'));
    const offers=$('#OgOffers');
    const actions=$('#OgActions');
    const dock=$('#OgDockActions');
    const directions=$('#OgDirections');
    const build=$('#OgBuild');
    const list=$('#OgPlayers');
    const history=$('#OgHistory');
    const schools=$('#OgSchools');
    const portrait=$('#OgPortrait');
    [build,list,history,schools,portrait,dock,directions].forEach(node=>node.RemoveAndDeleteChildren());
    for (const id of ogValues(ogCatalogue?.directions)) {
        const direction=ogChild(directions,`${ogRunes[id] ?? '◇'} ${ogText('direction_'+id)}`,'OgDirection');
        direction.AddClass(`direction-${id}`);
    }
    if (self?.hero) ogPortrait(portrait,self.hero,'OgSelfPortrait');
    const players = state?.players ?? {};
    const seat = self ? players[self.id+1] : undefined;
    const foe=seat?.opponent ?? -2;
    ogBooks(self,seat,round,phase);
    ogLabel('#OgPrompt',phase==='battle' && foe>=-1 ? `${ogText('opponent')} · ${ogName(foe)}` : phase === 'selection' ? ogText(self?.hero ? 'picked_prompt' : 'pick_prompt') :
        phase === 'prepare' && seat && seat.hp > 0 ? ogText('shop_prompt') + (self?.locked ? ` · ${ogText('locked')}` : '') : '');
    if (phase!=='battle') {
        ogLabel('#OgFight','');
        ogLabel('#OgLiveProfile','');
    }
    $('#OgBattleReport').visible=phase==='battle' || phase==='finished';
    if (phase==='finished' && self?.finalStats) ogReport(self.finalStats);
    ogLabel('#OgStatus',phase === 'finished' ? `${ogText('winner')}: ${ogName(state?.winner ?? -1)} · ${ogText('place')} ${seat?.rank ?? '—'}` : seat && seat.hp <= 0 ? ogText('eliminated') : ogPending ? ogText('pending') : ogError || ogReceipt);
    $('#OgStatus').SetHasClass('OgNotice',!!ogReceipt && !ogPending && !ogError);
    const ledger=$('#OgLedger');
    ledger.RemoveAndDeleteChildren();
    if (self && (phase==='finished' || ogShowHistory)) {
        ogChild(ledger,ogText('ledger'),'OgHeading');
        Object.keys(self.ledger ?? {}).reverse().forEach(i=>{
            const entry=self.ledger[Number(i)];
            ogChild(ledger,`${entry.round} · ${ogText(entry.source)} ${entry.delta>0?'+':''}${entry.delta}`);
        });
    }
    const signature=JSON.stringify([phase,seat && seat.hp>0,ogFilter,self?.ready,self?.hero,self?.offers,self?.build,self?.locked,self?.reroll,self?.gold,ogCatalogue]);
    const shopping = phase === 'prepare' && self !== undefined && seat !== undefined && seat.hp > 0;
    $('#OgShopToggle').visible = shopping;
    $('#OgDock').visible=self!==undefined;
    if (shopping) {
        ogButton(dock,self.ready ? tr('Unready','Отменить готовность') : tr('Ready','Готов'),()=>ogSend('ready'),self.ready?'OgSelected':'OgReady');
        if (self.choice && self.round===round) ogButton(dock,ogKindName(self.choice.kind)+' !',()=>ogOpen('choice'),'OgSelected');
    }
    if (phase==='battle' && ogWatch!==undefined) ogButton(dock,ogText('return_duel'),()=>{ogWatch=undefined;ogRender();});
    offers.SetHasClass('OgDraft',phase==='selection');
    ogLabel('#OgShopToggleLabel',ogText(ogShopOpen ? 'shop_close' : 'shop_open'));
    offers.visible = phase === 'selection' || (shopping && ogShopOpen);
    actions.visible = shopping && ogShopOpen;
    $('#OgTooltip').visible = phase==='selection' || phase==='prepare';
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
                if (c && (ogFilter === 'all' || c.kind === ogFilter)) ogCard(offers,c,slot,self.build?.[c.key] ?? 0,self);
                else ogVacant(offers,slot);
            }
        }
    }
    for (const school of ogCatalogue?.schools ? ogValues(ogCatalogue.schools) : ogSchools) {
        const active=state?.active?.[school] === 1;
        const selectable = active && self && !self.altar && phase === 'prepare' && seat && seat.hp > 0;
        const row = $.CreatePanel(selectable ? 'Button' : 'Panel',schools,'');
        row.AddClass('OgSchool');
        if (selectable) row.SetPanelEvent('onactivate',()=>ogSend('altar',school));
        row.AddClass(`school-${school}`);
        if (self?.altar === school) row.AddClass('OgSelected');
        const emblem=$.CreatePanel('Image',row,'');
        emblem.AddClass('OgSchoolIcon');
        emblem.SetImage(`file://{images}/custom_game/${school}.svg`);
        const info=$.CreatePanel('Panel',row,'');
        info.AddClass('OgColumn');
        if (!active) row.AddClass('OgDim');
        const status=active ? 'active' : 'school_blocked';
        ogChild(info,`${ogText(school)} · ${ogText(status)}`,'OgSchoolName');
        const p=self?.progression;
        if (active && p) {
            const next=p.next?.[school] ?? ogText('max');
            ogChild(info,`${p.levels[school]} / ${next} · ${ogText('bonus')} +${p.bonuses[school]} · ${ogText('rarity_'+p.rarities[school])}`,'OgSchoolCount');
            const steps=ogValues(ogCatalogue?.thresholds);
            const level=p.levels[school] ?? 0;
            ogChild(info,steps.map(n=>`${level>=n?'◆':'◇'} ${n}`).join('    '),'OgMilestones');
            const prior=steps.filter(n=>n<=level).pop() ?? 0;
            ogBar(info,typeof next==='number' && next>prior ? 100*(level-prior)/(next-prior) : 100,school);
            const bonus=ogCatalogue?.schoolBonuses?.[school];
            if (bonus) {
                const percent=bonus.stat==='healAmp';
                const value=bonus.value*(percent?100:1);
                row.SetPanelEvent('onmouseover',()=>ogLabel('#OgTooltip',`${ogText(school)} · ${ogText('per_threshold')}: +${value}${percent?'%':''} ${ogText('bonus_'+bonus.stat)} · ${ogText('bonus')}: ×${p.bonuses[school] ?? 0}`));
                row.SetPanelEvent('onmouseout',()=>ogLabel('#OgTooltip',''));
            }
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
        const name = p.hero ? ogHeroName(p.hero) : `#${p.id+1}`;
        const row=$.CreatePanel('Button',list,'');
        row.SetPanelEvent('onactivate',()=>{ogInspect=p.id;ogOpen('inspect');});
        row.AddClass('OgPlayer');
        if (self?.id === p.id) row.AddClass('OgSelected');
        if (p.hp <= 0) row.AddClass('OgDim');
        const avatar=$.CreatePanel('Panel',row,'');
        avatar.AddClass('OgAvatar');
        if (p.hero) ogPortrait(avatar,p.hero,'OgRowPortrait');
        else ogChild(avatar,`${p.id+1}`,'OgSeat');
        const info=$.CreatePanel('Panel',row,'');
        info.AddClass('OgPlayerInfo');
        ogChild(info,`${p.rank ?? p.id+1}. ${p.name || name}`,'OgPlayerName');
        if (p.name && p.hero) ogChild(info,name,'OgPlayerHero');
        if (p.id===foe) row.AddClass('OgOpponent');
        const status=p.hp <= 0 ? ogText('eliminated') : p.bot === 1 ? ogText(p.strategy || 'bot') : p.connected === 0 ? ogText('offline') : '';
        const streak=p.streak ?? 0;
        ogChild(info,`${p.wins ?? 0}–${p.losses ?? 0}${streak!==0 ? ` · ${ogText(streak>0?'win_run':'loss_run')} ${Math.abs(streak)}` : ''}${status ? ` · ${status}` : ''}`,'OgPlayerMeta');
        const ready=p.ready ? tr('Ready','Готов') : tr('Waiting','Ожидание');
        ogChild(info,`${p.gold ?? '—'} ${ogText('gold')} · −${p.loss ?? 0} HP · ${ready}`,'OgRisk');
        if (p.opponent!==undefined && p.opponent>=-1) ogChild(info,`${ogText('opponent')} · ${ogName(p.opponent)}`,'OgPlayerMeta');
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
    return name ? `${id+1} ${ogHeroName(name)}` : `#${id+1}`;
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
if (initialCatalogue) ogReadCatalogue(initialCatalogue);
ogHistory = initialHistory ?? undefined;
CustomNetTables.SubscribeNetTableListener('og_match',(_,key,value)=>{
    if (key.startsWith('profile_') || key.startsWith('gear_') || key.startsWith('artifact_')) {
        ogReadPage(key,value as OgProfile|OgPage);
        ogRender();
        return;
    }
    const previous = key === 'state' ? ogState : key === 'catalogue' ? ogCatalogue : ogHistory;
    if (JSON.stringify(value) === JSON.stringify(previous)) return;
    if (key === 'state') {
        const next=value as OgPublic;
        if (next.phase!==ogState?.phase || next.round!==ogState?.round) { ogError='';ogBook=next.phase==='finished' ? 'standings' : '';ogReceipt='';ogWatch=undefined; }
        ogState=next;
    }
    else if (key === 'catalogue') ogReadCatalogue(value as OgCatalogue);
    else if (key === 'history') ogHistory=value as OgHistory;
    else return;
    ogRender();
});
function ogConfirm(next:OgPrivate,full:boolean): void {
    if (ogPrivate && next.version<=ogPrivate.version) return;
    if (ogPending?.kind==='craft' && next.seq>=ogPending.seq && ogBook==='forge') ogBook='';
    const request=ogPending;
    const previous=ogPrivate;
    if (previous && request && next.seq>=request.seq) {
        const id=request.kind==='buy' ? previous.offers?.[request.slot!]?.key : request.key;
        if (id) {
            const rank=previous.build?.[id] ?? 0;
            const applied=next.build?.[id] ?? 0;
            const token=request.kind==='buy' && applied>rank ? (rank===0 ? 'receipt_buy' : 'receipt_upgrade') :
                request.kind==='sell' && applied<rank ? 'receipt_sell' : '';
            if (token) {
                const receipt=ogText(token)+' · '+ogCardName({key:id,effect:next.owned?.[id]?.effect ?? previous.owned?.[id]?.effect ?? previous.offers?.[request.slot!]?.effect ?? ''});
                ogReceipt=receipt;
                $.Schedule(3,()=>{if (ogReceipt===receipt) {ogReceipt='';ogRender();}});
            }
        }
    }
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
let ogReportKey='';
function ogReport(mine:OgBattleTotals):void {
    const signature=JSON.stringify(mine.damageMix ? [mine.damageMix,mine.damage,mine.taken,mine.healing,mine.absorbed,mine.procs] : [mine.damage,mine.taken,mine.healing,mine.absorbed,mine.procs]);
    if (signature===ogReportKey) return;
    ogReportKey=signature;
    ogLabel('#OgStats',`${tr('Match','Матч')} · ${ogText('dealt')} ${Math.round(mine.damage)} · ${ogText('taken')} ${Math.round(mine.taken)} · ${ogText('healing')} ${Math.round(mine.healing)} · ${ogText('absorbed')} ${Math.round(mine.absorbed)} · ${ogText('procs')} ${mine.procs}`);
    if (mine?.damageMix) {
        const panel=$('#OgDamageMix');
        panel.RemoveAndDeleteChildren();
        for (const [heading,types] of [
            ['damage_types',['physical','magical','pure']],['damage_sources',['ability','item','summon']],
        ] as const) {
            ogChild(panel,ogText(heading),'OgEyebrow');
            for (const kind of types) {
                const amount=mine.damageMix[kind];
                const share=mine.damage>0 ? 100*amount/mine.damage : 0;
                const line=$.CreatePanel('Panel',panel,'');
                line.AddClass('OgMetric');
                ogChild(line,`${ogText(kind+'_damage')}  ${Math.round(amount)} · ${Math.round(share)}%`,'OgSchoolCount');
                ogBar(line,share,kind);
            }
        }
        const support=Math.max(1,mine.healing,mine.absorbed);
        for (const kind of ['healing','absorbed'] as const) {
            ogChild(panel,`${ogText(kind)}  ${Math.round(mine[kind])}`,'OgSchoolCount');
            ogBar(panel,100*mine[kind]/support,kind);
        }
    }
}
GameEvents.Subscribe('og_live',data=>{
    if (ogState?.phase!=='battle' || ogState.round!==data.round) return;
    const fighters=(data as OgLive).fighters ?? {};
    const mine=ogPrivate && fighters[ogPrivate.id+1];
    if (mine) ogReport(mine);
    if (mine?.attributes) {
        const v=mine.attributes;
        const display=(n?:number,suffix='')=>n===undefined ? '—' : `${Math.round(n*10)/10}${suffix}`;
        ogLabel('#OgLiveProfile',`${mine.hp}/${mine.maxHp} HP · ${display(v.mana)}/${display(v.maxMana)} MP
${ogText('bonus_attackDamage')} ${display(v.attack)} · ${ogText('attack_speed')} ${display(v.attackSpeed,'/s')}
${ogText('armor')} ${display(v.armor)} · ${ogText('base_magic_resist')} ${display(v.baseMagicResist,'%')}
${ogText('direction_crit')} ${display(100*v.crit,'%')} · ${ogText('direction_evasion')} ${display(100*v.evasion,'%')} · ${ogText('lifesteal_rate')} ${display(100*v.lifesteal,'%')}`);
    }
    ogLabel('#OgFight',Object.keys(fighters).map(key=>{
        const f=fighters[Number(key)];
        const effects=ogValues(f.effects).map(id=>ogRewards[id] ? ogTitle(ogRewards[id]) : ogText(id)).join(', ');
        return `${ogName(Number(key)-1)} · ${f.hp}/${f.maxHp} HP · ${ogText('shield')} ${f.shield} · ${ogText('dealt')} ${Math.round(f.damage)} · ${ogText('taken')} ${Math.round(f.taken)} · ${ogText('healing')} ${Math.round(f.healing)} · ${ogText('absorbed')} ${Math.round(f.absorbed)} · ${ogText('procs')} ${f.procs} ${effects}`;
    }).join('\n'));
});
$('#OgShopToggle').SetPanelEvent('onactivate',()=>{ogShopOpen=!ogShopOpen;ogRender();});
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