"""CLI для воспроизводимых офлайн-отчётов симуляции."""

from __future__ import annotations

import argparse
from pathlib import Path

from .runner import SimulationConfig, SimulationRunner, render_csv, render_json


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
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
    )).run()
    if args.format in ("json", "both"):
        path = args.out.with_suffix(".json")
        path.write_text(render_json(result) + "\n", encoding="utf-8")
        print(path)
    if args.format in ("csv", "both"):
        path = args.out.with_suffix(".csv")
        path.write_text(render_csv(result), encoding="utf-8")
        print(path)
    print(f"matches={result.metrics['matches_completed']} rounds={result.metrics['average_rounds']:.2f} replay={result.replay_hash}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
