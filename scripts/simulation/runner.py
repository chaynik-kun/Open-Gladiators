from __future__ import annotations

import csv
import hashlib
import io
import json
import os
import subprocess
from collections import Counter
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Callable, Iterable

HERE = Path(__file__).resolve().parent
ADDON = HERE.parents[1] / 'addon'


def lua_hash():
    root = ADDON / os.getenv('OG_SIM_LUA', 'game/scripts/vscripts')
    digest = hashlib.sha256()
    for path in sorted(HERE.glob('*.lua')):
        digest.update(path.name.encode())
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    for path in sorted(root.rglob('*.lua')):
        digest.update(path.relative_to(root).as_posix().encode())
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


@dataclass(frozen=True)
class SimulationConfig:
    matches: int = 20
    seed: int = 1
    players: int = 8
    economy_ops: int = 0
    duels: int = 0
    mode: str = 'engine'

    def __post_init__(self) -> None:
        if self.mode not in ('engine', 'simple'):
            raise ValueError('invalid combat mode')
        if self.seed < 0 or self.seed + self.matches > 2**31:
            raise ValueError("seed range outside int32")
        if self.matches < 1:
            raise ValueError("matches must be positive")
        if not 2 <= self.players <= 8:
            raise ValueError("players must be between 2 and 8")
        if self.economy_ops < 0 or self.duels < 0:
            raise ValueError("workload hooks cannot be negative")


@dataclass
class SimulationResult:
    config: dict[str, int | str]
    metrics: dict[str, Any]
    events: list[dict[str, Any]]
    replay_hash: str
    contract: dict[str, Any]


def metrics(events, config):
    failed = [e['seed'] for e in events if e['type'] == 'failure']
    excluded = set(failed)
    counts = Counter()
    groups = {key: Counter() for key in (
        'combat', 'adapter', 'stock_casts', 'casts_by_source',
        'purchases', 'sales', 'pairs', 'winning_pairs', 'cards', 'winning_cards', 'strategies', 'strategy_wins', 'hybrid', 'progression',
        'gold', 'durations', 'exhaustion', 'economy_sources', 'school_levels', 'bonuses')}
    for e in events:
        if e.get('seed') in excluded:
            continue
        kind, data = e['type'], e['data']
        if kind == 'combat_diagnostic':
            counts['combat_diagnostics'] += 1
        elif kind == 'finish':
            counts['matches_completed'] += 1
            counts['rounds'] += e['round']
        elif kind == 'duel':
            counts['duels'] += 1
            for key in ('combat', 'adapter', 'stock_casts', 'casts_by_source'):
                groups[key].update(data.get(key, {}))
            counts['damage'] += data['damage_a'] + data['damage_b']
            groups['durations'][str(data['duration'])] += 1
        elif kind == 'pool':
            counts['pool_checks'] += 1
            groups['exhaustion'].update(data['exhausted'].keys())
        elif kind == 'seat':
            groups['strategies'][data['strategy']] += 1
            from itertools import combinations
            for pair in combinations(sorted(data['build']), 2):
                key = '+'.join(pair)
                groups['pairs'][key] += 1
                if data['won']:
                    groups['winning_pairs'][key] += 1
            groups['cards'].update(data['build'])
            groups['hybrid'].update(data['hybrid'])
            if data['won']:
                groups['strategy_wins'][data['strategy']] += 1
                groups['winning_cards'].update(data['build'])
            progress = data['progression']
            groups['progression'][str(progress['gladiatorLevel'])] += 1
            groups['school_levels'].update(progress['levels'])
            groups['bonuses'].update(progress['bonuses'])
            groups['gold'][str(data['gold'])] += 1
            for op in data['log'].values():
                counts['economy_ops'] += 1
                if op['source'] in ('card_buy', 'card_sell'):
                    groups['purchases' if op['source']=='card_buy' else 'sales'][op['cardId']] += 1
                groups['economy_sources'][op['source']] += 1
                if op['reason'] == 'interest':
                    counts['interest'] += op['delta']
    totals = {k: counts[k] for k in ('matches_completed', 'rounds', 'duels', 'damage',
                                     'pool_checks', 'economy_ops', 'interest', 'combat_diagnostics')}
    return {**totals, **{k: dict(v) for k, v in groups.items()}, 'failure_seeds': failed,
            'economy_ops_requested': config.economy_ops, 'duels_requested': config.duels,
            'workload_met': counts['economy_ops'] >= config.economy_ops and counts['duels'] >= config.duels,
            'average_rounds': counts['rounds'] / max(1, counts['matches_completed'])}


class SimulationRunner:
    def __init__(self, config: SimulationConfig):
        self.config = config

    def run(self):
        c = self.config
        command = ['luajit', str(HERE / 'match.lua'), str(c.seed), str(c.matches), str(c.players), c.mode]
        model = 'Core' if c.mode == 'simple' else 'Combat + EngineDuel'
        contract = {'engine_equivalence': 'not_claimed', 'model': 'LuaJIT Match + ' + model,
                    'lua_sha256': lua_hash()}
        events = [{'type': 'config', 'data': asdict(c), 'contract': contract}]
        with subprocess.Popen(command, cwd=ADDON, stdout=subprocess.PIPE,
                              encoding='utf-8') as process:
            assert process.stdout is not None
            for line in process.stdout:
                events.append(json.loads(line))
            if process.wait():
                raise RuntimeError(f'LuaJIT failed near seed {events[-1].get("seed", c.seed)}')
        ends = [e['seed'] for e in events if e['type'] in ('failure', 'finish')]
        if ends != list(range(c.seed, c.seed+c.matches)):
            raise RuntimeError('incomplete LuaJIT stream')
        digest = hashlib.sha256()
        for e in events:
            digest.update(json.dumps(e, sort_keys=True, separators=(',', ':')).encode() + b'\n')
        return SimulationResult(asdict(c), metrics(events, c), events, digest.hexdigest(), contract)

    @classmethod
    def replay(cls, events: Iterable[dict[str, Any]]):
        records = list(events)
        if not records or records[0]['type'] != 'config':
            raise ValueError('missing replay config')
        if records[0]['contract']['lua_sha256'] != lua_hash():
            raise ValueError('Lua build changed since recording')
        result = cls(SimulationConfig(**records[0]['data'])).run()
        if result.events != records:
            raise ValueError('event stream does not match deterministic replay')
        return result


def minimize_seed(start_seed: int, fails: Callable[[int], bool]) -> int:
    if start_seed < 0 or not fails(start_seed):
        raise ValueError("start_seed must be nonnegative and failing")
    return next(seed for seed in range(start_seed + 1) if fails(seed))


def render_json(result: SimulationResult) -> str:
    return json.dumps(vars(result), sort_keys=True, separators=(",", ":"))


def render_csv(result: SimulationResult) -> str:
    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=list(result.metrics))
    writer.writeheader()
    writer.writerow({k: json.dumps(v, sort_keys=True) for k, v in result.metrics.items()})
    return stream.getvalue()
