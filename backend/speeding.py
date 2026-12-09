"""Speed alerts from timestamped observations; no replay labels enter detection."""
SPEED_LIMIT_KMH = 10.0  # Configured demonstration site, not a regulatory standard.
PERSISTENCE_S = 1.0


def observe_speeds(data, obs):
    if obs['quality'] != 'usable':
        return
    memory = data.setdefault('speeding', {'tracks': {}, 'alerts': []})
    t = obs['replay_time_s'] if obs['clock_domain'] == 'replay' else obs['observed_at']
    current = {}
    for track in obs['payload']['tracks']:
        if track.get('kind', 'car') != 'car':
            continue
        ident = track['id']
        prior = memory['tracks'].get(ident)
        speed = track['speed_ms'] * 3.6
        above = speed > SPEED_LIMIT_KMH
        contiguous = prior and 0 < t - prior['last'] <= 2.5
        since = prior['since'] if contiguous and prior['above'] and above else t
        alerted = prior['alerted'] if contiguous and above else False
        if above and t - since >= PERSISTENCE_S and not alerted:
            memory['alerts'].append({'id': f"speed:{obs['observation_id']}:{ident}", 'vehicle_id': ident,
                'type': 'speeding', 'speed_kmh': round(speed, 1), 'limit_kmh': SPEED_LIMIT_KMH,
                'duration_s': round(t - since, 1), 'observed_at': obs['observed_at'],
                'source_id': obs['source_id'], 'observation_id': obs['observation_id'],
                'position': {'x': track['x'], 'z': track['z']}, 'status': 'above_limit',
                'simulated': obs['simulated'], 'origin': 'system_rules'})
            memory['alerts'] = memory['alerts'][-5:]
            alerted = True
        for alert in memory['alerts']:
            if alert['vehicle_id'] == ident:
                alert.update(status='above_limit' if above else 'observed_below_limit',
                             last_observed_at=obs['observed_at'])
        current[ident] = {'last': t, 'since': since, 'above': above, 'alerted': alerted}
    memory['tracks'] = current
