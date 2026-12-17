"""CLI для воспроизводимых офлайн-отчётов симуляции."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .runner import SimulationConfig, SimulationRunner, render_csv


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=("engine", "simple"), default="engine")
    parser.add_argument("--matches", type=int, default=20)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--players", type=int, default=8)
    parser.add_argument("--economy-ops", type=int, default=0)
    parser.add_argument("--duels", type=int, default=0)
    parser.add_argument("--format", choices=("json", "csv", "both"), default="json")
    parser.add_argument("--out", type=Path, default=Path("simulation-report"))
    args = parser.parse_args()

    result = SimulationRunner(SimulationConfig(
        matches=args.matches,
        seed=args.seed,
        players=args.players,
        economy_ops=args.economy_ops,
        duels=args.duels,
        mode=args.mode,
    )).run()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    if args.format in ("json", "both"):
        path = args.out.with_suffix(".json")
        with path.open("w", encoding="utf-8") as stream:
            json.dump(vars(result), stream, sort_keys=True, separators=(",", ":"))
        print(path)
    if args.format in ("csv", "both"):
        path = args.out.with_suffix(".csv")
        path.write_text(render_csv(result), encoding="utf-8", newline="")
        print(path)
    print(f"matches={result.metrics['matches_completed']} rounds={result.metrics['average_rounds']:.2f} replay={result.replay_hash}")
    m = result.metrics
    print(f"economy_ops={m['economy_ops']} duels={m['duels']} failure_seeds={m['failure_seeds']}")
    return 1 if m['failure_seeds'] else 0 if m['workload_met'] else 2


if __name__ == "__main__":
    raise SystemExit(main())
