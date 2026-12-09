import copy
import unittest

from incidents import Conflict, Engine
from storage import Store


class HospitalResponseCase(unittest.TestCase):
    def setUp(self):
        self.now = 1000.
        self.store = Store(':memory:')
        self.engine = Engine(self.store, lambda: self.now)
        self.engine.start('hospital_response')
        self.tick(20)

    def tearDown(self):
        self.store.close()

    def tick(self, count=1):
        for _ in range(count):
            self.now += 1
            self.engine.step()
            self.assert_no_collisions()

    def assert_no_collisions(self):
        tracks = self.engine.state['vehicles']
        for i, a in enumerate(tracks):
            for b in tracks[i + 1:]:
                # Conservative square footprint covers turning car/ambulance bodies.
                self.assertFalse(abs(a['x'] - b['x']) < .9 and abs(a['z'] - b['z']) < .9,
                                 f"Collision: {a['id']} / {b['id']} at {self.engine.replay.t}")

    def verify(self):
        pending = next((r for r in self.engine.state['requests'] if r['status'] == 'pending'), None) or self.engine.ensure_request('Optional current field verification for this test', origin='operator')
        self.engine.field_response(pending['id'], dict(occupied=True, note='Security confirms V17 obstructs the hospital entrance', observed_at=self.now, attachment_id=None))

    def approve(self, ident='approval-hospital'):
        p = self.engine.state['proposal']
        return self.engine.approve(self.engine.state['incident_id'], dict(plan_version=p['version'], evidence_revision=p['evidence_revision'], idempotency_key=ident, manual=True))

    def action(self, task, action, suffix=''):
        return self.engine.task_action(task['id'], action, dict(plan_version=task['plan_version'], idempotency_key='hospital-' + action + suffix))

    def deploy(self, report=True):
        if report:
            self.verify()
        task = self.approve()
        self.action(task, 'ack')
        self.tick(6)
        self.action(task, 'on-site')
        return task

    def test_fresh_sensor_evidence_allows_approval_without_a_field_report(self):
        self.assertEqual(self.engine.state['urgency']['level'], 'urgent')
        self.assertTrue(self.engine.state['verification']['ready'])
        self.assertFalse(self.engine.state['requests'])
        self.approve()
        initial = copy.deepcopy(self.engine.replay.hospital_state['queue'])
        self.tick(10)
        self.assertEqual(initial, self.engine.replay.hospital_state['queue'])
        self.assertEqual(self.engine.state['scene']['ambulance']['status'], 'staged')

    def test_missing_primary_evidence_requests_field_confirmation(self):
        self.engine.conditions({'camera_stale': True})
        self.tick(4)
        self.assertTrue(self.engine.state['verification']['required'])
        self.assertTrue(any(r['status'] == 'pending' for r in self.engine.state['requests']))
        with self.assertRaises(Conflict):
            self.approve()
        self.verify()
        self.assertEqual(self.engine.state['verification']['basis'], 'field_report')
        self.approve()

    def test_complete_response_without_redundant_field_report(self):
        task = self.deploy(report=False)
        self.assertFalse(self.engine.state['requests'])
        self.action(task, 'recover')
        self.tick(10)
        self.action(task, 'clearance')
        self.tick(50)
        self.assertEqual(self.engine.state['scene']['stage'], 'complete')

    def test_ack_and_arrival_gate_traffic_and_recovery(self):
        self.verify(); task = self.approve()
        with self.assertRaises(Conflict): self.action(task, 'recover')
        self.action(task, 'ack')
        with self.assertRaises(Conflict): self.action(task, 'on-site')
        self.tick(6)
        self.assertTrue(all(q['route'] is None for q in self.engine.replay.hospital_state['queue']))
        self.action(task, 'on-site'); self.tick(3)
        self.assertTrue(self.engine.state['scene']['cones_deployed'])
        queue = self.engine.replay.hospital_state['queue']
        self.assertTrue(all(q['route'] is None for q in queue[:4]))
        self.assertTrue(any(q['route'] == 'route_c' for q in queue[4:]))

    def test_initial_queue_forms_close_to_obstruction(self):
        cars = [v for v in self.engine.state['vehicles'] if v['id'].startswith('Q')]
        self.assertEqual(len(cars), 4)
        for car, expected_x in zip(cars, (-1.6, -3.5, -5.4, -7.3)):
            self.assertAlmostEqual(car['x'], expected_x)
            self.assertEqual(car['speed_ms'], 0)
        self.assertAlmostEqual(.3 - cars[0]['x'], 1.9)

    def test_only_new_upstream_arrivals_divert_and_total_is_bounded(self):
        self.deploy()
        initial_positions = {q['id']: q['distance'] for q in self.engine.replay.hospital_state['queue']}
        self.tick(35)
        queue = self.engine.replay.hospital_state['queue']
        self.assertEqual(len(queue), 7)
        for car in queue[:4]:
            self.assertEqual(car['route'], None)
            self.assertEqual(car['distance'], initial_positions[car['id']])
        self.assertTrue(all(car['route'] == 'route_c' for car in queue[4:]))
        self.assertEqual(self.engine.state['scene']['ambulance']['distance'], 0)

    def test_initial_arrivals_move_forward_without_passing_leader(self):
        self.engine.start('hospital_response')
        previous = {}
        saw_motion = False
        for _ in range(25):
            self.tick()
            for car in self.engine.state['vehicles']:
                if car['id'].startswith('Q'):
                    saw_motion |= car['speed_ms'] > 0
                    if car['id'] in previous:
                        self.assertGreaterEqual(car['x'], previous[car['id']])
                    previous[car['id']] = car['x']
        self.assertTrue(saw_motion)

    def test_complete_response_with_real_gates_and_observed_recovery(self):
        task = self.deploy(); self.tick(3)
        self.action(task, 'recover'); self.action(task, 'recover')  # same key is idempotent
        with self.assertRaises(Conflict): self.action(task, 'clearance')
        self.tick(4)
        self.assertEqual(self.engine.state['scene']['ambulance']['distance'], 0)
        self.tick(6)
        self.assertEqual(self.engine.state['scene']['recovery']['status'], 'parked')
        self.assertEqual(self.engine.state['hazard']['status'], 'clearance_pending')
        self.assertGreaterEqual(self.engine.state['traffic']['vacant_s'], 5)
        self.assertFalse(self.engine.state['cleared'])
        self.action(task, 'clearance'); self.tick(45)
        self.assertTrue(self.engine.state['cleared'])
        self.assertEqual(self.engine.state['scene']['ambulance']['status'], 'arrived')
        self.assertEqual(self.engine.state['scene']['stage'], 'complete')

    def test_unsafe_material_change_holds_committed_traffic(self):
        task = self.deploy(); self.tick(4)
        self.engine.conditions({'crossing_c': 10})
        before = copy.deepcopy(self.engine.replay.hospital_state['queue'])
        self.tick(4)
        self.assertEqual(task['status'], 'superseded')
        self.assertEqual(before, self.engine.replay.hospital_state['queue'])
        self.assertIsNone(self.engine.state['scene']['active_route'])
        with self.assertRaises(Conflict): self.action(task, 'recover')
        self.assertEqual(self.engine.state['scene']['ambulance']['distance'], 0)

    def test_south_loop_can_be_selected_when_crossing_conditions_change(self):
        self.engine.conditions({'crossing_b': 0, 'crossing_c': 10})
        task = self.deploy()
        self.assertEqual(task['action_id'], 'route_b')
        self.action(task, 'recover'); self.tick(10); self.action(task, 'clearance'); self.tick(70)
        self.assertEqual(self.engine.state['scene']['stage'], 'complete')

    def test_no_feasible_diversion_holds_then_releases_original_approach(self):
        self.engine.conditions({'crossing_b': 10, 'crossing_c': 10})
        task = self.deploy()
        self.assertEqual(task['action_id'], 'marshal')
        self.tick(3)
        self.assertTrue(all(q['route'] is None for q in self.engine.replay.hospital_state['queue']))
        self.action(task, 'recover'); self.tick(10); self.action(task, 'clearance'); self.tick(70)
        self.assertEqual(self.engine.state['scene']['stage'], 'complete')

    def test_demo_switch_cannot_bypass_the_recovery_workflow(self):
        with self.assertRaises(Conflict): self.engine.conditions({'obstacle_removed': True})

    def test_stale_observations_hold_motion(self):
        self.deploy(); self.tick(2)
        self.engine.conditions({'camera_stale': True}); self.tick(17)  # camera and field primary both expire
        before = copy.deepcopy(self.engine.replay.hospital_state['queue'])
        self.tick(4)
        self.assertEqual(before, self.engine.replay.hospital_state['queue'])
        self.assertNotEqual(self.engine.state['evidence_quality']['status'], 'sufficient')

    def test_historical_report_does_not_conflict_with_observed_recovery(self):
        task = self.deploy(); self.action(task, 'recover'); self.tick(3)
        self.assertEqual(self.engine.state['evidence_quality']['status'], 'sufficient')
        self.assertEqual(task['status'], 'on_site')

    def test_checkpoint_preserves_scene_and_recovery(self):
        task = self.deploy(); self.action(task, 'recover'); self.tick(3)
        restored = Engine(self.store, lambda: self.now)
        self.assertEqual(restored.replay.hospital_state, self.engine.replay.hospital_state)
        self.assertEqual(restored.state['scene']['recovery']['status'], 'moving')

    def test_new_vacancy_report_keeps_the_incident_verification_history(self):
        task = self.deploy(); self.action(task, 'recover'); self.tick(3)
        request = self.engine.ensure_request('Confirm current vacancy during recovery')
        self.engine.field_response(request['id'], dict(occupied=False, note='Vehicle has left the protected zone', observed_at=self.now, attachment_id=None))
        self.assertTrue(self.engine.state['scene']['security']['verified'])
        self.assertEqual(self.engine.state['scene']['security']['status'], 'vacancy_report_received')
        self.tick(7)
        self.action(task, 'clearance')
        self.assertTrue(self.engine.state['cleared'])
