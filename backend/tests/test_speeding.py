import unittest

from incidents import Engine
from storage import Store
from speeding import observe_speeds


class SpeedingTests(unittest.TestCase):
    def test_normal_automatically_generates_one_speed_alert(self):
        now = [1000.0]
        store = Store(':memory:')
        engine = Engine(store, lambda: now[0])
        try:
            for _ in range(10):
                now[0] += 1
                engine.step()
                self.assertFalse(engine.state['speed_alerts'])
            before = next(v['x'] for v in engine.state['vehicles'] if v['id'] == 'O0')
            now[0] += 1
            engine.step()
            alert = engine.state['speed_alerts'][0]
            car = next(v for v in engine.state['vehicles'] if v['id'] == 'O0')
            self.assertAlmostEqual(before - car['x'], 3.8)
            self.assertEqual(alert['speed_kmh'], 13.7)
            self.assertEqual(alert['limit_kmh'], 10)
            self.assertEqual(alert['origin'], 'system_rules')
            self.assertEqual(engine.state['hazard']['status'], 'monitoring')
            self.assertFalse(engine.state['tasks'])
            for _ in range(40):
                now[0] += 1
                engine.step()
            self.assertEqual(len(engine.state['speed_alerts']), 1)
            self.assertEqual(engine.state['speed_alerts'][0]['status'], 'observed_below_limit')
            self.assertEqual(sum(e['event'] == 'SPEEDING_DETECTED' for e in engine.state['timeline']), 1)
            engine.start('normal')
            self.assertFalse(engine.state['speed_alerts'])
        finally:
            store.close()

    def test_one_spike_or_discontinuous_evidence_does_not_trigger(self):
        data = {}
        def sample(t, speed):
            observe_speeds(data, {'quality': 'usable', 'clock_domain': 'replay', 'replay_time_s': t,
                'observed_at': 1000+t, 'source_id': 'CAM', 'observation_id': str(t), 'simulated': True,
                'payload': {'tracks': [{'id': 'ANY', 'x': 0, 'z': -.8, 'speed_ms': speed}]}})
        sample(0, 4)
        sample(1, 1)
        self.assertFalse(data['speeding']['alerts'])
        sample(5, 4)
        sample(9, 4)
        self.assertFalse(data['speeding']['alerts'])
        sample(10, 4)
        self.assertEqual(len(data['speeding']['alerts']), 1)


if __name__ == '__main__':
    unittest.main()
