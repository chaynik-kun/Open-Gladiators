"""Детерминированная модель баланса на контрактах addon/og."""

from __future__ import annotations

import csv
import hashlib
import io
import json
import random
from dataclasses import asdict, dataclass
from typing import Any, Callable, Iterable

CONTRACT = {
    "engine_equivalence": "not_claimed",
    "model": "python deterministic contract model",
    "source_contracts": [
        "addon/src/vscripts/og/economy.ts: Economy.balance/credit/spend/bankInterest",
        "addon/src/vscripts/og/shop.ts: Shop.roll/buy",
        "addon/src/vscripts/og/match.ts: Match.advance/resolve/settle",
        "addon/src/vscripts/og/catalog.ts: rules and card prices",
    ],
}


@dataclass(frozen=True)
class SimulationConfig:
    matches: int = 20
    seed: int = 1
    players: int = 8
    economy_ops: int = 0
    duels: int = 0

    def __post_init__(self) -> None:
        if self.matches < 1:
            raise ValueError("matches must be positive")
        if not 2 <= self.players <= 8:
            raise ValueError("players must be between 2 and 8")
        if self.economy_ops < 0 or self.duels < 0:
            raise ValueError("workload hooks cannot be negative")


@dataclass
class SimulationResult:
    config: dict[str, int]
    metrics: dict[str, Any]
    events: list[dict[str, Any]]
    replay_hash: str
    contract: dict[str, Any]


class EconomyModel:
    """Экономика следует правилам публичного Economy-контракта."""

    def __init__(self, initial: int = 400, income: int = 250, rate: float = 0.05, cap: int = 1000):
        self.gold = initial
        self.income = income
        self.rate = rate
        self.cap = cap
        self.seen: set[str] = set()
        self.operations = 0

    def _apply(self, source: str, identifier: int, delta: int) -> bool:
        key = f"{source}:{identifier}"
        if key in self.seen or self.gold + delta < 0:
            return False
        self.seen.add(key)
        self.gold += delta
        self.operations += 1
        return True

    def credit(self, source: str, identifier: int, amount: int) -> bool:
        return self._apply(source, identifier, amount)

    def spend(self, source: str, identifier: int, amount: int) -> bool:
        if amount < 0 or self.gold < amount:
            return False
        return self._apply(source, identifier, -amount)

    def interest(self, round_number: int) -> int:
        amount = int(min(self.gold, self.cap) * self.rate)
        return amount if amount > 0 and self._apply("bank_interest", round_number, amount) else 0


class SimulationRunner:
    """Runs deterministic economy, shop and match lifecycle model fixtures."""

    def __init__(self, config: SimulationConfig):
        self.config = config

    def run(self) -> SimulationResult:
        events: list[dict[str, Any]] = []
        winner_counts = [0] * self.config.players
        rounds_total = 0
        duels_total = 0
        economy_ops = 0
        gold_endings: list[int] = []

        for match_index in range(self.config.matches):
            seed = self.config.seed + match_index
            match_rng = random.Random(seed)
            event(events, match_index, 0, "match_start", {"seed": seed, "players": self.config.players})
            economies = [EconomyModel() for _ in range(self.config.players)]
            hp = [40] * self.config.players
            wins = [0] * self.config.players
            previous: tuple[int, int] | None = None
            round_number = 0

            while sum(value > 0 for value in hp) > 1 and round_number < 24:
                round_number += 1
                event(events, match_index, round_number, "prepare", {})
                for player, economy in enumerate(economies):
                    offers = ["common"] * 3
                    event(events, match_index, round_number, "shop_roll", {"player": player, "offers": offers})
                    if economy.spend("card_buy", round_number * 10, 100):
                        event(events, match_index, round_number, "buy", {"player": player, "slot": 1, "cost": 100})
                alive = [i for i, value in enumerate(hp) if value > 0]
                pve = round_number == 1 or round_number % 5 == 0
                duels: list[tuple[int, int | None]] = []
                while alive:
                    a = alive.pop(0)
                    b = None
                    if not pve and alive:
                        choices = [i for i in range(len(alive)) if previous != (a, alive[i]) and previous != (alive[i], a)]
                        b = alive.pop(choices[0] if choices else 0)
                        previous = (a, b)
                    duels.append((a, b))
                event(events, match_index, round_number, "battle_start", {"duels": duels})
                for duel_index, (a, b) in enumerate(duels):
                    victor = -1 if b is None else (a if match_rng.random() < 0.5 else b)
                    if b is None:
                        hp[a] = max(0, hp[a] - 3)
                        economies[a].credit("round_income", round_number * 100 + a, 250)
                    else:
                        loser = b if victor == a else a
                        wins[victor] += 1
                        hp[loser] = max(0, hp[loser] - 6 - round_number // 3)
                        for pid in (a, b):
                            source = "battle_win" if pid == victor else "round_income"
                            amount = 50 if pid == victor else 250
                            economies[pid].credit(source, round_number * 100 + pid, amount)
                    event(events, match_index, round_number, "duel_resolved", {"duel": duel_index + 1, "a": a, "b": b, "victor": victor})
                    duels_total += 1
                for economy in economies:
                    economy.interest(round_number)
                economy_ops += sum(economy.operations for economy in economies)
                gold_endings.extend(economy.gold for economy in economies)
                event(events, match_index, round_number, "round_settled", {"alive": sum(value > 0 for value in hp)})
            ranked = sorted(range(self.config.players), key=lambda p: (-hp[p], -wins[p], p))
            winner_counts[ranked[0]] += 1
            rounds_total += round_number
            event(events, match_index, round_number, "match_finished", {"winner": ranked[0], "rounds": round_number})

        economy_hook_executed = False
        if self.config.economy_ops:
            hook = EconomyModel()
            for operation in range(self.config.economy_ops):
                if operation % 2:
                    hook.credit("benchmark", operation, 1)
                else:
                    hook.spend("benchmark", operation, 1)
            economy_ops += self.config.economy_ops
            economy_hook_executed = True
        duel_hook_executed = False
        if self.config.duels:
            # Хук проверяет генерацию исходов, а не эквивалент движкового боя
            duel_rng = random.Random(self.config.seed ^ 0x5EED)
            for _ in range(self.config.duels):
                duel_rng.randrange(2)
            duel_hook_executed = True

        digest = hash_events(events)
        metrics = {
            "matches_requested": self.config.matches,
            "matches_completed": self.config.matches,
            "players_per_match": self.config.players,
            "duels": duels_total,
            "average_rounds": rounds_total / self.config.matches,
            "economy_ops": economy_ops,
            "average_ending_gold": sum(gold_endings) / len(gold_endings) if gold_endings else 0,
            "winner_counts": winner_counts,
            "economy_ops_requested": self.config.economy_ops,
            "duels_requested": self.config.duels,
            "workload_hooks_executed": economy_hook_executed or duel_hook_executed,
            "economy_hook_executed": economy_hook_executed,
            "duel_hook_executed": duel_hook_executed,
        }
        return SimulationResult(asdict(self.config), metrics, events, digest, CONTRACT.copy())

    @classmethod
    def replay(cls, events: Iterable[dict[str, Any]]) -> SimulationResult:
        records = list(events)
        starts = [row for row in records if row["type"] == "match_start"]
        if not starts:
            raise ValueError("replay has no match_start event")
        players = starts[0]["data"]["players"]
        config = SimulationConfig(matches=len(starts), seed=starts[0]["data"]["seed"], players=players)
        regenerated = cls(config).run()
        if regenerated.events != records:
            raise ValueError("event stream does not match deterministic replay")
        return regenerated


def event(events: list[dict[str, Any]], match: int, round_number: int, kind: str, data: dict[str, Any]) -> None:
    events.append({"seq": len(events), "match": match, "round": round_number, "type": kind, "data": data})


def hash_events(events: Iterable[dict[str, Any]]) -> str:
    encoded = json.dumps(list(events), sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(encoded).hexdigest()


def minimize_seed(start_seed: int, fails: Callable[[int], bool]) -> int:
    if start_seed < 0 or not fails(start_seed):
        raise ValueError("start_seed must be nonnegative and failing")
    return next(seed for seed in range(start_seed + 1) if fails(seed))


def render_json(result: SimulationResult) -> str:
    return json.dumps(asdict(result), sort_keys=True, indent=2)


def render_csv(result: SimulationResult) -> str:
    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=list(result.metrics))
    writer.writeheader()
    writer.writerow(result.metrics)
    return stream.getvalue()
