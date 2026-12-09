import unittest

from analytics import Analytics


class MonitoringTests(unittest.TestCase):
    def test_any_vehicle_can_supply_incident_evidence(self):
        analytics = Analytics()
        for tick in range(14):
            tracks = [{'id': 'UNRELATED-42', 'x': .2, 'z': .8, 'speed_ms': 0},
                      {'id': 'V17', 'x': -4, 'z': .8, 'speed_ms': 0}]
            # A newer second track cannot steal the identity of the vehicle
            # whose observations established persistence.
            if tick >= 10:
                tracks.insert(0, {'id': 'NEW-TRACK', 'x': 1.3, 'z': .8, 'speed_ms': 0})
            result = self.observe(analytics, tick, tracks)
        self.assertEqual(result['blocking_vehicle_id'], 'UNRELATED-42')
        self.assertEqual(result['dwell_s'], 13)
        self.assertEqual(result['queue'], 1)

    def observe(self, analytics, tick, tracks, phase='GREEN'):
        for kind, payload in (
            ('camera_vehicle_tracks', {'tracks': tracks, 'coordinate_frame': 'site-demo-v1'}),
            ('signal', {'phase': phase, 'cycle_id': 1, 'stopline_x': -1.5}),
        ):
            analytics.observe({'source_id': kind, 'source_type': kind, 'payload': payload,
                               'observation_id': f'{kind}:{tick}', 'clock_domain': 'replay',
                               'observed_at': tick, 'replay_time_s': tick, 'simulated': True, 'quality': 'usable'})
        return analytics.current(tick)

    def test_average_excludes_opposing_traffic_and_departed_vehicles(self):
        analytics = Analytics()
        result = self.observe(analytics, 1, [
            {'id': 'a', 'x': -5, 'z': .8, 'speed_ms': 5},
            {'id': 'b', 'x': -9, 'z': .8, 'speed_ms': 10},
            {'id': 'opposing', 'x': -5, 'z': -.8, 'speed_ms': 20},
            {'id': 'departed', 'x': 8, 'z': .8, 'speed_ms': 20},
        ])
        self.assertEqual(result['approach_speed_kmh'], 27)
        self.assertEqual(result['approach_vehicle_count'], 2)
        self.assertEqual(result['baseline']['speed_kmh'], 27)
        self.assertEqual(analytics.current(1)['baseline']['samples'], 1)
        self.assertIsNone(analytics.current(5)['approach_speed_kmh'])

    def test_incident_and_red_wait_do_not_contaminate_reference_speed(self):
        analytics = Analytics()
        moving = [{'id': 'a', 'x': -5, 'z': .8, 'speed_ms': 10}]
        self.observe(analytics, 1, moving)
        self.observe(analytics, 2, moving, 'RED')
        result = self.observe(analytics, 3, [{'id': 'a', 'x': .3, 'z': .8, 'speed_ms': 0}])
        self.assertEqual(result['baseline']['samples'], 1)
        self.assertEqual(result['baseline']['speed_kmh'], 36)

    def test_complete_observed_green_records_clearance_once(self):
        analytics = Analytics()
        self.observe(analytics, 0, [], 'RED')
        for tick in range(1, 8):
            self.observe(analytics, tick, [], 'GREEN')
        result = self.observe(analytics, 8, [], 'RED')
        self.assertEqual(result['baseline']['completed_greens'], 1)
        self.assertEqual(result['baseline']['cleared_greens'], 1)
        self.assertEqual(analytics.current(8)['baseline']['completed_greens'], 1)


if __name__ == '__main__':
    unittest.main()
