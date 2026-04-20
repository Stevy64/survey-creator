"""
Simulate the JS front-end API client calls (snake_case payloads),
just to double-check that pages won't choke on field names.
"""
import io
import json
import sys
import urllib.request

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

BASE = 'http://127.0.0.1:8000/api'


def req(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, method=method,
                               headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(r, timeout=10) as resp:
        raw = resp.read()
        if resp.headers.get('Content-Type', '').startswith('application/json'):
            return resp.status, json.loads(raw.decode())
        return resp.status, f'[{len(raw)} bytes]'


# 1. List public surveys (like explore page)
st, data = req('GET', '/surveys/')
print(f'List /surveys/: {st}, count={data["count"]}')

if data['count'] == 0:
    # Create one
    st, created = req('POST', '/surveys/', {
        'title': 'Demo explore',
        'description': 'Test from simulated client',
        'theme': 'emerald',
        'is_public': True,
        'author': {'name': 'Explore Tester'},
        'questions': [
            {'order': 0, 'type': 'RATING', 'label': 'Note vol'},
            {'order': 1, 'type': 'SINGLE', 'label': 'Avion', 'options': ['A320', 'B737']},
        ],
    })
    print(f'Created: {st} id={created["id"]} short={created["short_id"]}')
    sid = created['id']

    # Submit a couple of responses
    qids = [q['id'] for q in created['questions']]
    for n in range(5):
        req('POST', f'/surveys/{sid}/responses/', {
            'answers': {qids[0]: str((n % 5) + 1), qids[1]: 'A320' if n % 2 else 'B737'},
        })
    print('5 responses submitted')

# 2. Fetch stats (like the modal does)
st, data = req('GET', '/surveys/')
if data['count']:
    one = data['results'][0]
    print(f'First survey: {one["title"]} ({one["response_count"]} rép.)')
    st, stats = req('GET', f'/surveys/{one["id"]}/stats/')
    print(f'Stats: {st}, total_responses={stats["summary"]["total_responses"]}, '
          f'questions={len(stats["questions"])}')

# 3. Search / filter
st, data = req('GET', '/surveys/?search=vol&theme=emerald')
print(f'Filtered: {st}, count={data["count"]}')

print('Client simulation OK')
