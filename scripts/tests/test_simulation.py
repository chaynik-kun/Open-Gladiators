import csv
import io
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from simulation.runner import (  # noqa: E402
    SimulationConfig,
    SimulationRunner,
    minimize_seed,
    render_csv,
    render_json,
)


class SimulationTests(unittest.TestCase):
    def test_same_seed_produces_identical_replay_and_metrics(self):
        config = SimulationConfig(matches=3, seed=17, players=4)
        first = SimulationRunner(config).run()
        second = SimulationRunner(config).run()

        self.assertEqual(first.metrics, second.metrics)
        self.assertEqual(first.events, second.events)
        self.assertEqual(first.replay_hash, second.replay_hash)
        self.assertTrue(first.metrics["matches_completed"] == 3)
        self.assertEqual(first.contract["engine_equivalence"], "not_claimed")

    def test_replay_reproduces_recorded_run(self):
        result = SimulationRunner(SimulationConfig(matches=2, seed=9)).run()

        replayed = SimulationRunner.replay(result.events)

        self.assertEqual(result.events, replayed.events)
        self.assertEqual(result.metrics, replayed.metrics)
        self.assertEqual(result.replay_hash, replayed.replay_hash)

    def test_minimize_seed_finds_smallest_failing_seed(self):
        minimized = minimize_seed(41, lambda seed: seed % 7 == 6)

        self.assertEqual(minimized, 6)

    def test_json_and_csv_reports_are_machine_readable(self):
        result = SimulationRunner(SimulationConfig(matches=1, seed=3)).run()

        payload = json.loads(render_json(result))
        rows = list(csv.DictReader(io.StringIO(render_csv(result))))

        self.assertEqual(payload["metrics"]["matches_completed"], 1)
        self.assertEqual(len(rows), 1)
        self.assertEqual(int(rows[0]["matches_completed"]), 1)
        self.assertIn("economy_ops", rows[0])

    def test_workload_hooks_are_exposed_without_running_by_default(self):
        config = SimulationConfig(matches=1, economy_ops=100_000, duels=10_000)
        result = SimulationRunner(config).run()

        self.assertEqual(result.metrics["economy_ops_requested"], 100_000)
        self.assertEqual(result.metrics["duels_requested"], 10_000)
        self.assertTrue(result.metrics["workload_hooks_executed"])
        self.assertTrue(result.metrics["economy_hook_executed"])
        self.assertTrue(result.metrics["duel_hook_executed"])


if __name__ == "__main__":
    unittest.main()
