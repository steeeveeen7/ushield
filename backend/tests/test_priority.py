import unittest
from priority import update_priority, validate_clip


class PriorityTests(unittest.TestCase):
    def test_mock_session_lifecycle_does_not_authorize_a_response(self):
        state = {'hazard': {'status': 'monitoring'}, 'incident_id': None, 'approved': False}
        update_priority(state, 0)
        self.assertIsNone(state['network_priority']['session'])
        state.update(hazard={'status': 'candidate'}, incident_id='test-incident')
        update_priority(state, 1)
        first = state['network_priority']['session']['id']
        self.assertEqual(state['network_priority']['session']['status'], 'requested')
        update_priority(state, 2)
        self.assertEqual(state['network_priority']['session']['status'], 'active')
        self.assertTrue(state['network_priority']['session']['simulated'])
        self.assertFalse(state['approved'])
        update_priority(state, 62)
        self.assertEqual(state['network_priority']['session']['status'], 'expired')
        self.assertEqual(state['network_priority']['session']['id'], first)
        state['cleared'] = True
        update_priority(state, 63)
        self.assertEqual(state['network_priority']['session']['status'], 'released')

    def test_rejection_and_unavailability_do_not_silently_become_active(self):
        for mode in ('rejected', 'unavailable'):
            state = {'hazard': {'status': 'confirmed'}, 'incident_id': 'incident'}
            update_priority(state, 1, mode)
            self.assertEqual(state['network_priority']['session']['status'], mode)
            update_priority(state, 2, 'available')
            self.assertEqual(state['network_priority']['session']['status'], mode)

    def test_clip_signature_validation(self):
        self.assertTrue(validate_clip('video/mp4', b'\x00\x00\x00\x18ftypisom'))
        self.assertTrue(validate_clip('video/webm', b'\x1a\x45\xdf\xa3sample'))
        self.assertFalse(validate_clip('video/mp4', b'not a clip'))
        self.assertFalse(validate_clip('video/webm', b'not a clip'))
        self.assertFalse(validate_clip('text/html', b'\x00\x00\x00\x18ftypisom'))


if __name__ == '__main__':
    unittest.main()
