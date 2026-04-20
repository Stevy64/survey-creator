"""Quick smoke test: POST survey, submit responses, GET stats + export."""
import io
import json
import sys
import urllib.request
import urllib.error

# Windows console may be cp1252 - force utf-8 output
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')


BASE = 'http://127.0.0.1:8789/api'


def req(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, method=method,
                               headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            ct = resp.headers.get('Content-Type', '')
            raw = resp.read()
            if 'application/json' in ct:
                return resp.status, json.loads(raw.decode())
            return resp.status, f'[binary {len(raw)} bytes, type={ct}]'
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(errors='ignore')


def main():
    print('--- POST /surveys/ ---')
    status, created = req('POST', '/surveys/', {
        'title': 'Satisfaction vol EAMAC',
        'description': 'Test smoke',
        'theme': 'rose',
        'status': 'published',
        'is_public': True,
        'author': {'name': 'Steevi', 'email': 'steevi@example.com'},
        'questions': [
            {'order': 0, 'type': 'TEXT', 'label': 'Prénom', 'required': True},
            {'order': 1, 'type': 'SINGLE', 'label': 'Avion', 'options': ['A320', 'ATR72', 'B737']},
            {'order': 2, 'type': 'RATING', 'label': 'Note globale'},
            {'order': 3, 'type': 'SCALE', 'label': 'Recommandation', 'scale_min': 0, 'scale_max': 10},
            {'order': 4, 'type': 'MULTIPLE', 'label': 'Points forts', 'options': ['Confort', 'Équipage', 'Ponctualité', 'Repas']},
        ],
    })
    print(status, json.dumps(created, ensure_ascii=False, indent=2)[:500])
    if status >= 300:
        sys.exit(1)

    sid = created['id']
    qids = [q['id'] for q in created['questions']]

    print('\n--- POST 3 responses ---')
    samples = [
        {'answers': {qids[0]: 'Alice', qids[1]: 'A320', qids[2]: '5', qids[3]: '9',
                     qids[4]: ['Confort', 'Équipage']}},
        {'answers': {qids[0]: 'Bob', qids[1]: 'ATR72', qids[2]: '4', qids[3]: '7',
                     qids[4]: ['Ponctualité']}},
        {'answers': {qids[0]: 'Charlie', qids[1]: 'A320', qids[2]: '5', qids[3]: '10',
                     qids[4]: ['Confort', 'Ponctualité', 'Repas']}},
    ]
    for s in samples:
        st, r = req('POST', f'/surveys/{sid}/responses/', s)
        # Extract exception title from Django HTML traceback
        if isinstance(r, str) and '<title>' in r:
            start = r.find('<title>') + 7
            end = r.find('</title>', start)
            print('   ->', st, r[start:end][:200])
            # pysummary extract
            if '<pre class="exception_value">' in r:
                a = r.find('<pre class="exception_value">') + len('<pre class="exception_value">')
                b = r.find('</pre>', a)
                print('      MSG:', r[a:b][:300])
        else:
            print('   ->', st, str(r)[:400])

    print('\n--- GET /stats/ ---')
    st, stats = req('GET', f'/surveys/{sid}/stats/')
    print(st)
    print(json.dumps(stats['summary'], ensure_ascii=False, indent=2))
    print('questions:')
    for q in stats['questions']:
        print(f"   [{q['type']}] {q['label']} → {json.dumps(q['data'], ensure_ascii=False)[:120]}")

    print('\n--- GET /export/csv/ ---')
    st, body = req('GET', f'/surveys/{sid}/export/csv/')
    print(st, body[:200] if isinstance(body, str) else body)

    print('\n--- GET /export/xlsx/ ---')
    st, body = req('GET', f'/surveys/{sid}/export/xlsx/')
    print(st, body)

    print('\n--- GET /surveys/ (public list) ---')
    st, lst = req('GET', '/surveys/')
    print(st, f"{lst.get('count', 0)} sondages publics")

    print('\n--- GET /by-short/ ---')
    st, bys = req('GET', f'/surveys/by-short/{created["short_id"]}/')
    print(st, bys['title'])

    print('\nSmoke OK')


if __name__ == '__main__':
    main()
