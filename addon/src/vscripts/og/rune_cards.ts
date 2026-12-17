import type { School } from './catalog';
import type { Rune } from './p5';

export const directions = ['attack', 'crit', 'evasion', 'health', 'recovery', 'shield', 'rage', 'poison',
    'freeze', 'chaos', 'vulnerability', 'ultimate', 'spirits'] as const;

interface RuneCard {
    id: string;
    direction: typeof directions[number];
    tags: [School] | [School, School];
    rarity: 1 | 2 | 3;
    runes: [Rune, ...Rune[]];
}

export const runeCards: RuneCard[] = [
    {id:'rivet_drive', direction:'attack', tags:['ember'], rarity:1, runes:[
        {trigger:'attack', op:'physical', amount:51, every:3},
    ]},
    {id:'drumstep', direction:'attack', tags:['storm'], rarity:1, runes:[
        {trigger:'attack', op:'haste', amount:0.04, duration:5, stacks:4},
    ]},
    {id:'flint_eye', direction:'crit', tags:['ember'], rarity:1, runes:[
        {trigger:'start', op:'crit', amount:0.14, duration:14},
    ]},
    {id:'charged_dice', direction:'crit', tags:['storm'], rarity:1, runes:[
        {trigger:'cast', op:'spellcrit', amount:0.09, duration:6, stacks:3},
    ]},
    {id:'silk_turn', direction:'evasion', tags:['storm'], rarity:1, runes:[
        {trigger:'start', op:'evasion', amount:0.15, duration:12},
    ]},
    {id:'fog_loom', direction:'evasion', tags:['tide'], rarity:1, runes:[
        {trigger:'hurt', op:'evasion', amount:0.04, duration:4, stacks:4, cd:1},
    ]},
    {id:'callus', direction:'health', tags:['stone'], rarity:1, runes:[
        {trigger:'hurt', op:'armor', amount:0.04, duration:6, stacks:4, cd:1},
    ]},
    {id:'last_brick', direction:'health', tags:['stone'], rarity:1, runes:[
        {trigger:'low', op:'shield', amount:145, duration:4, limit:1},
    ]},
    {id:'rain_jar', direction:'recovery', tags:['tide'], rarity:1, runes:[
        {trigger:'timer', op:'heal', amount:48, interval:5},
    ]},
    {id:'root_knit', direction:'recovery', tags:['tide'], rarity:1, runes:[
        {trigger:'attack', op:'regen', amount:5, duration:5, stacks:3},
    ]},
    {id:'gate_seal', direction:'shield', tags:['stone'], rarity:1, runes:[
        {trigger:'start', op:'shield', amount:130, duration:7},
    ]},
    {id:'mortar', direction:'shield', tags:['stone'], rarity:1, runes:[
        {trigger:'attack', op:'shield', amount:53, every:3, duration:4},
    ]},
    {id:'red_fuse', direction:'rage', tags:['ember'], rarity:1, runes:[
        {trigger:'hurt', op:'rage', amount:8, cd:1},
    ]},
    {id:'bellows', direction:'rage', tags:['ember'], rarity:1, runes:[
        {trigger:'attack', op:'rage', amount:11, every:2},
    ]},
    {id:'fen_needle', direction:'poison', tags:['tide'], rarity:1, runes:[
        {trigger:'attack', op:'poison', amount:7, duration:4, stacks:3},
    ]},
    {id:'tar_splash', direction:'poison', tags:['ember'], rarity:1, runes:[
        {trigger:'hurt', op:'poison', amount:14, duration:4, cd:4},
    ]},
    {id:'sleet_clock', direction:'freeze', tags:['tide'], rarity:1, runes:[
        {trigger:'timer', op:'freeze', amount:1, duration:0.8, interval:6},
        {trigger:'freeze', op:'slow', amount:0.12, duration:3},
    ]},
    {id:'north_pin', direction:'freeze', tags:['storm'], rarity:1, runes:[
        {trigger:'attack', op:'freeze', amount:1, duration:1, every:5},
        {trigger:'freeze', op:'haste', amount:0.11, duration:4},
    ]},
    {id:'stray_arc', direction:'chaos', tags:['storm'], rarity:1, runes:[
        {trigger:'attack', op:'magical', amount:70, chance:0.25},
    ]},
    {id:'blood_wager', direction:'chaos', tags:['ember'], rarity:1, runes:[
        {trigger:'hurt', op:'loss', amount:40, chance:0.3, cd:2},
    ]},
    {id:'wedge', direction:'vulnerability', tags:['stone'], rarity:1, runes:[
        {trigger:'attack', op:'vulnerable', amount:0.03, duration:6, stacks:4},
    ]},
    {id:'scorch_brand', direction:'vulnerability', tags:['ember'], rarity:1, runes:[
        {trigger:'cast', op:'antiheal', amount:0.22, duration:4},
    ]},
    {id:'copper_coil', direction:'ultimate', tags:['storm'], rarity:1, runes:[
        {trigger:'attack', op:'mana', amount:12, every:2},
    ]},
    {id:'reed_flute', direction:'ultimate', tags:['storm'], rarity:1, runes:[
        {trigger:'start', op:'amplify', amount:0.12, duration:12},
    ]},
    {id:'cairn_cub', direction:'spirits', tags:['stone'], rarity:1, runes:[
        {trigger:'start', op:'summon', amount:155, duration:8},
    ]},
    {id:'glass_fry', direction:'spirits', tags:['tide'], rarity:1, runes:[
        {trigger:'low', op:'illusion', amount:150, duration:7, limit:1},
    ]},
    {id:'anvils_echo', direction:'attack', tags:['ember', 'stone'], rarity:2, runes:[
        {trigger:'shield', op:'physical', amount:83, cd:3},
        {trigger:'start', op:'haste', amount:0.22, duration:6},
    ]},
    {id:'needle_prism', direction:'crit', tags:['ember', 'storm'], rarity:2, runes:[
        {trigger:'attack', op:'crit', amount:0.04, duration:5, stacks:4},
        {trigger:'crit', op:'magical', amount:59, cd:2},
    ]},
    {id:'tide_slip', direction:'evasion', tags:['storm', 'tide'], rarity:2, runes:[
        {trigger:'timer', op:'evasion', amount:0.26, interval:7, duration:4},
        {trigger:'dodge', op:'poison', amount:19, duration:4, stacks:2, cd:2},
    ]},
    {id:'vein_stone', direction:'health', tags:['stone', 'tide'], rarity:2, runes:[
        {trigger:'start', op:'armor', amount:0.13, duration:11},
        {trigger:'low', op:'heal', amount:166, limit:1},
    ]},
    {id:'red_current', direction:'recovery', tags:['tide', 'ember'], rarity:2, runes:[
        {trigger:'start', op:'leech', amount:0.14, duration:12},
        {trigger:'heal', op:'rage', amount:9, cd:2},
    ]},
    {id:'sky_buckler', direction:'shield', tags:['stone', 'storm'], rarity:2, runes:[
        {trigger:'timer', op:'shield', amount:98, interval:6, duration:4},
        {trigger:'shield', op:'mana', amount:32, cd:3},
    ]},
    {id:'furnace_ribs', direction:'rage', tags:['ember', 'stone'], rarity:2, runes:[
        {trigger:'hurt', op:'rage', amount:12, cd:2},
        {trigger:'rage', op:'reflect', amount:0.2, duration:4, cd:4},
    ]},
    {id:'sour_bloom', direction:'poison', tags:['tide', 'ember'], rarity:2, runes:[
        {trigger:'cast', op:'poison', amount:16, duration:5, stacks:3},
        {trigger:'cast', op:'antiheal', amount:0.3, duration:4},
    ]},
    {id:'brine_chime', direction:'freeze', tags:['tide', 'storm'], rarity:2, runes:[
        {trigger:'cast', op:'freeze', amount:1, duration:1, cd:5},
        {trigger:'freeze', op:'magical', amount:72, cd:3},
    ]},
    {id:'wayward_star', direction:'chaos', tags:['storm', 'ember'], rarity:2, runes:[
        {trigger:'timer', op:'pure', amount:97, interval:4, chance:0.55},
        {trigger:'hurt', op:'silence', amount:1, duration:1.5, cd:6, chance:0.35},
    ]},
    {id:'kiln_crack', direction:'vulnerability', tags:['stone', 'ember'], rarity:2, runes:[
        {trigger:'hurt', op:'vulnerable', amount:0.06, duration:5, stacks:3, cd:1},
        {trigger:'low', op:'physical', amount:125, limit:1},
    ]},
    {id:'blue_tithe', direction:'ultimate', tags:['storm', 'tide'], rarity:2, runes:[
        {trigger:'heal', op:'mana', amount:24, cd:2},
        {trigger:'cast', op:'regen', amount:14, duration:4, stacks:2},
    ]},
    {id:'thunder_nest', direction:'spirits', tags:['stone', 'storm'], rarity:2, runes:[
        {trigger:'cast', op:'summon', amount:178, duration:7, cd:9},
        {trigger:'cast', op:'haste', amount:0.1, duration:5, stacks:2},
    ]},
    {id:'siege_meter', direction:'attack', tags:['ember'], rarity:3, runes:[
        {trigger:'attack', op:'purge', amount:1, every:4},
        {trigger:'attack', op:'physical', amount:120, every:4},
        {trigger:'attack', op:'haste', amount:0.05, duration:6, stacks:5},
    ]},
    {id:'glass_meridian', direction:'crit', tags:['storm'], rarity:3, runes:[
        {trigger:'start', op:'spellcrit', amount:0.32, duration:18},
        {trigger:'crit', op:'mana', amount:55, cd:2},
        {trigger:'cast', op:'magical', amount:88, cd:4},
    ]},
    {id:'moth_court', direction:'evasion', tags:['storm', 'tide'], rarity:3, runes:[
        {trigger:'start', op:'evasion', amount:0.27, duration:16},
        {trigger:'dodge', op:'illusion', amount:170, duration:6, cd:7},
        {trigger:'dodge', op:'dispel', amount:1, cd:5},
    ]},
    {id:'second_foundation', direction:'health', tags:['stone'], rarity:3, runes:[
        {trigger:'start', op:'revive', amount:270, limit:1},
        {trigger:'hurt', op:'weaken', amount:0.05, duration:6, stacks:4, cd:1},
    ]},
    {id:'well_of_noon', direction:'recovery', tags:['tide'], rarity:3, runes:[
        {trigger:'timer', op:'dispel', amount:1, interval:5},
        {trigger:'timer', op:'regen', amount:21, interval:5, duration:6, stacks:2},
        {trigger:'heal', op:'shield', amount:36, duration:3, cd:2},
    ]},
    {id:'brass_horizon', direction:'shield', tags:['stone', 'ember'], rarity:3, runes:[
        {trigger:'start', op:'shield', amount:215, duration:9},
        {trigger:'shield', op:'reflect', amount:0.26, duration:6},
        {trigger:'low', op:'shield', amount:134, duration:4, limit:1},
    ]},
    {id:'molten_pulse', direction:'rage', tags:['ember'], rarity:3, runes:[
        {trigger:'attack', op:'rage', amount:9, duration:5, stacks:4},
        {trigger:'rage', op:'leech', amount:0.05, duration:6, stacks:4},
        {trigger:'low', op:'haste', amount:0.34, duration:7, limit:1},
    ]},
    {id:'bog_crown', direction:'poison', tags:['tide'], rarity:3, runes:[
        {trigger:'attack', op:'poison', amount:13, duration:5, stacks:5},
        {trigger:'attack', op:'slow', amount:0.04, duration:5, stacks:5},
        {trigger:'low', op:'antiheal', amount:0.45, duration:6, limit:1},
    ]},
    {id:'glacier_vault', direction:'freeze', tags:['tide', 'stone'], rarity:3, runes:[
        {trigger:'hurt', op:'freeze', amount:1, duration:1.2, cd:5},
        {trigger:'freeze', op:'shield', amount:108, duration:5},
        {trigger:'shield', op:'armor', amount:0.07, duration:7, stacks:3},
    ]},
    {id:'split_comet', direction:'chaos', tags:['storm', 'ember'], rarity:3, runes:[
        {trigger:'attack', op:'stun', amount:1, chance:0.16, duration:1, cd:3},
        {trigger:'attack', op:'pure', amount:91, chance:0.28},
        {trigger:'cast', op:'illusion', amount:155, duration:6, cd:8},
    ]},
    {id:'open_seam', direction:'vulnerability', tags:['ember'], rarity:3, runes:[
        {trigger:'cast', op:'purge', amount:1, cd:5},
        {trigger:'cast', op:'vulnerable', amount:0.18, duration:5, stacks:2},
        {trigger:'timer', op:'physical', amount:93, interval:4},
    ]},
    {id:'sky_archive', direction:'ultimate', tags:['storm'], rarity:3, runes:[
        {trigger:'timer', op:'mana', amount:60, interval:5},
        {trigger:'cast', op:'amplify', amount:0.09, duration:8, stacks:3},
        {trigger:'cast', op:'pure', amount:90, cd:4},
    ]},
    {id:'twin_mounds', direction:'spirits', tags:['stone', 'tide'], rarity:3, runes:[
        {trigger:'start', op:'summon', amount:270, duration:11},
        {trigger:'low', op:'illusion', amount:240, duration:8, limit:1},
        {trigger:'low', op:'weaken', amount:0.21, duration:6, limit:1},
    ]},
    {id:'forked_feint', direction:'attack', tags:['storm'], rarity:2, runes:[
        {trigger:'start', op:'haste', amount:0.2, duration:10},
        {trigger:'attack', op:'silence', amount:1, duration:1.5, every:4},
    ]},
    {id:'hot_stamp', direction:'crit', tags:['ember'], rarity:2, runes:[
        {trigger:'start', op:'crit', amount:0.19, duration:14},
        {trigger:'crit', op:'antiheal', amount:0.33, duration:5},
    ]},
    {id:'lead_lining', direction:'health', tags:['stone'], rarity:2, runes:[
        {trigger:'start', op:'save', amount:112, limit:1},
        {trigger:'low', op:'armor', amount:0.19, duration:6, limit:1},
    ]},
    {id:'thorn_wall', direction:'shield', tags:['stone'], rarity:2, runes:[
        {trigger:'hurt', op:'shield', amount:74, duration:3, cd:5},
        {trigger:'shield', op:'weaken', amount:0.13, duration:4},
    ]},
    {id:'angry_spark', direction:'rage', tags:['ember'], rarity:2, runes:[
        {trigger:'cast', op:'rage', amount:19, duration:6},
        {trigger:'rage', op:'magical', amount:90, cd:4},
    ]},
    {id:'spore_sail', direction:'poison', tags:['tide'], rarity:2, runes:[
        {trigger:'timer', op:'poison', amount:17, duration:5, stacks:2, interval:4},
        {trigger:'hurt', op:'slow', amount:0.12, duration:4, cd:3},
    ]},
    {id:'ice_bind', direction:'freeze', tags:['tide'], rarity:2, runes:[
        {trigger:'attack', op:'slow', amount:0.04, duration:5, stacks:4},
        {trigger:'attack', op:'freeze', amount:1, duration:1.2, every:4},
    ]},
    {id:'crooked_path', direction:'chaos', tags:['storm'], rarity:2, runes:[
        {trigger:'cast', op:'stun', amount:1, duration:1.3, chance:0.45, cd:4},
        {trigger:'hurt', op:'haste', amount:0.08, duration:6, stacks:3, chance:0.5},
    ]},
    {id:'chalk_circle', direction:'vulnerability', tags:['stone'], rarity:2, runes:[
        {trigger:'timer', op:'vulnerable', amount:0.15, duration:4, interval:7},
        {trigger:'attack', op:'pure', amount:44, every:3},
    ]},
    {id:'static_pool', direction:'ultimate', tags:['storm'], rarity:2, runes:[
        {trigger:'hurt', op:'mana', amount:16, cd:1},
        {trigger:'cast', op:'shield', amount:80, duration:4, cd:4},
    ]},
    {id:'undertow_mask', direction:'spirits', tags:['tide'], rarity:2, runes:[
        {trigger:'timer', op:'illusion', amount:175, duration:6, interval:8},
        {trigger:'hurt', op:'leech', amount:0.04, duration:5, stacks:3, cd:1},
    ]},
    {id:'soap_root', direction:'recovery', tags:['tide'], rarity:2, runes:[
        {trigger:'low', op:'dispel', amount:1, limit:1},
        {trigger:'low', op:'regen', amount:28, duration:6, limit:1},
    ]},
    {id:'heel_spike', direction:'attack', tags:['stone'], rarity:1, runes:[
        {trigger:'hurt', op:'physical', amount:31, cd:2},
    ]},
    {id:'hook_line', direction:'attack', tags:['ember', 'tide'], rarity:1, runes:[
        {trigger:'attack', op:'leech', amount:0.04, duration:4, stacks:3},
        {trigger:'attack', op:'physical', amount:34, every:4},
    ]},
    {id:'hail_hammer', direction:'attack', tags:['storm', 'stone'], rarity:2, runes:[
        {trigger:'attack', op:'stun', amount:1, duration:0.7, every:5},
        {trigger:'freeze', op:'physical', amount:111, cd:2},
    ]},
    {id:'war_shuttle', direction:'attack', tags:['ember', 'storm'], rarity:3, runes:[
        {trigger:'dodge', op:'haste', amount:0.28, duration:5},
        {trigger:'start', op:'evasion', amount:0.17, duration:12},
        {trigger:'attack', op:'pure', amount:56, every:2},
    ]},
    {id:'silver_sight', direction:'crit', tags:['storm'], rarity:1, runes:[
        {trigger:'timer', op:'crit', amount:0.22, duration:3, interval:6},
    ]},
    {id:'blood_lens', direction:'crit', tags:['ember', 'tide'], rarity:1, runes:[
        {trigger:'hurt', op:'crit', amount:0.04, duration:5, stacks:4},
        {trigger:'crit', op:'heal', amount:40, cd:3},
    ]},
    {id:'brass_tooth', direction:'crit', tags:['stone', 'ember'], rarity:2, runes:[
        {trigger:'start', op:'shield', amount:50, duration:4},
        {trigger:'shield', op:'crit', amount:0.19, duration:6},
        {trigger:'crit', op:'shield', amount:72, duration:4, cd:4},
    ]},
    {id:'scarlet_ladder', direction:'crit', tags:['ember'], rarity:3, runes:[
        {trigger:'timer', op:'crit', amount:0.09, duration:10, stacks:4, interval:3},
        {trigger:'crit', op:'vulnerable', amount:0.08, duration:6, stacks:3},
        {trigger:'crit', op:'pure', amount:80, cd:2},
    ]},
    {id:'reed_sway', direction:'evasion', tags:['storm'], rarity:1, runes:[
        {trigger:'attack', op:'evasion', amount:0.04, duration:5, stacks:3},
    ]},
    {id:'dew_skater', direction:'evasion', tags:['storm', 'tide'], rarity:1, runes:[
        {trigger:'hurt', op:'heal', amount:17, cd:3},
        {trigger:'heal', op:'evasion', amount:0.09, duration:4, stacks:2},
        {trigger:'dodge', op:'heal', amount:45, cd:4},
    ]},
    {id:'needle_waltz', direction:'evasion', tags:['storm'], rarity:2, runes:[
        {trigger:'cast', op:'evasion', amount:0.21, duration:5},
        {trigger:'dodge', op:'physical', amount:104, cd:2},
    ]},
    {id:'hollow_bell', direction:'evasion', tags:['storm', 'stone'], rarity:2, runes:[
        {trigger:'shield', op:'evasion', amount:0.2, duration:5},
        {trigger:'dodge', op:'silence', amount:1, duration:2, cd:4},
    ]},
    {id:'vanishing_road', direction:'evasion', tags:['storm'], rarity:3, runes:[
        {trigger:'low', op:'evasion', amount:0.41, duration:6, limit:1},
        {trigger:'dodge', op:'pure', amount:95, cd:1},
        {trigger:'low', op:'illusion', amount:190, duration:6, limit:1},
    ]},
    {id:'steady_heart', direction:'health', tags:['tide'], rarity:1, runes:[
        {trigger:'hurt', op:'regen', amount:6, duration:5, stacks:3, cd:1},
    ]},
    {id:'skin_tax', direction:'health', tags:['ember', 'stone'], rarity:1, runes:[
        {trigger:'hurt', op:'reflect', amount:0.11, duration:4},
        {trigger:'low', op:'armor', amount:0.11, duration:6, limit:1},
    ]},
    {id:'moss_bed', direction:'health', tags:['tide'], rarity:2, runes:[
        {trigger:'heal', op:'armor', amount:0.06, duration:6, stacks:4},
        {trigger:'timer', op:'heal', amount:48, interval:4},
    ]},
    {id:'redoubt_oath', direction:'health', tags:['stone', 'ember'], rarity:3, runes:[
        {trigger:'start', op:'save', amount:190, limit:1},
        {trigger:'low', op:'dispel', amount:1, limit:1},
        {trigger:'low', op:'reflect', amount:0.28, duration:7, limit:1},
    ]},
    {id:'marrow_tap', direction:'recovery', tags:['ember'], rarity:1, runes:[
        {trigger:'attack', op:'heal', amount:33, every:3},
    ]},
    {id:'thaw_spring', direction:'recovery', tags:['tide', 'storm'], rarity:1, runes:[
        {trigger:'freeze', op:'heal', amount:63, cd:2},
        {trigger:'cast', op:'slow', amount:0.11, duration:3},
    ]},
    {id:'balm_cache', direction:'recovery', tags:['stone'], rarity:2, runes:[
        {trigger:'shield', op:'heal', amount:62, cd:3},
        {trigger:'shield', op:'regen', amount:11, duration:5, stacks:2},
    ]},
    {id:'fever_pitch', direction:'recovery', tags:['tide', 'ember'], rarity:3, runes:[
        {trigger:'low', op:'leech', amount:0.32, duration:8, limit:1},
        {trigger:'heal', op:'amplify', amount:0.04, duration:5, stacks:5},
        {trigger:'timer', op:'magical', amount:92, interval:4},
    ]},
    {id:'bubble_wrap', direction:'shield', tags:['tide'], rarity:1, runes:[
        {trigger:'heal', op:'shield', amount:42, duration:3, cd:2},
    ]},
    {id:'sand_glass', direction:'shield', tags:['stone', 'storm'], rarity:1, runes:[
        {trigger:'dodge', op:'shield', amount:58, duration:4, cd:3},
        {trigger:'start', op:'evasion', amount:0.09, duration:10},
    ]},
    {id:'slate_spring', direction:'shield', tags:['stone'], rarity:2, runes:[
        {trigger:'attack', op:'armor', amount:0.05, duration:6, stacks:3},
        {trigger:'attack', op:'shield', amount:71, every:3, duration:4},
    ]},
    {id:'bastion_tide', direction:'shield', tags:['stone', 'tide'], rarity:3, runes:[
        {trigger:'timer', op:'shield', amount:130, interval:5, duration:5},
        {trigger:'shield', op:'dispel', amount:1, cd:5},
        {trigger:'shield', op:'haste', amount:0.14, duration:6, stacks:2},
    ]},
    {id:'spark_bite', direction:'rage', tags:['ember'], rarity:1, runes:[
        {trigger:'start', op:'rage', amount:14, duration:8},
        {trigger:'rage', op:'physical', amount:38, cd:3},
    ]},
    {id:'hot_coals', direction:'rage', tags:['ember', 'stone'], rarity:1, runes:[
        {trigger:'shield', op:'rage', amount:8, duration:5, stacks:3},
        {trigger:'rage', op:'armor', amount:0.04, duration:6, stacks:3},
    ]},
    {id:'copper_roar', direction:'rage', tags:['storm'], rarity:2, runes:[
        {trigger:'crit', op:'rage', amount:15, duration:5},
        {trigger:'rage', op:'haste', amount:0.11, duration:5, stacks:3},
    ]},
    {id:'blood_deluge', direction:'rage', tags:['ember', 'tide'], rarity:3, runes:[
        {trigger:'timer', op:'rage', amount:13, interval:4, duration:5, stacks:2},
        {trigger:'rage', op:'heal', amount:92, cd:3},
        {trigger:'rage', op:'antiheal', amount:0.33, duration:4},
    ]},
    {id:'bitter_bark', direction:'poison', tags:['tide'], rarity:1, runes:[
        {trigger:'start', op:'poison', amount:13, duration:6},
    ]},
    {id:'nettle_mat', direction:'poison', tags:['tide', 'stone'], rarity:1, runes:[
        {trigger:'shield', op:'poison', amount:14, duration:4, stacks:2},
        {trigger:'start', op:'shield', amount:61, duration:5},
    ]},
    {id:'vipers_mark', direction:'poison', tags:['ember'], rarity:2, runes:[
        {trigger:'crit', op:'poison', amount:21, duration:5, stacks:3},
        {trigger:'attack', op:'crit', amount:0.04, duration:5, stacks:3},
    ]},
    {id:'winter_mold', direction:'poison', tags:['tide', 'storm'], rarity:3, runes:[
        {trigger:'timer', op:'freeze', amount:1, interval:5, duration:1},
        {trigger:'freeze', op:'poison', amount:24, duration:6, stacks:2},
        {trigger:'freeze', op:'weaken', amount:0.24, duration:4},
    ]},
    {id:'cold_snap_ring', direction:'freeze', tags:['stone'], rarity:1, runes:[
        {trigger:'low', op:'freeze', amount:1, duration:1.4, limit:1},
        {trigger:'low', op:'physical', amount:64, limit:1},
    ]},
    {id:'snow_latch', direction:'freeze', tags:['tide', 'stone'], rarity:1, runes:[
        {trigger:'shield', op:'freeze', amount:1, duration:0.9, cd:5},
        {trigger:'freeze', op:'mana', amount:26},
    ]},
    {id:'ice_needle', direction:'freeze', tags:['storm'], rarity:2, runes:[
        {trigger:'crit', op:'freeze', amount:1, duration:1.2, cd:4},
        {trigger:'freeze', op:'vulnerable', amount:0.17, duration:5},
    ]},
    {id:'deep_winter', direction:'freeze', tags:['tide', 'storm'], rarity:3, runes:[
        {trigger:'attack', op:'slow', amount:0.05, duration:6, stacks:5},
        {trigger:'attack', op:'freeze', amount:1, every:4, duration:1},
        {trigger:'freeze', op:'pure', amount:104, cd:3},
    ]},
    {id:'loose_screw', direction:'chaos', tags:['stone', 'storm'], rarity:1, runes:[
        {trigger:'hurt', op:'shield', amount:75, chance:0.3, duration:3, cd:3},
        {trigger:'hurt', op:'magical', amount:35, chance:0.3, cd:2},
    ]},
    {id:'six_sparks', direction:'chaos', tags:['ember'], rarity:2, runes:[
        {trigger:'attack', op:'amplify', amount:0.07, duration:7, stacks:3, chance:0.4},
        {trigger:'cast', op:'purge', amount:1, chance:0.55},
    ]},
    {id:'shard_rain', direction:'chaos', tags:['stone', 'tide'], rarity:3, runes:[
        {trigger:'timer', op:'physical', amount:90, interval:3, chance:0.65},
        {trigger:'timer', op:'poison', amount:22, interval:4, chance:0.6, duration:5, stacks:2},
        {trigger:'timer', op:'stun', amount:1, duration:1, interval:5, chance:0.55},
    ]},
    {id:'lantern_oil', direction:'vulnerability', tags:['ember'], rarity:1, runes:[
        {trigger:'start', op:'vulnerable', amount:0.16, duration:7},
    ]},
    {id:'hairline', direction:'vulnerability', tags:['storm', 'stone'], rarity:1, runes:[
        {trigger:'dodge', op:'vulnerable', amount:0.1, duration:5, stacks:2},
        {trigger:'hurt', op:'weaken', amount:0.08, duration:3},
    ]},
    {id:'iron_mold', direction:'vulnerability', tags:['stone'], rarity:2, runes:[
        {trigger:'shield', op:'vulnerable', amount:0.13, duration:5, stacks:2},
        {trigger:'timer', op:'shield', amount:66, interval:6, duration:4},
    ]},
    {id:'salt_wound', direction:'vulnerability', tags:['ember', 'tide'], rarity:3, runes:[
        {trigger:'crit', op:'purge', amount:1, cd:4},
        {trigger:'crit', op:'vulnerable', amount:0.15, duration:4},
        {trigger:'crit', op:'loss', amount:67, cd:2},
        {trigger:'start', op:'crit', amount:0.23, duration:16},
    ]},
    {id:'echo_tax', direction:'ultimate', tags:['ember'], rarity:1, runes:[
        {trigger:'cast', op:'mana', amount:21, cd:3},
    ]},
    {id:'mute_string', direction:'ultimate', tags:['storm', 'stone'], rarity:1, runes:[
        {trigger:'hurt', op:'spellcrit', amount:0.04, duration:5, stacks:3},
        {trigger:'cast', op:'silence', amount:1, duration:1, cd:6},
    ]},
    {id:'storm_ledger', direction:'ultimate', tags:['storm'], rarity:2, runes:[
        {trigger:'dodge', op:'mana', amount:52, cd:2},
        {trigger:'cast', op:'evasion', amount:0.22, duration:5},
    ]},
    {id:'clay_pod', direction:'spirits', tags:['stone'], rarity:1, runes:[
        {trigger:'hurt', op:'summon', amount:145, cd:10, limit:2, duration:6},
    ]},
    {id:'smoke_face', direction:'spirits', tags:['ember', 'storm'], rarity:1, runes:[
        {trigger:'crit', op:'illusion', amount:134, duration:5, cd:8},
        {trigger:'start', op:'crit', amount:0.09, duration:10},
    ]},
    {id:'pearl_rookery', direction:'spirits', tags:['tide'], rarity:2, runes:[
        {trigger:'timer', op:'shield', amount:58, interval:5, duration:3},
        {trigger:'shield', op:'summon', amount:160, duration:7, cd:8},
        {trigger:'shield', op:'amplify', amount:0.06, duration:7, stacks:3},
    ]},
];
