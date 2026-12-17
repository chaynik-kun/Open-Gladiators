import csv
import io
import json
import subprocess
import tempfile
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

        self.assertIn('lua_sha256', first.contract)
        self.assertEqual(sum(first.metrics['purchases'].values()), first.metrics['economy_sources']['card_buy'])
        self.assertEqual(sum(first.metrics['cards'].values()), sum(first.metrics['purchases'].values()) - sum(first.metrics['sales'].values()))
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

    def test_real_match(self):
        result = SimulationRunner(SimulationConfig(matches=1)).run()
        self.assertEqual(result.contract['model'], 'LuaJIT Match + Combat + EngineDuel')
        self.assertEqual(result.metrics['failure_seeds'], [])
        combat = result.metrics['combat']
        for key in ('attacks', 'casts', 'mana', 'healed', 'absorbed', 'procs', 'magical'):
            self.assertGreater(combat[key], 0, key)
        self.assertAlmostEqual(combat['damage'], result.metrics['damage'])
        self.assertGreater(result.metrics['adapter']['mana_spent'], 0)
        self.assertGreater(result.metrics['adapter']['filtered'], 0)
        self.assertGreater(sum(result.metrics['stock_casts'].values()), 0)
        self.assertTrue(all(e['data']['duration'] <= 32 for e in result.events if e['type'] == 'duel'))

        self.assertGreater(result.metrics['combat']['ultimate_procs'], 0)
        self.assertGreater(result.metrics['combat']['gear_procs'], 0)
        duels = [e for e in result.events if e['type'] == 'duel']
        self.assertNotIn(16, {e['round'] for e in duels})
        self.assertTrue(any(e['type'] == 'prepare_only' and e['data']['round'] == 16
                            and e['round'] == 17 for e in result.events))
        for event in duels:
            self.assertEqual(event['data']['b'] == -1, event['round'] in (5, 10, 15, 20))

    def test_p5_engine_fixtures(self):
        subprocess.run(['luajit', '../scripts/simulation/p5_engine.lua'],
                       cwd=ROOT.parent / 'addon', check=True)

    def test_p5_simple_mode(self):
        result = SimulationRunner(SimulationConfig(matches=1, mode='simple')).run()
        self.assertEqual(result.contract['model'], 'LuaJIT Match + Core')
        self.assertEqual(result.metrics['failure_seeds'], [])
        self.assertGreater(result.metrics['damage'], 0)
        self.assertGreater(result.metrics['pool_checks'], 1)
        self.assertTrue(result.metrics['cards'])
        self.assertEqual(result.metrics['duels'], sum(e['type']=='duel' for e in result.events))

    def test_snapshots_and_workload(self):
        result = SimulationRunner(SimulationConfig(matches=1, players=2, economy_ops=100000, duels=10000)).run()
        m = result.metrics
        self.assertFalse(m['workload_met'])
        seats = [e['data'] for e in result.events if e['type'] == 'seat']
        self.assertEqual(m['economy_ops'], sum(len(p['log']) for p in seats))
        self.assertGreater(m['economy_sources']['card_buy'], 0)
        self.assertEqual(len(seats), 2)
        snapshots = [e['data'] for e in result.events if e['type'] == 'og_private']
        self.assertEqual([s['gold'] for s in snapshots], [p['gold'] for p in seats])
        self.assertTrue(any(e['type'] == 'state' and e['data']['phase'] == 'finished' for e in result.events))
        result.events[-1]['data']['winner'] = -99
        with self.assertRaises(ValueError):
            SimulationRunner.replay(result.events)

    def test_cli_threshold_and_csv(self):
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory) / 'run'
            proc = subprocess.run([sys.executable, '-m', 'scripts.simulation', '--matches', '1',
                                   '--format', 'both', '--duels', '10000', '--out', str(out)],
                                  cwd=ROOT.parent, capture_output=True)
            self.assertEqual(proc.returncode, 2, proc.stderr)
            metrics = json.loads(out.with_suffix('.json').read_text(encoding='utf8'))['metrics']
            with out.with_suffix('.csv').open(encoding='utf8', newline='') as stream:
                row = next(csv.DictReader(stream))
            self.assertEqual(json.loads(row['strategies']), metrics['strategies'])
            self.assertFalse(metrics['workload_met'])


if __name__ == '__main__':
    unittest.main()