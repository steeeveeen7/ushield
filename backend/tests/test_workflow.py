import asyncio
import copy
import json
import uuid
import unittest
from pathlib import Path
from incidents import Conflict, Engine
from storage import Store
from evaluation.replay_suite import evaluate
from agent.workflow import Workflow


class Case(unittest.TestCase):
    def setUp(self):
        self.now = 1000.0
        self.store = Store(':memory:')
        self.e = Engine(self.store, lambda: self.now)

    def tearDown(self):
        self.store.close()

    def tick(self, n=1):
        for _ in range(n):
            self.now += 1
            self.e.step()

    def obstruction(self, name='obstruction'):
        self.e.start(name); self.tick(20)
        self.assertEqual(self.e.state['hazard']['status'], 'confirmed')

    def approval(self, key='approval-123'):
        p = self.e.state['proposal']
        return dict(plan_version=p['version'], evidence_revision=p['evidence_revision'], idempotency_key=key, manual=True)

    def test_regression_and_no_labels_in_observations(self):
        result = evaluate()
        self.assertEqual(result['passed'], result['total'])
        for row in self.store.db.execute('SELECT payload FROM observations'):
            data = json.loads(row[0]); self.assertNotIn('scenario', data); self.assertNotIn('verdict', data['payload'])

    def test_no_queue_and_red_protected_access(self):
        self.obstruction('no_queue')
        self.assertEqual(self.e.state['traffic']['queue'], 0)
        self.assertEqual(self.e.state['traffic']['signal'], 'RED')
        self.assertEqual(self.e.state['agent']['calls'], 0)

    def test_approval_idempotency_and_material_change(self):
        self.obstruction(); body = self.approval(); task = self.e.approve(self.e.state['incident_id'], body)
        self.assertEqual(self.e.approve(self.e.state['incident_id'], body)['id'], task['id'])
        self.assertEqual(len(self.e.state['tasks']), 1)
        self.e.conditions({'crossing_c': 10})
        self.assertEqual(task['status'], 'superseded')
        with self.assertRaises(Conflict): self.e.approve(self.e.state['incident_id'], body | {'idempotency_key': 'different-approval'})
        self.assertEqual(self.e.state['proposal']['action_id'], 'marshal')

    def test_stale_then_attributed_field_resolves(self):
        self.e.start('stale_data'); self.tick(20)
        self.assertEqual(self.e.state['evidence_quality']['status'], 'stale'); self.assertIsNone(self.e.state['proposal'])
        request = self.e.state['requests'][0]
        self.e.field_response(request['id'], dict(occupied=True, note='Vehicle visible in access lane', observed_at=self.now, attachment_id=None))
        self.assertEqual(self.e.state['hazard']['status'], 'confirmed')
        self.tick(16)
        self.assertEqual(self.e.state['evidence_quality']['status'], 'stale')

    def test_sensor_disagreement_cannot_be_approved(self):
        self.obstruction(); body = self.approval()
        self.e.conditions({'sensor_conflict': True}); self.tick()
        self.assertEqual(self.e.state['evidence_quality']['status'], 'conflicting')
        with self.assertRaises(Conflict): self.e.approve(self.e.state['incident_id'], body)

    def test_clearance_requires_ack_arrival_and_observed_vacancy(self):
        self.obstruction(); task = self.e.approve(self.e.state['incident_id'], self.approval())
        def action(name):
            return self.e.task_action(task['id'], name, dict(plan_version=task['plan_version'], idempotency_key='task-action-' + name))
        with self.assertRaises(Conflict): action('on-site')
        action('ack'); action('on-site')
        with self.assertRaises(Conflict): action('clearance')
        self.e.conditions({'obstacle_removed': True}); self.tick(3)
        with self.assertRaises(Conflict): action('clearance')
        self.tick(4); action('clearance'); action('clearance')
        self.assertTrue(self.e.state['cleared']); self.assertEqual(task['status'], 'closed')

    def test_duplicate_and_old_run_observations(self):
        obs = copy.deepcopy(next(iter(self.e.analytics.data['sources'].values())))
        self.assertEqual(self.e.ingest([obs]), 0)
        obs['run_id'] = 'other'
        with self.assertRaises(Conflict): self.e.ingest([obs])

    def test_rejected_plan_stays_held(self):
        self.obstruction(); self.e.invalidate('Rejected'); self.e.state['proposal']['status'] = 'rejected'; self.tick(3)
        self.assertEqual(self.e.state['proposal']['status'], 'rejected')

    def test_vacancy_after_superseded_task_gets_fresh_inspection_plan(self):
        self.obstruction(); old = self.e.approve(self.e.state['incident_id'], self.approval())
        self.e.conditions({'crossing_c': 10})
        self.assertEqual(old['status'], 'superseded')
        self.e.conditions({'obstacle_removed': True}); self.tick(7)
        self.assertEqual(self.e.state['hazard']['status'], 'clearance_pending')
        self.assertEqual(self.e.state['proposal']['action_id'], 'marshal')
        self.e.approve(self.e.state['incident_id'], self.approval('inspection-approval'))
        self.assertEqual(len(self.e.state['tasks']), 2)

    def test_recurrence_after_closure_is_a_new_incident(self):
        self.obstruction(); old_id = self.e.state['incident_id']
        self.e.state['cleared'] = True
        self.tick()
        self.assertFalse(self.e.state['cleared']); self.assertNotEqual(old_id, self.e.state['incident_id'])

    def test_wrong_clock_or_unknown_payload_is_rejected(self):
        obs = copy.deepcopy(next(iter(self.e.analytics.data['sources'].values())))
        obs['replay_time_s'] = None
        with self.assertRaises(ValueError): self.e.ingest([obs])
        obs['replay_time_s'] = 0; obs['payload']['unexpected_ground_truth'] = True
        with self.assertRaises(ValueError): self.e.ingest([obs])

    def test_scene_tracks_do_not_overlap(self):
        self.e.start('obstruction')
        for _ in range(90):
            self.tick(); tracks = self.e.state['vehicles']
            for i, a in enumerate(tracks):
                for b in tracks[i + 1:]:
                    self.assertFalse(abs(a['x']-b['x']) < .78 and abs(a['z']-b['z']) < .4)

    def test_persistent_tasks(self):
        path = Path(__file__).resolve().parent / ('state-' + uuid.uuid4().hex + '.db')
        try:
            store = Store(path); e = Engine(store, lambda: self.now); e.start('obstruction')
            for _ in range(20): self.now += 1; e.step()
            p = e.state['proposal']
            e.approve(e.state['incident_id'], dict(plan_version=p['version'], evidence_revision=p['evidence_revision'], manual=True, idempotency_key='persistent-approval'))
            e.persist(); store.close(); store = Store(path); restored = Engine(store, lambda: self.now)
            self.assertEqual(restored.state['tasks'][0]['status'], 'assigned'); self.assertEqual(restored.state['run_id'], e.state['run_id']); store.close()
        finally:
            path.unlink(missing_ok=True)


class FakeProvider:
    configured = True
    def __init__(self): self.calls = 0
    def complete(self, messages, tools):
        self.calls += 1
        names = [('read_evidence', {}), ('compare_responses', {})] if self.calls == 1 else [('propose_response', dict(action_id='route_c', rationale='B exceeds crossing limit; C passes. Simulation remains uncalibrated.'))]
        calls = [dict(id=str(i), type='function', function=dict(name=name, arguments=json.dumps(args))) for i, (name, args) in enumerate(names)]
        return dict(role='assistant', content=None, tool_calls=calls), dict(prompt_tokens=100, completion_tokens=30)


class AgentCase(unittest.IsolatedAsyncioTestCase):
    async def test_hospital_sera_investigates_without_a_redundant_field_report(self):
        now = [1000.0]; store = Store(':memory:'); e = Engine(store, lambda: now[0]); e.start('hospital_response')
        for _ in range(20): now[0] += 1; e.step()
        p = FakeProvider(); workflow = Workflow(e, p, asyncio.Lock())
        await workflow.run()
        self.assertEqual(p.calls, 2)
        self.assertFalse(e.state['requests'])
        self.assertEqual(e.state['proposal']['origin'], 'agent')
        self.assertFalse(e.state['approved'])
        sera = e.snapshot()['sera']
        self.assertEqual(sera['name'], 'SERA')
        self.assertEqual(sera['source'], 'agent')
        self.assertTrue(sera['recommendation_is_ai'])
        self.assertTrue(sera['title'].startswith('SERA recommends'))
        self.assertTrue(any(item['event']=='SERA_RESPONSE_RECOMMENDED' for item in e.state['timeline']))
        store.close()

    async def test_sera_field_request_is_attributed_to_executed_tool(self):
        now = [1000.0]; store = Store(':memory:'); e = Engine(store, lambda: now[0]); e.start('hospital_response')
        for _ in range(20): now[0] += 1; e.step()
        e.conditions({'camera_stale': True})
        for _ in range(4): now[0] += 1; e.step()
        class RequestProvider(FakeProvider):
            def complete(self, messages, tools):
                self.calls += 1
                return dict(role='assistant', tool_calls=[dict(id='field-check', type='function', function=dict(name='request_field_observation', arguments=json.dumps({'question':'Confirm current protected access occupancy'})))]), dict(prompt_tokens=20, completion_tokens=10)
        p = RequestProvider()
        await Workflow(e, p, asyncio.Lock()).run()
        self.assertEqual(p.calls, 1)
        self.assertEqual(e.snapshot()['sera']['title'], 'SERA requested a field observation')
        self.assertTrue(e.state['verification']['required'])
        self.assertFalse(e.state['approved'])
        store.close()

    async def test_real_orchestrator_with_test_provider_and_budget(self):
        now = [1000.0]; store = Store(':memory:'); e = Engine(store, lambda: now[0]); p = FakeProvider(); w = Workflow(e, p, asyncio.Lock())
        await w.run(); self.assertEqual(p.calls, 0)
        e.start('obstruction')
        for _ in range(20): now[0] += 1; e.step()
        await w.run()
        self.assertEqual(e.state['proposal']['origin'], 'agent'); self.assertEqual(e.state['agent']['calls'], 2)
        self.assertEqual(e.state['agent']['input_tokens'], 200); self.assertFalse(e.state['approved'])
        await w.run(); self.assertEqual(p.calls, 2)
        e.state['agent']['calls'] = 5
        await w.run(force=True); self.assertEqual(p.calls, 2); self.assertEqual(e.state['agent']['status'], 'budget_exhausted'); store.close()

    async def test_change_during_inference_discards_result(self):
        now = [1000.0]; store = Store(':memory:'); e = Engine(store, lambda: now[0]); e.start('obstruction')
        for _ in range(20): now[0] += 1; e.step()
        class Changing(FakeProvider):
            def complete(self, messages, tools):
                e.conditions({'crossing_c': 9})
                return super().complete(messages, tools)
        await Workflow(e, Changing(), asyncio.Lock()).run()
        self.assertEqual(e.state['agent']['status'], 'outdated'); self.assertNotEqual(e.state['proposal']['origin'], 'agent'); store.close()
