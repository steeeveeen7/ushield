"""Closed-loop, explicitly simulated hospital field response.

Only approved workflow controls enter this simulator. It emits raw positions;
the detector independently checks those observations for occupancy and vacancy.
"""
import copy
import math

ROUTES = {
    'route_c': [[-13.2, .8], [-12, .8], [-12, -8.2], [12, -8.2]],
    'route_b': [[-13.2, .8], [-12, .8], [-12, 9.8], [3.2, 9.8], [3.2, .8], [12, .8]],
    'straight': [[-13.2, .8], [12, .8]],
}
# Leave the traffic lane before moving along the recovery strip to the bay.
RECOVERY = [[.3, .8], [.3, 2.65], [-5.8, 2.65]]
QUEUE_GAP = 1.9
QUEUE_LIMIT = 7
TURN_DISTANCE = 1.2  # x=-12: last point at which a diversion is reachable
AMBULANCE = [[-20.7, .8], [.3, .8], [.3, 2.35]]


def length(path):
    return sum(math.dist(a, b) for a, b in zip(path, path[1:]))


def position(path, distance):
    if distance < 0:
        return path[0][0] + distance, path[0][1], 0
    for a, b in zip(path, path[1:]):
        segment = math.dist(a, b)
        heading = math.degrees(math.atan2(-(b[1] - a[1]), b[0] - a[0])) % 360
        if distance <= segment:
            progress = distance / segment if segment else 1
            return a[0] + (b[0] - a[0]) * progress, a[1] + (b[1] - a[1]) * progress, heading
        distance -= segment
    return path[-1][0], path[-1][1], heading


def initial():
    return {'security': {'verified': False, 'status': 'awaiting_incident', 'report_id': None},
            'marshal': {'id': 'MARSHAL', 'x': -4.4, 'z': 3.3, 'heading': 180, 'status': 'standby', 'task_id': None},
            'recovery': {'status': 'idle', 'distance': 0},
            'ambulance': {'status': 'approaching', 'distance': 0},
            'queue': [], 'cones_deployed': False, 'scene': {}}


def frame(replay, dt, controls):
    data, t = replay.hospital_state, replay.t
    security, marshal, recovery, ambulance = [data[k] for k in ('security', 'marshal', 'recovery', 'ambulance')]
    route = controls.get('route')
    acknowledged = controls.get('acknowledged', False)
    on_site = controls.get('on_site', False)
    cleared = controls.get('cleared', False)
    valid = controls.get('valid', False)

    if controls.get('incident') and security['status'] == 'awaiting_incident':
        security['status'] = 'requested'
    if acknowledged and valid:
        marshal['task_id'] = controls['task_id']
        dx, dz = -9.8 - marshal['x'], 3.1 - marshal['z']
        remaining = math.hypot(dx, dz)
        move = min(remaining, dt * 1.45)
        if remaining > .001:
            marshal.update(x=marshal['x'] + dx / remaining * move, z=marshal['z'] + dz / remaining * move,
                           heading=math.degrees(math.atan2(-dz, dx)) % 360)
        marshal['status'] = 'arrived' if remaining - move < .01 else 'travelling'
    elif marshal['task_id']:
        marshal['status'] = 'held'

    active = bool(on_site and valid and marshal['status'] == 'arrived')
    if active:
        data['cones_deployed'] = True
    if recovery['status'] == 'moving' and active:
        recovery['distance'] = min(length(RECOVERY), recovery['distance'] + dt * 1.05)
        if recovery['distance'] >= length(RECOVERY):
            recovery['status'] = 'parked'

    # Four initial arrivals have already passed the diversion junction. They
    # approach the obstruction and must subsequently leave straight ahead.
    initial_count = min(4, max(0, int((t - 5) / 2)))
    downstream = [car for car in data['queue'] if car.get('arrival_group', 'initial') == 'initial']
    if dt > 0 and len(downstream) < initial_count:
        spawn_distance = 3.0  # x=-10.2, downstream of the diversion junction
        if not downstream or downstream[-1]['distance'] - spawn_distance >= QUEUE_GAP:
            data['queue'].append({'id': f"Q{len(data['queue'])}", 'distance': spawn_distance,
                                  'route': None, 'arrival_group': 'initial'})
    # After the marshal establishes control, new arrivals approach upstream.
    # Never create an unlimited line or place a new car on an existing car.
    if dt > 0 and active and len(downstream) >= 4 and len(data['queue']) < QUEUE_LIMIT:
        upstream = [car for car in data['queue'] if car.get('arrival_group') == 'upstream']
        spawn_distance = -4.8  # x=-18, ahead of the staged ambulance
        if not upstream or upstream[-1]['distance'] - spawn_distance >= QUEUE_GAP:
            data['queue'].append({'id': f"Q{len(data['queue'])}", 'distance': spawn_distance,
                                  'route': None, 'arrival_group': 'upstream'})
    tracks = []
    if t < 5:
        hero = (-6 + 1.26 * t, .8, 0)
        hero_speed = 1.26
    else:
        hero = position(RECOVERY, recovery['distance'])
        hero_speed = 1.05 if recovery['status'] == 'moving' and active else 0
    tracks.append(track('V17', hero, hero_speed))

    preceding = []
    for index, car in enumerate(data['queue']):
        before = car['distance']
        if active and car['route'] is None:
            if cleared and recovery['status'] == 'parked':
                car['route'] = 'straight'
            elif before <= TURN_DISTANCE and route in ('route_b', 'route_c'):
                car['route'] = route
        path = ROUTES.get(car['route'], ROUTES['straight'])
        committed = car['route'] is not None
        allowed = active and (car['route'] in controls.get('allowed_routes', []) or
                              (car['route'] == 'straight' and cleared and recovery['status'] == 'parked'))
        # Before traffic control, the initial cars close the gap to V17. Once
        # control is established, they hold their existing positions until clear.
        approaching = (not data['cones_deployed'] and car.get('arrival_group', 'initial') == 'initial'
                       and not committed and not marshal['task_id'])
        if approaching:
            stop_distance = 13.5 - QUEUE_GAP * (index + 1)
            car['distance'] = min(stop_distance, before + dt * 1.15)
        elif allowed:
            car['distance'] += dt * 1.15
        elif active and not committed and before <= TURN_DISTANCE:
            # No feasible diversion: approach the marshal's upstream hold line.
            car['distance'] = min(0.0, before + dt * 1.15)
        # Follow the preceding car while sharing a lane/path, including at entry
        # to a turn. A new instruction never teleports or reverses a vehicle.
        for leader in preceding:
            same_lane = leader['route'] == car['route'] or (leader['distance'] <= TURN_DISTANCE and car['distance'] <= TURN_DISTANCE)
            if same_lane and leader['distance'] >= before:
                car['distance'] = max(before, min(car['distance'], leader['distance'] - QUEUE_GAP))
        preceding.append(car)
        if car['distance'] < length(path):
            speed = (car['distance'] - before) / dt if dt > 0 else 0.0
            tracks.append(track(car['id'], position(path, car['distance']), speed))

    approach_clear = all(not (-21 < car['x'] < 1.8 and abs(car['z'] - .8) < .9)
                         for car in tracks if car['id'].startswith('Q'))
    if t >= 10:
        if t < 12:
            ambulance['status'] = 'approaching'
            ambulance_pose = (-21.3 + .3 * (t - 10), .8, 0)
            ambulance_speed = .3
        else:
            if cleared and valid and approach_clear and recovery['status'] == 'parked':
                ambulance['distance'] = min(length(AMBULANCE), ambulance['distance'] + dt * 1.4)
            ambulance['status'] = ('arrived' if ambulance['distance'] >= length(AMBULANCE) else
                                   'entering' if ambulance['distance'] > 0 else 'staged')
            ambulance_pose = position(AMBULANCE, ambulance['distance'])
            ambulance_speed = 1.4 if cleared and valid and approach_clear and ambulance['status'] == 'entering' else 0
        tracks.append(track('AMB1', ambulance_pose, ambulance_speed, 'ambulance'))

    if ambulance['status'] == 'arrived':
        stage, message = 'complete', 'Ambulance reached the hospital entrance. Response complete.'
    elif cleared:
        stage, message = 'access_restored', 'Marshal confirmed clearance. Ambulance waits for a clear approach before entering.'
    elif not controls.get('incident'):
        stage, message = 'monitoring', 'Monitoring the hospital approach. Simulated response awaits a verified incident.'
    elif not controls.get('verification_ready', False):
        stage, message = 'security_check', 'Field officer: verify the obstruction and submit a current observation.'
    elif not valid and marshal['task_id']:
        stage, message = 'held', 'Response held. Review changed conditions and approve a current instruction; committed vehicles remain on their existing paths.'
    elif not controls.get('task_id'):
        stage, message = 'approval', 'Command: review the checks and approve the current response.'
    elif not valid:
        stage, message = 'held', 'Response held. Review changed conditions and approve a current instruction.'
    elif not acknowledged:
        stage, message = 'acknowledgement', 'Field officer: acknowledge the approved traffic-control task.'
    elif not on_site:
        stage, message = 'marshal_travelling', 'Marshal travelling to the upstream control point. Confirm arrival on the field screen.'
    elif recovery['status'] == 'idle':
        stage, message = 'traffic_control', 'Marshal diverts new arrivals upstream. Vehicles already beyond the junction wait behind V17. The field officer can start simulated recovery.'
    elif recovery['status'] == 'moving':
        stage, message = 'recovering', 'V17 is moving to the permitted recovery bay; the ambulance remains staged.'
    else:
        stage, message = 'clearance_check', 'V17 is parked clear. Wait for observed vacancy, then confirm clearance on the field screen.'
    scene = {'enabled': True, 'label': 'SIMULATED FIELD RESPONSE', 'time_s': t, 'stage': stage, 'message': message,
             'security': copy.deepcopy(security), 'marshal': copy.deepcopy(marshal), 'recovery': copy.deepcopy(recovery),
             'ambulance': copy.deepcopy(ambulance), 'routes': ROUTES,
             'active_route': route if active and route in ('route_b', 'route_c') else None,
             'cones_deployed': data['cones_deployed'] and not cleared, 'approach_clear': approach_clear,
             'spillback_point': [min((v['x'] for v in tracks if v['id'].startswith('Q') and v['speed_ms'] < .5), default=-1.6), .4, .8], 'pedestrians_b': replay.overrides['crossing_b'],
             'recovery_bay': {'x': -5.8, 'z': 2.65}}
    data['scene'] = scene
    return tracks, scene


def track(ident, pose, speed, kind='car'):
    x, z, heading = pose
    return {'id': ident, 'x': round(x, 4), 'z': round(z, 4), 'heading': heading, 'speed_ms': speed, 'kind': kind}
