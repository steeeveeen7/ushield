"""Synthetic regression evaluation; expected labels never enter detector inputs."""
from incidents import Engine
from storage import Store

CASES = {'normal': False, 'red_light': False, 'dropoff': False, 'authorised_stop': False,
         'obstruction': True, 'no_queue': True, 'reroute_trap': True}


def evaluate(seeds=(17, 83, 271)):
    rows = []
    for seed in seeds:
        for scenario, expected in CASES.items():
            now = [1000.0]
            store = Store(':memory:')
            engine = Engine(store, lambda: now[0])
            engine.start(scenario, seed)
            confirmation = None
            for _ in range(36):
                now[0] += 1
                engine.step()
                if engine.state['hazard']['status'] == 'confirmed' and confirmation is None:
                    confirmation = engine.replay.t
            rows.append({'seed': seed, 'case': scenario, 'expected': expected,
                         'confirmed': confirmation is not None, 'correct': (confirmation is not None) == expected,
                         'confirmation_after_event_s': confirmation - 5 if confirmation else None})
            store.close()
    tp = sum(r['expected'] and r['confirmed'] for r in rows)
    fp = sum(not r['expected'] and r['confirmed'] for r in rows)
    fn = sum(r['expected'] and not r['confirmed'] for r in rows)
    nonincident_runs = sum(not r['expected'] for r in rows)
    delays = [r['confirmation_after_event_s'] for r in rows if r['expected'] and r['confirmed']]
    return {'false_alarms': fp, 'nonincident_runs': nonincident_runs,
            'false_alarm_rate': fp / nonincident_runs if nonincident_runs else None,
            'mean_detection_delay_s': sum(delays) / len(delays) if delays else None,
            'confirmed_incident_runs': len(delays),
            'scope': 'Synthetic obstruction regression; speed alerts are evaluated separately. Not field validation or an independent benchmark',
            'cases': rows, 'passed': sum(r['correct'] for r in rows), 'total': len(rows),
            'precision': tp / (tp + fp) if tp + fp else None, 'recall': tp / (tp + fn) if tp + fn else None}


if __name__ == '__main__':
    import json
    print(json.dumps(evaluate(), indent=2))
