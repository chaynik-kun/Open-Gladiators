(function (root) {
  'use strict';
  var labels = {
    ru: { title: 'Open Gladiators · Phase 4', note: 'Офлайн preview: это не нативный Panorama Dota 2 и не подтверждает работу в игре.', language: 'Язык', viewport: 'Экран', phase: 'Фаза', round: 'Раунд', arena: 'Арена · центр свободен', roster: 'Участники', build: 'Прогрессия и сборка', shop: 'Офферы магазина', sync: 'Синхронизация…', error: 'Ошибка сервера: слот устарел', delay: 'Задержка ответа', buy: 'Купить', ready: 'Готов', locked: 'Изменения заблокированы', phases: { select: 'Выбор', prepare: 'Подготовка', battle: 'Бой', result: 'Результат / награды' }, offers: ['Каменный удар', 'Искра бури', 'Вихревой выпад'], phaseHelp: { select: 'Выберите гладиатора и подтвердите выбор на сервере.', prepare: 'Офферы можно купить или зафиксировать до окончания таймера.', battle: 'Торговые действия недоступны; доступны бой и статистика.', result: 'Выберите одну награду из трёх после завершения PvE.' } },
    en: { title: 'Open Gladiators · Phase 4', note: 'Offline preview: this is not native Dota 2 Panorama and does not prove in-game behavior.', language: 'Language', viewport: 'Viewport', phase: 'Phase', round: 'Round', arena: 'Arena · center kept clear', roster: 'Players', build: 'Progression and build', shop: 'Shop offers', sync: 'Synchronizing…', error: 'Server error: stale slot', delay: 'Response delay', buy: 'Buy', ready: 'Ready', locked: 'Mutations locked', phases: { select: 'Selection', prepare: 'Preparation', battle: 'Battle', result: 'Result / rewards' }, offers: ['Stone Strike', 'Storm Spark', 'Whirlwind Lunge'], phaseHelp: { select: 'Choose a gladiator and confirm the choice on the server.', prepare: 'Buy or lock offers before the timer ends.', battle: 'Shop mutations are disabled; battle and statistics remain available.', result: 'Choose one reward from three after PvE ends.' } }
  };
  const state = {locale:'ru', viewport:'responsive', phase:'prepare', delay:0, error:false};
  const copy = x => JSON.parse(JSON.stringify(x));
  const schools = ['stone','storm','ember'];
  const cards = schools.map(key => ({key, price:100, sell:50}));
  const thresholds = [4,10,20,40];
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
  const match = {phase:'prepare', round:1, players:{1:{id:0,hp:40},2:{id:1,hp:35},3:{id:2,hp:28}}};
  function roll() {
    player.offers = {};
    cards.forEach((_,i) => player.offers[i+1] = cards[(rotation+i)%cards.length]);
    rotation++;
  }
  function reset(scenario='start') {
    generation++;
    rotation = 0;
    Object.assign(state,{scenario,error:false,pending:false});
    base = {stone:scenario==='max'?39:3,storm:9,ember:19};
    player = {id:0,gold:scenario==='poor'?10:400,seq:0,rev:1,locked:false,slots:3,reroll:20,build:{}};
    roll();
    match.phase = 'prepare';
    match.round = 1;
    publish();
  }
  function publish() {
    emit('table:og_match',match,'og_match','state');
    emit('og_private',snapshot());
  }
  function setPhase(key) {
    if (!Object.hasOwn(phases,key) || phases[key] === match.phase) return;
    match.phase = phases[key];
    player.rev++;
    delete player.reason;
    delete player.accepted;
    if (key === 'prepare') {
      match.round++;
      if (!player.locked) roll();
    }
    publish();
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
    return copy({...player, progression:progression(player.build,base)});
  }
  function apply({kind,slot,key,rev}, fault) {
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
      const c = cards.find(x => x.key === key);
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
        emit('og_private',snapshot());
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
  root.OpenGladiatorsUiPreview = {state, labels, reset, setPhase, snapshot};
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
    const offers = [1,2,3].map(slot => {
      const c = me.offers[slot];
      if (!c) return `<article>0${slot} · ${l.sold}</article>`;
      const i = schools.indexOf(c.key);
      return `<article><small>0${slot} / ${l.names[i]} +1</small><strong>${l.offers[i]}</strong>
        ${button('buy:'+slot,l.buy+' · '+c.price)}</article>`;
    }).join('');
    const build = schools.map((key,i) => `<div class="school">${l.names[i]} · ${p.levels[key]} / ${p.next[key] || 'MAX'} · +${p.bonuses[key]}
      <div class="steps">${thresholds.map(n => `<span class="${p.levels[key]>=n?'active':''}">${n}</span>`).join('')}</div>
      ${me.build[key]?button('sell:'+key,`${l.sell} +${cards[i].sell} (${me.build[key]}×)`):''}</div>`).join('');
    const status = state.pending ? l.sync : me.reason ? l[me.reason] : blocked ? l.closed : me.accepted ? l.confirmed : l.ready;
    const expanded = panel.querySelector?.('details')?.open;
    panel.lang = state.locale;
    panel.innerHTML = `<nav><b>${l.title}</b>${select('locale',{ru:'RU',en:'EN'})}
      ${select('viewport',{responsive:l.auto,hd:'1280×720',full:'1920×1080',ultrawide:'2560×1080'})}
      ${select('scenario',{start:l.start,max:l.max,poor:l.poor})}${select('phase',l.phases)}
      ${select('delay',{0:'0 ms',800:'800 ms',3000:'3000 ms'})}
      <button data-action="error" aria-pressed="${state.error}">${l.fault}</button>${button('reset',l.reset,false)}</nav>
      <div class="frame"><section style="${sizes[state.viewport]}">
      <header>${l.round} ${world.round} / ${l.phases[state.phase]} <b>${l.gold} · ${me.gold}</b>
      <output class="${me.reason?'warn':''}">${status}</output><code>rev ${me.rev} / seq ${me.seq}</code></header>
      <div class="arena"><aside><h3>${l.build}</h3>${l.level} ${p.gladiatorLevel}${build}</aside>
      <aside><h3>${l.roster}</h3>${Object.values(world.players).map(x=>`<p>0${x.id+1}　${x.hp} HP</p>`).join('')}</aside></div>
      <footer><header><b>${l.shop}</b>${button(me.locked?'unlock':'lock',me.locked?l.unlock:l.lock)}
      ${button('reroll',l.reroll+' · '+me.reroll,blocked || me.locked)}</header><div class="offers">${offers}</div></footer>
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
      if (!target.dataset.action || target.disabled) return;
      const [kind,arg] = target.dataset.action.split(':');
      if (kind === 'reset') return reset(state.scenario);
      if (kind === 'error') { state.error = !state.error; return render(); }
      if (state.pending || state.phase !== 'prepare') return;
      const request = {kind,seq:me.seq+1,rev:me.rev};
      if (kind === 'buy') request.slot = Number(arg);
      if (kind === 'sell') request.key = arg;
      state.pending = request.seq;
      events.SendCustomGameEventToServer('og_command',request);
      if (state.pending) render();
    };
    events.SendCustomGameEventToServer('og_sync',{});
  }
  Object.assign(root.OpenGladiatorsUiPreview,{mount,render});
})(typeof globalThis !== 'undefined' ? globalThis : window);