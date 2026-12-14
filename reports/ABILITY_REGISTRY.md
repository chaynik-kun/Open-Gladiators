# Open Gladiators — аудит phase-1-complete

ID служит техническим названием. Источник всех строк: addon/src/vscripts/og/catalog.ts и combat.ts. CONFIRMED означает наличие в локальном коде, не соответствие внешней игре. Требование школы 0, ранг карты 1–3. Для собственных активных карт без случайного броска нужны мана, готовность и подходящая цель. База × (1 + 0.45 × (ранг−1)) × бонус выбранной школы (1/1.12/1.24 при 0–1/2/3+ разных картах). Пассивные vigor, pace, fury: база × ранг на бой, один вклад на источник. Strike, burst, interrupt и drain магические: противодействие MR и щиты; burst задевает призыв на 65%, drain лечит на 55% потери, interrupt оглушает на 0.65 + 0.15 × ранг секунд. Mend ограничен максимумом HP, guard даёт щит на 3 с, summon требует свободного места. Параметры native, наложение и длительность зависят от версии движка (PARTIAL, точные цифры UNKNOWN); применяется уровень карты. Нули не подменяют неизвестные параметры.

ID | Школа | Класс | Эффект | База | КД с | Мана | Дальность
---|---|---|---|---|---|---|---
cinder|ember|skill|strike|83|4|25|600
flare|ember|skill|burst|135|7|45|500
igneous_edge|ember|item|fury|15|0|0|0
furnace|ember|artifact|burst|215|10|60|420
emberfang|ember|skill|drain|105|6|35|380
spring|tide|skill|mend|90|5|30|0
undertow|tide|skill|drain|92|5|40|600
kelp_mail|tide|item|vigor|110|0|0|0
deluge|tide|artifact|mend|230|10|55|0
riptide|tide|skill|strike|132|6|35|670
spark|storm|skill|strike|66|3|22|700
gale|storm|skill|interrupt|55|7|35|610
windstep|storm|item|pace|24|0|0|0
thunderhead|storm|artifact|interrupt|130|10|60|720
crosswind|storm|skill|burst|98|5|36|510
rampart|stone|skill|guard|75|5|25|0
faultline|stone|skill|burst|143|8|45|420
granite_plate|stone|item|vigor|130|0|0|0
monolith|stone|artifact|guard|195|9|52|0
shard|stone|skill|strike|123|6|36|540
sentinel|stone|skill|summon|220|11|45|0
mistling|tide|artifact|summon|340|12|55|0
sven_storm_bolt|stone|native|target|?|?|?|?
zuus_lightning_bolt|storm|native|target|?|?|?|?
vengefulspirit_magic_missile|ember|native|target|?|?|?|?
lina_light_strike_array|ember|native|point|?|?|?|?
slardar_slithereen_crush|stone|native|radius|?|?|?|?
axe_battle_hunger|stone|native|target|?|?|?|?
tiny_avalanche|stone|native|point|?|?|?|?
ember_spirit_searing_chains|ember|native|radius|?|?|?|?
dragon_knight_breathe_fire|ember|native|point|?|?|?|?
drow_ranger_wave_of_silence|storm|native|point|?|?|?|?
windrunner_shackleshot|storm|native|target|?|?|?|?
razor_plasma_field|storm|native|radius|?|?|?|?
tidehunter_gush|tide|native|target|?|?|?|?
morphling_waveform|tide|native|point|?|?|?|?
## CUSTOM_RULE · schools.ts (локально, временные параметры)

Две разные карты школы, без зависимости от ранга и алтаря. Пассивы один раз на дуэль: storm highwire +22 п.п. крита атак (×2), slipstream +12 п.п. уклонения; tide brine 20% вампиризма атак (лечение у источника удара); stone strata −20% физического после брони. Ember kiln: каждое попадание по основному противнику +18 чистого, kiln_ash два тика по 20 магического через 1 и 2 с, повтор обновляет число тиков без сдвига ближайшего. Учитываются щиты, сопротивления и контрмеры ниже. Активные карты и контроль — таблица выше.
Storm 3 arc — 50% при попадании, 40 магического, КД 2 с, максимум 6. Stone 3 recoil — при получении разрешающего проки урона от соперника 24 физического в ответ, КД 1 с, без крита, вампиризма и повторного отражения.
Все контрмеры пассивны с уровня 3, один вклад на бой. CUSTOM_RULE.

Школа | ID | цель | эффект
---|---|---|---
ember | salt | лечение, brine, drain, экстренное восстановление врага | −40% после усиления
ember | crack | новые щиты противника | ×0.75
stone | ground | шанс критов врага | ×0.5
stone | pin | уклонение врага | ×0.5
tide | mist | входящий магический | −20% после MR
tide | wash | входящий periodic | −20 п.п. дополнительно
storm | static | броски subscribe противника | ×0.75 даже при базе 1

Щиты и лечение сейвов подчиняются общим правилам, сам порог HP не отменяется. bypassDefense обходит mist/wash. blockedHealing — расчётная потеря до ограничения максимумом HP при единственном salt, не потеря фактического HP. Для шанса не моделируется альтернативный исход.
CUSTOM_RULE · schools.ts. После щитов при остатке ≥ HP живого бойца проверяются по убыванию приоритета:

1. Stone 3 bedrock (20): один раз за бой, оставить 1 HP, 100% снижения последующего урона на 1 с.
2. Tide 3 backflow (10): два заряда, КД 8 с, оставить 1 HP, запросить 120 лечения после фиксации HP (72 против salt).

Первый успех расходует заряд синхронно, остальные пропускаются. HP loss исключён, bypassDefense проходит временную защиту. ON_SAVE_COMMIT отделяет лечение от фильтра: до списания HP оно было бы преждевременным. saves и savedDamage у защитника по ID сейва (расчёт включая излишек); prevented остаётся у входящего источника, не складывать. Нет воскрешения, ожидания или отдельного определения победителя.

Stone 3 brace — при пересечении 25% вниз без смертельного сейва щит 100 на 3 с один раз (75 против crack, шанс ×0.75 против static). Повторное создание дуэли сбрасывает заряды и подписки.
