import unittest

from incidents import Conflict, Engine
from storage import Store


class SeraPresentationTests(unittest.TestCase):
    def setUp(self):
        self.now = 1000.0
        self.store = Store(':memory:')
        self.engine = Engine(self.store, lambda: self.now)

    def tearDown(self):
        self.store.close()

    def incident(self):
        self.engine.start('hospital_response')
        for _ in range(20):
            self.now += 1
            self.engine.step()

    def test_unconfigured_provider_does_not_claim_model_decisions(self):
        self.incident()
        sera = self.engine.snapshot()['sera']
        self.assertEqual(sera['source'], 'system')
        self.assertIn('SERA unavailable', sera['title'])
        self.assertFalse(sera['recommendation_is_ai'])
        self.assertEqual(sera['actions'], [])

    def test_origin_label_alone_does_not_prove_ai_execution(self):
        self.incident()
        self.engine.propose('route_c', origin='agent')
        self.engine.state['agent']['status'] = 'awaiting_approval'
        self.assertFalse(self.engine.snapshot()['sera']['recommendation_is_ai'])
        self.assertEqual(self.engine.snapshot()['sera']['source'], 'system')

    def test_missing_corroboration_holds_ai_recommendation_and_operator_approval(self):
        self.incident()
        self.engine.analytics.data['sources'].pop('RADAR_APPROACH_01')
        self.engine.refresh()
        self.assertEqual(self.engine.state['evidence_quality']['status'], 'sufficient')
        self.assertTrue(self.engine.state['verification']['required'])
        with self.assertRaises(Conflict):
            self.engine.propose('route_c', origin='agent')
        p = self.engine.state['proposal']
        with self.assertRaises(Conflict):
            self.engine.approve(self.engine.state['incident_id'], dict(
                plan_version=p['version'], evidence_revision=p['evidence_revision'],
                idempotency_key='sera-insufficient-evidence', manual=True))

    def test_operator_authorization_is_recorded_separately(self):
        self.incident()
        p = self.engine.state['proposal']
        self.engine.approve(self.engine.state['incident_id'], dict(
            plan_version=p['version'], evidence_revision=p['evidence_revision'],
            idempotency_key='sera-human-authorization', manual=True))
        self.assertEqual(p['approved_by'], 'operator')
        self.assertTrue(any(e['event'] == 'OPERATOR_RESPONSE_APPROVED' for e in self.engine.state['timeline']))


if __name__ == '__main__':
    unittest.main()
