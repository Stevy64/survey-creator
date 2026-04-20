"""
Aggregation helpers for the Survey stats endpoint.

Given a Survey and its list of Responses, produces a JSON-ready
dict consumed by the frontend stats modal (charts + summary).
"""
from collections import Counter, defaultdict
from datetime import timedelta
from statistics import mean, median


def _safe_float(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def build_stats(survey):
    questions = list(survey.questions.all().order_by('order'))
    responses = list(survey.responses.all().only('answers', 'submitted_at'))

    total = len(responses)
    first_at = responses[-1].submitted_at if responses else None
    last_at = responses[0].submitted_at if responses else None

    # Submissions per day (for a sparkline)
    by_day = defaultdict(int)
    for r in responses:
        by_day[r.submitted_at.date().isoformat()] += 1
    submissions_by_day = [
        {'date': d, 'count': c}
        for d, c in sorted(by_day.items())
    ]

    # Per-question aggregation
    q_stats = []
    for q in questions:
        qid = str(q.id)
        values = [r.answers.get(qid) for r in responses]
        # Filter out empty answers (None / "" / [])
        answered = [v for v in values if v not in (None, '', [], {})]
        response_count = len(answered)
        skip_rate = 0 if total == 0 else round(100 * (total - response_count) / total, 1)

        entry = {
            'id': qid,
            'order': q.order,
            'type': q.type,
            'label': q.label,
            'help_text': q.help_text,
            'required': q.required,
            'response_count': response_count,
            'skip_rate': skip_rate,
        }

        if q.type in ('SINGLE', 'SELECT'):
            counter = Counter(str(v) for v in answered)
            entry['data'] = {
                'kind': 'categorical',
                'entries': [{'label': lbl, 'count': c} for lbl, c in counter.most_common()],
                'options': q.options or [],
            }

        elif q.type == 'MULTIPLE':
            flat = []
            for v in answered:
                if isinstance(v, list):
                    flat.extend([str(x) for x in v])
                else:
                    flat.append(str(v))
            counter = Counter(flat)
            entry['data'] = {
                'kind': 'multi',
                'entries': [{'label': lbl, 'count': c} for lbl, c in counter.most_common()],
                'options': q.options or [],
                'total_selections': len(flat),
                'avg_selections_per_response': round(len(flat) / response_count, 2) if response_count else 0,
            }

        elif q.type == 'SCALE':
            nums = [n for n in (_safe_float(v) for v in answered) if n is not None]
            smin = q.scale_min if q.scale_min is not None else 1
            smax = q.scale_max if q.scale_max is not None else 5
            distribution = []
            for i in range(int(smin), int(smax) + 1):
                distribution.append({'value': i, 'count': sum(1 for n in nums if int(n) == i)})
            entry['data'] = {
                'kind': 'scale',
                'min': smin,
                'max': smax,
                'min_label': q.scale_min_label,
                'max_label': q.scale_max_label,
                'avg': round(mean(nums), 2) if nums else None,
                'median': round(median(nums), 2) if nums else None,
                'distribution': distribution,
            }

        elif q.type == 'RATING':
            nums = [n for n in (_safe_float(v) for v in answered) if n is not None]
            distribution = [{'stars': i, 'count': sum(1 for n in nums if int(n) == i)} for i in range(1, 6)]
            entry['data'] = {
                'kind': 'rating',
                'avg': round(mean(nums), 2) if nums else None,
                'distribution': distribution,
            }

        elif q.type in ('TEXT', 'TEXTAREA'):
            texts = [str(v).strip() for v in answered if str(v).strip()]
            lengths = [len(t) for t in texts]
            entry['data'] = {
                'kind': 'text',
                'sample': texts[:10],
                'avg_length': round(mean(lengths), 1) if lengths else 0,
                'max_length': max(lengths) if lengths else 0,
                'min_length': min(lengths) if lengths else 0,
            }

        q_stats.append(entry)

    # Global summary
    completion_rate = None
    if total and questions:
        full_answer_count = sum(
            1 for r in responses
            if all(
                r.answers.get(str(q.id)) not in (None, '', [], {})
                for q in questions if q.required
            )
        )
        completion_rate = round(100 * full_answer_count / total, 1)

    # Average answers per response
    avg_answers = 0
    if total:
        filled = [
            sum(1 for v in r.answers.values() if v not in (None, '', [], {}))
            for r in responses
        ]
        avg_answers = round(mean(filled), 2) if filled else 0

    # Response rate over last 7 days vs previous 7
    trend_pct = None
    if last_at:
        cutoff = last_at - timedelta(days=7)
        cutoff_prev = last_at - timedelta(days=14)
        last_week = sum(1 for r in responses if r.submitted_at > cutoff)
        prev_week = sum(
            1 for r in responses
            if cutoff_prev < r.submitted_at <= cutoff
        )
        if prev_week:
            trend_pct = round(100 * (last_week - prev_week) / prev_week, 1)
        elif last_week:
            trend_pct = 100.0

    return {
        'survey_id': str(survey.id),
        'short_id': survey.short_id,
        'title': survey.title,
        'description': survey.description,
        'theme': survey.theme,
        'author': {
            'id': str(survey.author.id) if survey.author else None,
            'name': survey.author.name if survey.author else '',
        } if survey.author else None,
        'summary': {
            'total_responses': total,
            'question_count': len(questions),
            'completion_rate': completion_rate,
            'avg_answers_per_response': avg_answers,
            'trend_pct_7d': trend_pct,
            'first_response_at': first_at.isoformat() if first_at else None,
            'last_response_at': last_at.isoformat() if last_at else None,
            'created_at': survey.created_at.isoformat(),
        },
        'submissions_by_day': submissions_by_day,
        'questions': q_stats,
    }
