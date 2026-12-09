"""Exercise ASGI role boundaries without external services or active demo data."""
import json
import os
import sys
import time
import unittest


class FieldAccessTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Exercise the real ASGI application with an in-memory repository.
        # No active demo database, listener, provider or phone is involved.
        import importlib
        from unittest.mock import patch
        from storage import Store
        cls.environment = patch.dict(os.environ, {'USHIELD_OPERATOR_CODE': 'field-access-test-code', 'TENCENT_API_KEY': ''})
        cls.environment.start()
        with patch('storage.Store', side_effect=lambda path: Store(':memory:')):
            cls.application = importlib.import_module('app')
        status, session = cls.request('/session/operator', body={'code': 'field-access-test-code'})
        assert status == 200
        cls.operator = session['token']
        status, session = cls.request('/session/field', cls.operator, {})
        assert status == 200
        cls.field = session['token']

    @classmethod
    def tearDownClass(cls):
        cls.application.store.close()
        cls.environment.stop()
        sys.modules.pop('app', None)

    @classmethod
    def request(cls, path, token=None, body=None, mime=None):
        import asyncio
        async def invoke():
            headers = [(b'content-type', (mime or 'application/json').encode())]
            if token:
                headers.append((b'authorization', ('Bearer ' + token).encode()))
            payload = body if isinstance(body, bytes) else json.dumps(body).encode() if body is not None else b''
            from urllib.parse import urlsplit
            parsed = urlsplit('/api' + path)
            delivered = False
            messages = []
            async def receive():
                nonlocal delivered
                if not delivered:
                    delivered = True
                    return {'type': 'http.request', 'body': payload, 'more_body': False}
                await asyncio.Event().wait()
            async def send(message):
                messages.append(message)
            scope = {'type': 'http', 'asgi': {'version': '3.0'}, 'http_version': '1.1',
                     'method': 'POST' if body is not None else 'GET', 'scheme': 'http',
                     'path': parsed.path, 'raw_path': parsed.path.encode(), 'query_string': parsed.query.encode(),
                     'root_path': '', 'headers': headers, 'client': ('127.0.0.1', 1234), 'server': ('localhost', 8000)}
            await asyncio.wait_for(cls.application.app(scope, receive, send), 3)
            status = next(m['status'] for m in messages if m['type'] == 'http.response.start')
            data = b''.join(m.get('body', b'') for m in messages if m['type'] == 'http.response.body')
            return status, json.loads(data)
        return asyncio.run(invoke())

    def test_operator_issues_one_field_role_without_a_pairing_code(self):
        status, result = self.request('/session/field', self.operator, {})
        self.assertEqual(status, 200)
        self.assertEqual(result['role'], 'field')
        self.assertEqual(self.request('/state', result['token'])[0], 200)
        self.assertEqual(self.request('/session/field', body={})[0], 401)
        self.assertEqual(self.request('/state', 'invalid-token')[0], 401)

    def test_field_role_can_reach_both_evidence_and_task_workflows(self):
        # Unknown IDs reach workflow validation (409), rather than role denial.
        self.assertEqual(self.request('/requests/missing/respond', self.field,
                         {'occupied': True, 'note': 'Current field report', 'observed_at': time.time()})[0], 409)
        self.assertEqual(self.request('/tasks/missing/received', self.field,
                         {'plan_version': 1, 'idempotency_key': 'field-test-receipt'})[0], 409)

    def test_field_role_cannot_approve_reset_or_grant_access(self):
        self.assertEqual(self.request('/incident/missing/approve', self.field,
                         {'plan_version': 1, 'evidence_revision': 1, 'idempotency_key': 'field-test-approve'})[0], 403)
        self.assertEqual(self.request('/scenario/normal/start', self.field, {'seed': 42})[0], 403)
        self.assertEqual(self.request('/session/field', self.field, {})[0], 403)
        self.assertEqual(self.request('/audit/export', self.field)[0], 403)

    def test_clip_upload_records_real_bytes_and_unverified_transport(self):
        from unittest.mock import patch
        data = b'\x00\x00\x00\x18ftypisom' + b'example payload'
        # Header validation is tested, not video decoding. Avoid filesystem I/O.
        with patch('pathlib.Path.mkdir'), patch('pathlib.Path.write_bytes', return_value=len(data)):
            status, record = self.request('/evidence/clips?transport=5g', self.field, data, 'video/mp4')
        self.assertEqual(status, 200)
        self.assertEqual(record['bytes'], len(data))
        self.assertEqual(record['transport_label'], '5g')
        self.assertFalse(record['transport_verified'])
        self.assertIsNone(record['capture_time'])
        self.assertEqual(len(record['sha256']), 64)
        self.assertEqual(self.request('/evidence/clips/'+record['id']+'/receipt', self.operator, {'elapsed_ms': 50})[0], 422)
        status, result = self.request('/evidence/clips/'+record['id']+'/receipt', self.field, {'elapsed_ms': 50})
        self.assertEqual(status, 200)
        self.assertEqual(result['evidence_transfers'][-1]['client_upload_ms'], 50)
        self.assertFalse(result['approved'])

    def test_bad_clips_and_false_transport_labels_are_rejected(self):
        self.assertEqual(self.request('/evidence/clips', self.field, b'bad clip', 'video/mp4')[0], 422)
        self.assertEqual(self.request('/evidence/clips', self.field, b'bad clip', 'text/html')[0], 415)
        self.assertEqual(self.request('/evidence/clips?transport=verified5g', self.field, b'bad clip', 'video/mp4')[0], 422)
        self.assertEqual(self.request('/evidence/clips', body=b'bad clip', mime='video/mp4')[0], 401)
        self.assertEqual(self.request('/network/priority/retry', self.field, {})[0], 403)

    def test_old_pairing_endpoints_are_removed(self):
        self.assertIn(self.request('/session/pair', self.operator, {'role': 'marshal', 'code': '1234'})[0], (404, 405))
        self.assertEqual(self.request('/session/codes', self.operator)[0], 404)


if __name__ == '__main__':
    unittest.main()
