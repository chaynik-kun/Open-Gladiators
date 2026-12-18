(function (root) {
  'use strict';
  var labels = {
    ru: { title: 'Open Gladiators · Phase 6C', note: 'Офлайн preview: это не нативный Panorama Dota 2 и не подтверждает работу в игре.', language: 'Язык', viewport: 'Экран', phase: 'Фаза', round: 'Раунд', arena: 'Арена · центр свободен', roster: 'Участники', build: 'Прогрессия и сборка', shop: 'Офферы магазина', sync: 'Синхронизация…', error: 'Ошибка сервера: слот устарел', delay: 'Задержка ответа', buy: 'Купить', ready: 'Готов', locked: 'Изменения заблокированы', phases: { select: 'Выбор', prepare: 'Подготовка', battle: 'Бой', result: 'Результат / награды' }, offers: ['Каменный удар', 'Искра бури', 'Вихревой выпад'], phaseHelp: { select: 'Выберите гладиатора и подтвердите выбор на сервере.', prepare: 'Офферы можно купить или зафиксировать до окончания таймера.', battle: 'Торговые действия недоступны; доступны бой и статистика.', result: 'Итог матча и сборки участников.' } },
    en: { title: 'Open Gladiators · Phase 6C', note: 'Offline preview: this is not native Dota 2 Panorama and does not prove in-game behavior.', language: 'Language', viewport: 'Viewport', phase: 'Phase', round: 'Round', arena: 'Arena · center kept clear', roster: 'Players', build: 'Progression and build', shop: 'Shop offers', sync: 'Synchronizing…', error: 'Server error: stale slot', delay: 'Response delay', buy: 'Buy', ready: 'Ready', locked: 'Mutations locked', phases: { select: 'Selection', prepare: 'Preparation', battle: 'Battle', result: 'Result / rewards' }, offers: ['Stone Strike', 'Storm Spark', 'Whirlwind Lunge'], phaseHelp: { select: 'Choose a gladiator and confirm the choice on the server.', prepare: 'Buy or lock offers before the timer ends.', battle: 'Shop mutations are disabled; battle and statistics remain available.', result: 'Match results and final builds.' } }
  };
  const state = {locale:'ru', viewport:'responsive', phase:'prepare', delay:0, error:false};
  const copy = x => JSON.parse(JSON.stringify(x));
  const data = root.ogData;
  const heroAt = i => data?.heroes[i]?.id || '';
  const fields = {gear:'gear',artifact:'artifacts',talent:'talents'};
  const rewards = data ? [...data.gear,...data.artifacts,...Object.values(data.profiles).flatMap(x=>x.talents)] : [];
  const byId = id=>rewards.find(r=>r.id===id);
  const schools = ['stone','storm','ember'];
  const cards = schools.map(key => ({key, price:100, sell:50, rarity:1}));
  const showcase=cards.map((c,i)=>({...c,rarity:i+1,price:[100,150,250][i],sell:[50,75,125][i]}));
  const thresholds = data?.rules.thresholds || [4,10,20,40];
  function progression(build, base) {
    const p = {levels:{}, bonuses:{}, rarities:{}, next:{}, gladiatorLevel:1};
    for (const key of schools) {
      const level = p.levels[key] = base[key] + (build[key] || 0);
      p.next[key] = thresholds.find(n => n > level);
      p.bonuses[key] = thresholds.filter(n => n <= level).length;
      p.gladiatorLevel += p.bonuses[key];
      p.rarities[key] = level >= 20 ? 3 : level >= 10 ? 2 : 1;
    }
    return p;
  }
  let base, player, rotation, generation = 0;
  const phases = {select:'selection', prepare:'prepare', battle:'battle', result:'finished'};
  const match = {phase:'prepare', round:1, players:{}};
  function roster() {
    for(let i=0;i<8;i++) {
      const seat=i===0 ? player : {hero:heroAt(i),gold:165+i*20,ready:i%2,gear:data?[data.gear[i].id]:[],artifacts:[],talents:[],build:{[schools[i%3]]:i}};
      const {hero,gold,ready,gear,artifacts,talents,build,custom}=seat;
      match.players[i+1]={id:i,hp:40-i*3,loss:data?.losses[match.round]??0,hero,gold,ready,gear,artifacts,talents,build,custom};
    }
  }
  function offer(kind) {
    const pool=kind==='talent'?data.profiles[player.hero].talents:data[fields[kind]];
    const options=pool.filter(item=>!player[fields[kind]].includes(item.id)).slice(0,3).map(item=>item.id);
    player.choice={kind,round:match.round,options};state.book='choice';
  }
  function take(key) {
    player[fields[player.choice.kind]].push(key);delete player.choice;state.book='';
  }
  function resetBook() { Object.assign(state,{book:'',trigger:'',effect:'',inspect:0}); }
  function roll() {
    player.offers = {};
    const pool=state.scenario==='showcase' ? showcase : cards;
    pool.forEach((_,i) => player.offers[i+1] = pool[(rotation+i)%pool.length]);
    rotation++;
  }
  function reset(scenario='start') {
    generation++;
    resetBook();
    rotation = 0;
    Object.assign(state,{scenario,error:false,pending:false,shop:true});
    base = scenario==='showcase' ? {stone:4,storm:12,ember:23} : {stone:scenario==='max'?39:3,storm:9,ember:19};
    player = {id:0,gold:scenario==='showcase'?900:scenario==='poor'?10:400,seq:0,rev:1,locked:false,slots:3,reroll:20,build:{}};
    Object.assign(player,{hero:heroAt(0),gear:[],artifacts:[],talents:[],ready:0});
    roll();
    match.phase = 'prepare';
    match.round = scenario==='showcase' ? 14 : 1;
    if(data) {
      const s=data.schedule;
      if(scenario==='talent') {base={stone:4,storm:0,ember:0};offer('talent');}
      if(scenario==='gear') {match.round=s.neutrals[0]+1;offer('gear');}
      if(scenario==='artifact') {match.round=s.artifacts[0];offer('artifact');}
      if(scenario==='forge') {match.round=s.craft;state.book='forge';}
    }
    publish();
  }
  function publish() {
    roster();
    emit('table:og_match',match,'og_match','state');
    emit('og_private',snapshot());
  }
  function setPhase(key) {
    if (!Object.hasOwn(phases,key) || phases[key] === match.phase) return;
    if(player.choice) take(player.choice.options[0]);
    resetBook();
    match.phase = phases[key];
    player.rev++;
    delete player.reason;
    delete player.accepted;
    if (key === 'prepare') {
      player.ready=0;
      match.round++;
      if(data) {
        const s=data.schedule;
        if(s.artifacts.includes(match.round)) offer('artifact');
        else if([...s.neutrals,s.boss].includes(match.round-1)) offer('gear');
        if(s.craft===match.round) state.book='forge';
      }
      if (!player.locked) roll();
    }
    publish();
  }
  function advance() {
    if(match.phase==='prepare' && match.round===data?.schedule.craft) {
      if(!player.custom) player.custom=Object.values(data.recipes)[0];
      match.phase='between';
      setPhase('prepare');
    } else setPhase(match.phase==='prepare'?'battle':'prepare');
  }
  const listeners = new Map();
  let handle = 0;
  function subscribe(name, fn) {
    listeners.set(++handle, {name, fn});
    return handle;
  }
  function emit(name, data, ...args) {
    for (const sub of listeners.values()) if (sub.name === name) sub.fn(...args, copy(data));
  }
  function snapshot() {
    return copy({...player,round:match.round, progression:progression(player.build,base)});
  }
  function apply({kind,slot,key,rev}, fault) {
    if(kind==='pick' && match.phase==='selection' && !fault && data?.heroes.some(h=>h.id===key)) {
      player.hero=key; return;
    }
    if (match.phase !== 'prepare') return 'closed';
    if (fault || rev !== player.rev) return 'error';
    if (kind === 'buy') {
      const c = Number.isInteger(slot) && player.offers[slot];
      if (!c) return 'error';
      if (player.gold < c.price) return 'poor';
      player.gold -= c.price;
      player.build[c.key] = (player.build[c.key] || 0)+1;
      delete player.offers[slot];
    } else if (kind === 'sell') {
      const c = (state.scenario==='showcase'?showcase:cards).find(x => x.key === key);
      if (!c || !player.build[key]) return 'error';
      if (--player.build[key] === 0) delete player.build[key];
      player.gold += c.sell;
    } else if (kind === 'reroll') {
      if (player.locked) return 'locked';
      if (player.gold < player.reroll) return 'poor';
      player.gold -= player.reroll;
      roll();
    } else if (kind === 'lock' || kind === 'unlock') {
      if (player.locked === (kind === 'lock')) return 'error';
      player.locked = kind === 'lock';
    } else if(kind==='ready') player.ready=1-player.ready;
    else if(player.choice && kind===player.choice.kind && player.choice.options.includes(key)) take(key);
    else if(kind==='craft' && data && match.round>=data.schedule.craft && Object.hasOwn(data.recipes,key)) {
      player.custom=data.recipes[key];state.book='';
    } else return 'error';
    player.rev++;
  }
  const events = root.GameEvents = {
    Subscribe:subscribe, Unsubscribe:id => listeners.delete(id),
    SendCustomGameEventToServer(name, data) {
      if (name === 'og_sync') return emit('og_private',snapshot());
      if (name !== 'og_command') return;
      const request = copy(data || {}), token = generation, fault = state.error;
      state.error = false;
      function reply() {
        if (generation !== token) return;
        if (!Number.isSafeInteger(request.seq) || request.seq <= player.seq) {
          return emit('og_private',{...snapshot(),accepted:0,reason:'error'});
        }
        player.seq = request.seq;
        player.reason = apply(request,fault);
        player.accepted = player.reason ? 0 : 1;
        publish();
      }
      if (state.delay) root.setTimeout(reply,state.delay);
      else reply();
    }
  };
  const tables = root.CustomNetTables = {
    GetTableValue:(name,key) => name === 'og_match' && key === 'state' ? copy(match) : undefined,
    SubscribeNetTableListener:(name,fn) => subscribe('table:'+name,fn),
    UnsubscribeNetTableListener:id => listeners.delete(id)
  };
  reset();
  root.OpenGladiatorsUiPreview = {state, labels, reset, setPhase, snapshot, data, advance};
  Object.assign(labels.ru, {
    start:'Старт', max:'Порог 40', poor:'Не хватает золота', scenario:'Снимок', reset:'Сброс',
    fault:'Ошибка следующей команды', sell:'Продать', lock:'Закрепить', unlock:'Открепить',
    reroll:'Обновить', closed:'Магазин закрыт', sold:'Куплено', gold:'Золото', level:'Уровень',
    names:['Камень','Буря','Уголь'], auto:'По ширине', detail:'Снимки сервера', confirmed:'Подтверждено'
  });
  Object.assign(labels.en, {
    start:'Start', max:'Threshold 40', poor:'Insufficient gold', scenario:'Snapshot', reset:'Reset',
    fault:'Reject next command', sell:'Sell', lock:'Lock', unlock:'Unlock', reroll:'Reroll',
    closed:'Shop closed', sold:'Purchased', gold:'Gold', level:'Level', names:['Stone','Storm','Ember'],
    auto:'Fit width', detail:'Server snapshots', confirmed:'Confirmed'
  });
  const sizes = {responsive:'',hd:'width:1280px;height:720px',full:'width:1920px;height:1080px',ultrawide:'width:2560px;height:1080px'};
  let panel, world = tables.GetTableValue('og_match','state'), me;
  tables.SubscribeNetTableListener('og_match',(_,key,value) => {
    if (key !== 'state') return;
    world = value;
    state.phase = Object.keys(phases).find(k => phases[k] === value.phase);
    render();
  });
  events.Subscribe('og_private',data => {
    me = data;
    if (me.seq >= state.pending) state.pending = false;
    render();
  });
  function render() {
    if (!panel || !me) return;
    const l = labels[state.locale], p = me.progression;
    const blocked = state.pending || state.phase !== 'prepare';
    function select(k,options) {
      return `<label>${l[k==='locale'?'language':k]} <select data-setting="${k}">${Object.entries(options).map(([id,text]) =>
        `<option value="${id}" ${String(state[k])===id?'selected':''}>${text}</option>`).join('')}</select></label>`;
    }
    function button(action,text,disabled=blocked) {
      return `<button data-action="${action}" ${disabled?'disabled':''}>${text}</button>`;
    }
    const tr=(en,ru)=>state.locale==='ru'?ru:en;
    const word=k=>({crit:tr('Critical hit','Крит'),shield:tr('Shield','Щит'),dodge:tr('Dodge','Уклонение'),freeze:tr('Freeze','Заморозка'),rage:tr('Rage','Ярость'),attack:tr('Attack','Атака'),hurt:tr('Damage taken','Получение урона'),cast:tr('Spell','Заклинание'),heal:tr('Heal','Лечение'),poison:tr('Poison','Яд'),magical:tr('Magic damage','Магический урон'),gear:tr('Gear','Снаряжение'),artifact:tr('Artifacts','Артефакты'),talent:tr('Talent','Талант'),forge:tr('Forge','Кузница'),atlas:tr('Atlas','Атлас')})[k];
    const name=r=>r?.[state.locale]||'—';
    const detail=r=>`<b>${name(r)}</b><br>${tr(r.descEn,r.descRu)}`;
    const title=id=>name(data?.profiles[id]);
    const badge=k=>`<i class="helm ${k}">${data?.crests[k] || '◆'}</i>`;
    const rune=r=>`${word(r.trigger)} → ${word(r.op)} +${r.amount} · ${tr('CD','КД')} ${r.cd} · ×${r.limit}`;
    const crest=id=>badge(data?.heroes.find(h=>h.id===id)?.school ?? '');
    function profile(x,expanded) {
      if(!data) return '';
      const g=data.heroes.find(h=>h.id===x.hero),q=data.profiles[x.hero];
      const show=r=>expanded?detail(r):name(r);
      return `<h3>${crest(g.id)} ${title(g.id)}</h3><small>${g.hp} HP · ${word('attack')} ${g.attack} · ${tr('Speed','Скорость')} ${g.speed} · ${tr('Range','Дальность')} ${g.range}</small>
        <div>${tr('Passive','Пассивная')} · ${show(q.passive)}</div><div>${tr('Ultimate','Ультимейт')} · ${show(q.ultimate)}</div>
        ${Object.entries(fields).map(([kind,f])=>`<div>${word(kind)} · ${x[f].map(id=>show(byId(id))).join(' / ')||'—'}</div>`).join('')}
        ${x.custom?`<b>${rune(x.custom)}</b>`:''}`;
    }
    const canForge=data && world.round>=data.schedule.craft && state.phase==='prepare';
    function book() {
      if(!data || !state.book) return '';
      let content='';
      if(state.book==='inspect') {
        const seat=world.players[state.inspect+1];
        content=profile(seat,true)+`<h3>${l.build}</h3>`+Object.entries(seat.build).map(([k,n])=>`${l.offers[schools.indexOf(k)]} ×${n}`).join(' · ');
      } else if(state.book==='atlas'||state.book==='relics') {
        const list=state.book==='atlas'?data.gear:data.artifacts;
        content=button('atlas',word('gear'),false)+button('relics',word('artifact'),false)+`<ol>${list.map(r=>`<li>${detail(r)}</li>`).join('')}</ol>`;
      } else if(state.book==='choice' && me.choice) {
        const {kind,options}=me.choice;
        content=`<h3>${word(kind)}</h3>${tr('Choose one before preparation ends','Выберите одно до конца подготовки')}<div class="rewards">${options.map(id=>button(kind+':'+id,detail(byId(id)))).join('')}</div>`;
      } else if(state.book==='forge' && canForge) {
        const key=state.trigger+'_'+state.effect, r=data.recipes[key];
        content=`<h3>${tr('I · Trigger','I · Условие')}</h3>${data.craftTriggers.map(k=>button('trigger:'+k,(state.trigger===k?'◆ ':'')+word(k),false)).join('')}
          <h3>II · ${tr('Effect','Эффект')}</h3>${data.craftOps.map(k=>button('effect:'+k,(state.effect===k?'◆ ':'')+word(k),!data.recipes[state.trigger+'_'+k])).join('')}
          ${r?`<h3>${rune(r)}</h3>${button('craft:'+key,tr('Apply','Применить'))}`:''}`;
      } else return '';
      return `<div class="book">${button('close',tr('Close','Закрыть'),false)}${content}</div>`;
    }
    const roster=Object.values(world.players).map(x=>button('inspect:'+x.id,`${crest(x.hero)}<span><strong>${x.id+1}. ${title(x.hero)}</strong><small>${x.gold} ${l.gold} · −${x.loss} HP · ${x.ready?l.ready:tr('Waiting','Ожидание')}</small></span><i class="hp">${x.hp}</i>`,false)).join('');
    const selection=data && state.phase==='select' ? `<div class="pick">${data.heroes.map(g=>button('pick:'+g.id,crest(g.id)+title(g.id),!!state.pending)).join('')}</div>` : '';
    const pve=data ? [...data.schedule.neutrals,data.schedule.boss] : [];
    const next=pve.find(round=>round>world.round);
    const pveName=round=>round===data?.schedule.boss?tr('Temple boss','Храмовый босс'):tr('Neutral trial','Испытание нейтрала');
    const kind=pve.includes(world.round) ? pveName(world.round) : tr('Gladiator duel','Дуэль гладиаторов');
    const stats=state.phase==='battle'||state.phase==='result'?`<h3>${tr('Combat report · sample','Статистика боя · пример')}</h3>${[[tr('Physical damage','Физический урон'),65],[tr('Magic damage','Магический урон'),25],[tr('Pure damage','Чистый урон'),10]].map(([label,score])=>`<div class="metric">${label} ${score}%<span style="width:${score}%"></span></div>`).join('')}<small>${tr('Healing','Лечение')} 75 · ${tr('Absorbed','Поглощено')} 82</small>`:'';
    const directions=(data?.directions??[]).map(id=>`<span>${data.labels[state.locale][id]}</span>`).join('');
    const offers = [1,2,3].map(slot => {
      const c = me.offers[slot];
      if (!c) return `<article class="vacant"><small>0${slot}</small>${l.sold}</article>`;
      const i=schools.indexOf(c.key),rank=me.build[c.key]||0;
      const rarity=[tr('Common','Обычная'),tr('Epic','Эпическая'),tr('Legendary','Легендарная')][c.rarity-1];
      const effects=[tr('Physical damage on strike','Физический урон при ударе'),tr('Magic damage on spell cast','Магический урон при применении'),tr('A sweeping blow on critical hit','Размашистый выпад при критическом ударе')];
      return `<article class="rarity-${c.rarity} ${me.gold<c.price?'unaffordable':''}"><small class="rarity">${rarity}${me.locked?' · '+l.lock:''}</small>
        ${badge(c.key)}<strong>${l.offers[i]}</strong><small>${l.names[i]} · ${l.level} ${rank} → ${rank+1}</small><p>${effects[i]}</p>
        ${button('buy:'+slot,l.buy+' · '+c.price,blocked || me.gold<c.price)}</article>`;
    }).join('');
    const build = schools.map((key,i) => `<div class="school">${l.names[i]} · ${p.levels[key]} / ${p.next[key] || 'MAX'} · +${p.bonuses[key]}
      <div class="steps">${thresholds.map(n => `<span class="${p.levels[key]>=n?'active':''}">${n}</span>`).join('')}</div>
      ${me.build[key]?button('sell:'+key,`${l.sell} +${(state.scenario==='showcase'?showcase:cards)[i].sell} (${me.build[key]}×)`):''}</div>`).join('');
    const status = state.pending ? l.sync : me.reason ? l[me.reason] : blocked ? l.closed : me.accepted ? l.confirmed : l.ready;
    const expanded = panel.querySelector?.('details')?.open;
    panel.lang = state.locale;
    panel.innerHTML = `<nav><b>${l.title}</b>${select('locale',{ru:'RU',en:'EN'})}
      ${select('viewport',{responsive:l.auto,hd:'1280×720',full:'1920×1080',ultrawide:'2560×1080'})}
      ${select('scenario',{start:l.start,showcase:tr('Rarities','Редкости'),max:l.max,poor:l.poor,gear:word('gear'),artifact:word('artifact'),talent:word('talent'),forge:word('forge')})}${select('phase',l.phases)}
      ${select('delay',{0:'0 ms',800:'800 ms',3000:'3000 ms'})}
      <button data-action="error" aria-pressed="${state.error}">${l.fault}</button>${button('reset',l.reset,false)}</nav>
      <div class="frame"><section style="${sizes[state.viewport]}">
      <header class="crown"><span class="brand">OPEN<br>GLADIATORS</span><div class="round"><small>${l.phases[state.phase]}</small><b>${l.round} ${world.round}</b><span>${kind}${next ? ' · '+tr('Next','Далее')+': '+pveName(next)+' '+next : ''}</span></div>
      <output class="${me.reason?'warn':''}">${status}</output></header>
      <div class="arena">${data?.temple ?? ''}<aside class="roster"><h3>${l.roster}</h3>${roster}${stats}</aside>
      <div class="center"><div class="bar">${button('atlas',word('atlas'),false)}${canForge?button('forge',word('forge'),false):''}
        ${me.choice?button('choice',word(me.choice.kind)+' !',false):''}${button('advance',tr('End phase','Завершить фазу'),false)}</div>
        <div class="field">${book()||selection|| (state.phase==='result'?`<div class="book"><h3>${tr('Final standings','Итоговые места')}</h3>${roster}</div>`: '')}</div>
        ${state.phase==='select'?'':`<footer>${state.phase==='prepare' && state.shop?`<div class="offers">${offers}</div><header class="trade">${button(me.locked?'unlock':'lock',me.locked?l.unlock:l.lock)}${button('reroll',l.reroll+' · '+me.reroll,blocked || me.locked)}</header>`:''}
        <header class="dock"><b>${l.gold} · ${me.gold}</b><span>${tr('Bank','Банк')} +${Math.floor(Math.min(me.gold,data?.rules.cap ?? 1000)*(data?.rules.rate ?? .05))}</span>${state.phase==='prepare'?button('shop-toggle',state.shop?tr('Hide shop','Скрыть магазин'):tr('Open shop','Открыть магазин'),false)+button('ready',me.ready?tr('Unready','Не готов'):l.ready):''}</header></footer>`}</div>
      <aside class="right"><div><h3>${l.build}</h3>${l.level} ${p.gladiatorLevel}${build}<small>${tr('Tide · locked','Прилив · закрыт')}</small><div class="directions">${directions}</div></div>
      <div class="profile">${profile(me,false)}${button('inspect:0',tr('View profile','Открыть профиль'),false)}</div></aside></div>
      </section></div><details ${expanded?'open':''}><summary>${l.detail}</summary><pre>${JSON.stringify({og_match:{state:world},og_private:me},null,2)}</pre></details><small>${l.note}</small>`;
  }
  function mount(node) {
    panel = node;
    panel.onchange = ({target}) => {
      const k = target.dataset.setting;
      if (k === 'scenario') return reset(target.value);
      if (k === 'phase') return setPhase(target.value);
      if (['locale','viewport','delay'].includes(k)) state[k] = k==='delay'?Number(target.value):target.value;
      render();
    };
    panel.onclick = ({target}) => {
      target=target.closest?.('button') || target;
      if (!target.dataset.action || target.disabled) return;
      const [kind,arg] = target.dataset.action.split(':');
      if (kind === 'reset') return reset(state.scenario);
      if (kind === 'shop-toggle') { state.shop=!state.shop; return render(); }
      if (kind === 'error') { state.error = !state.error; return render(); }
      if(kind==='advance') return advance();
      if(kind==='close') {resetBook();return render();}
      if(['atlas','relics','choice','inspect','forge'].includes(kind)) {
        if(kind==='inspect') state.inspect=Number(arg);
        state.book=kind;return render();
      }
      if(kind==='trigger'||kind==='effect') {
        if(kind==='trigger') state.effect='';
        state[kind]=arg;return render();
      }
      if (state.pending || state.phase !== (kind==='pick'?'select':'prepare')) return;
      const request = {kind,seq:me.seq+1,rev:me.rev};
      if (kind === 'buy') request.slot = Number(arg);
      if (arg && kind!=='buy') request.key=arg;
      if(kind==='pick') delete request.rev;
      state.pending = request.seq;
      events.SendCustomGameEventToServer('og_command',request);
      if (state.pending) render();
    };
    events.SendCustomGameEventToServer('og_sync',{});
  }
  Object.assign(root.OpenGladiatorsUiPreview,{mount,render});
})(typeof globalThis !== 'undefined' ? globalThis : window);