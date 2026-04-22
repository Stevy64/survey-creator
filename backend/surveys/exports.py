"""CSV and XLSX export builders for Survey responses."""
import csv
import io

from django.http import HttpResponse
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter


def _filename(survey, ext):
    safe = ''.join(c if c.isalnum() or c in '-_ ' else '_' for c in (survey.title or 'sondage')).strip() or 'sondage'
    return f'{safe[:50]}_{survey.short_id}.{ext}'


def _readable_answer(q, value):
    """Human-readable representation of a raw answer."""
    if value is None or value == '' or value == []:
        return ''
    if q.type == 'MULTIPLE' and isinstance(value, list):
        return ', '.join(str(v) for v in value)
    if q.type == 'RATING':
        try:
            return f'{int(value)}★'
        except (TypeError, ValueError):
            return str(value)
    return str(value)


def build_csv_response(survey):
    questions = list(survey.questions.all().order_by('order'))
    responses = list(survey.responses.all().order_by('submitted_at'))

    buf = io.StringIO()
    buf.write('\ufeff')  # BOM so Excel opens as UTF-8
    writer = csv.writer(buf, delimiter=',', quoting=csv.QUOTE_ALL)

    # Meta header
    writer.writerow([f'# Sondage : {survey.title}'])
    if survey.author and survey.author.name:
        writer.writerow([f'# Auteur : {survey.author.name}'])
    writer.writerow([f'# Créé le : {survey.created_at:%Y-%m-%d %H:%M}'])
    writer.writerow([f'# Export : {len(responses)} réponse(s)'])
    writer.writerow([])

    header = ['Date', 'ID réponse'] + [q.label for q in questions]
    writer.writerow(header)

    for r in responses:
        row = [r.submitted_at.strftime('%Y-%m-%d %H:%M'), str(r.id)]
        for q in questions:
            row.append(_readable_answer(q, r.answers.get(str(q.id))))
        writer.writerow(row)

    resp = HttpResponse(buf.getvalue(), content_type='text/csv; charset=utf-8')
    resp['Content-Disposition'] = f'attachment; filename="{_filename(survey, "csv")}"'
    return resp


def build_xlsx_response(survey):
    questions = list(survey.questions.all().order_by('order'))
    responses = list(survey.responses.all().order_by('submitted_at'))

    wb = Workbook()

    # ---- Sheet 1 : Synthèse ----
    s = wb.active
    s.title = 'Synthèse'
    header_font = Font(bold=True, color='FFFFFF', size=12)
    header_fill = PatternFill('solid', fgColor='1A1411')
    meta_font = Font(bold=True, color='4D4238')

    s['A1'] = 'Titre'
    s['B1'] = survey.title
    s['A2'] = 'Description'
    s['B2'] = survey.description or ''
    s['A3'] = 'Auteur'
    s['B3'] = survey.author.name if survey.author else ''
    s['A4'] = 'Email auteur'
    s['B4'] = (survey.author.email if survey.author else '') or ''
    s['A5'] = 'Créé le'
    s['B5'] = survey.created_at.strftime('%Y-%m-%d %H:%M')
    s['A6'] = 'Questions'
    s['B6'] = len(questions)
    s['A7'] = 'Réponses'
    s['B7'] = len(responses)
    s['A8'] = 'Lien public (à ouvrir sur votre site)'
    s['B8'] = f'/survey.html?id={survey.short_id}'

    for row in range(1, 9):
        s[f'A{row}'].font = meta_font

    s.column_dimensions['A'].width = 22
    s.column_dimensions['B'].width = 60

    # ---- Sheet 2 : Réponses ----
    r_sheet = wb.create_sheet('Réponses')
    headers = ['Date', 'ID réponse'] + [q.label for q in questions]
    r_sheet.append(headers)
    for col_idx in range(1, len(headers) + 1):
        cell = r_sheet.cell(row=1, column=col_idx)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(vertical='center', wrap_text=True)

    for r in responses:
        row = [r.submitted_at.strftime('%Y-%m-%d %H:%M'), str(r.id)]
        for q in questions:
            row.append(_readable_answer(q, r.answers.get(str(q.id))))
        r_sheet.append(row)

    # Auto-size columns (approximation)
    r_sheet.column_dimensions['A'].width = 18
    r_sheet.column_dimensions['B'].width = 38
    for i in range(3, len(headers) + 1):
        r_sheet.column_dimensions[get_column_letter(i)].width = 32
    r_sheet.row_dimensions[1].height = 32
    r_sheet.freeze_panes = 'C2'

    # ---- Sheet 3 : Questions ----
    q_sheet = wb.create_sheet('Questions')
    q_sheet.append(['Ordre', 'Type', 'Libellé', 'Requis', 'Options / Échelle'])
    for col_idx in range(1, 6):
        cell = q_sheet.cell(row=1, column=col_idx)
        cell.font = header_font
        cell.fill = header_fill
    for q in questions:
        extra = ''
        if q.options:
            extra = ' | '.join(str(o) for o in q.options)
        elif q.type == 'SCALE':
            extra = f'{q.scale_min}–{q.scale_max}'
        elif q.type == 'RATING':
            extra = '1–5 étoiles'
        q_sheet.append([q.order, q.type, q.label, 'Oui' if q.required else 'Non', extra])
    q_sheet.column_dimensions['A'].width = 8
    q_sheet.column_dimensions['B'].width = 14
    q_sheet.column_dimensions['C'].width = 50
    q_sheet.column_dimensions['D'].width = 10
    q_sheet.column_dimensions['E'].width = 40

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)

    resp = HttpResponse(
        buf.getvalue(),
        content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    resp['Content-Disposition'] = f'attachment; filename="{_filename(survey, "xlsx")}"'
    return resp


def google_sheets_guide(survey):
    """Return a small JSON blob explaining how to import into Google Sheets."""
    csv_url = f'/api/surveys/{survey.id}/export/csv/'
    return {
        'method': 'import',
        'description': (
            'Téléchargez le CSV puis importez-le dans Google Sheets via '
            'Fichier → Importer → Importer un fichier. Ou utilisez la '
            'formule IMPORTDATA ci-dessous pour une synchronisation en '
            'temps réel.'
        ),
        'csv_url': csv_url,
        'importdata_formula': f'=IMPORTDATA("{{base_url}}{csv_url}")',
        'steps': [
            'Créez un nouveau classeur Google Sheets.',
            'Collez la formule IMPORTDATA dans la cellule A1 (remplacez {base_url} par l\'URL publique de l\'API).',
            'Le tableau se remplit automatiquement et se met à jour à chaque ouverture.',
        ],
    }
