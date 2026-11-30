"""Import the supplied PREP 2026 question/answer PDFs without reconstructing content."""
import collections
import hashlib
import json
import pathlib
import re

import fitz

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCE_ROOT = pathlib.Path('/Users/farahs/Downloads')
ASSETS = ROOT / 'public/images/prep-2026'
ASSETS.mkdir(parents=True, exist_ok=True)
DOCS = {}
FILES = {}
for block in (1, 2, 3):
    for kind in ('Questions', 'Answers'):
        filename = f'PREP_2026_Block{block:02}_{kind}' + (' 2' if (block, kind) == (1, 'Answers') else '') + '.pdf'
        source = SOURCE_ROOT / filename
        DOCS[block, kind] = fitz.open(source)
        FILES[block, kind] = {'filename': filename, 'sha256': hashlib.sha256(source.read_bytes()).hexdigest(), 'pages': len(DOCS[block, kind])}


def native_lines(page):
    lines = []
    for block in page.get_text('dict')['blocks']:
        for line in block.get('lines', []):
            value = ''.join(span['text'] for span in line['spans']).strip()
            if not value:
                continue
            if re.match(r'^PREP\s+2026\s*[|/]', value, re.I) or value == 'Answers • PREP Pearls • Critiques':
                continue
            if re.match(r'^Figure\s*[•·].*supplied with Question', value):
                continue
            if re.match(r'^Clinical figure relevant to Question', value):
                continue
            if line['bbox'][1] >= page.rect.height - 38:
                continue
            lines.append({'text': value, 'bbox': tuple(line['bbox'])})
    return sorted(lines, key=lambda line: (round(line['bbox'][1], 1), line['bbox'][0]))


def compact(text):
    return re.sub(r'\s+', ' ', re.sub(r'(?<=\w)-\s+(?=\w)', '-', text)).strip()


def group_answers(block):
    groups = collections.defaultdict(list)
    current = None
    for page_index, page in enumerate(DOCS[block, 'Answers']):
        lines = native_lines(page)
        heading = next((re.match(r'^Question\s+(\d+)\s*(?:/\s*20|\||$)', line['text']) for line in lines if re.match(r'^Question\s+(\d+)\s*(?:/\s*20|\||$)', line['text'])), None)
        if heading:
            current = int(heading[1])
        if current is not None:
            groups[current].append({'page': page_index + 1, 'lines': lines})
    assert sorted(groups) == list(range(1, 21))
    return groups


def laboratory_table(page, lines, option_heading):
    header = next((line for line in lines if line['text'] == 'Laboratory test'), None)
    if not header:
        return None, None
    result = next(line for line in lines if line['text'] == 'Result' and abs(line['bbox'][1] - header['bbox'][1]) < 4)
    clip = fitz.Rect(header['bbox'][0] - 6, header['bbox'][3] + 1, page.rect.width - 35, option_heading['bbox'][1] - 5)
    words = sorted(page.get_text('words', clip=clip), key=lambda word: (word[1], word[0]))
    groups = []
    for word in words:
        center = (word[1] + word[3]) / 2
        row = next((row for row in groups if abs(row['center'] - center) < 3), None)
        if row is None:
            row = {'center': center, 'left': [], 'right': []}
            groups.append(row)
        row['left' if word[0] < result['bbox'][0] - 10 else 'right'].append(word)
    rows = []
    for row in sorted(groups, key=lambda row: row['center']):
        left = compact(' '.join(word[4] for word in sorted(row['left'], key=lambda word: word[0])))
        right = compact(' '.join(word[4] for word in sorted(row['right'], key=lambda word: word[0])))
        assert left and right, ('Incomplete table row', left, right)
        rows.append([left, right])
    assert rows
    region = (header['bbox'][1] - 2, option_heading['bbox'][1] - 5)
    return {'title': 'Laboratory results', 'columns': ['Laboratory test', 'Result'], 'rows': rows}, region


# Block 3 is a different layout, with question and answer continuation pages.
BLOCK3_FIGURE_TEXT = {
    ('Questions', 3): [(5, 7)],
    ('Questions', 5): [(6, 8)],
    ('Questions', 10): [(3, 5)],
    ('Questions', 12): [(4, 6)],
    ('Questions', 15): [(4, 6)],
    ('Questions', 22): [(6, 8)],
    ('Answers', 2): [(8, 10)],
    ('Answers', 12): [(2, 4)],
    ('Answers', 20): [(8, 10), (11,)],
    ('Answers', 33): [(1, 3)],
    ('Answers', 38): [(1, 3)],
}
BLOCK3_IMAGE_TABLES = {
    5: 'Clinical classification of pulmonary hypertension',
    28: 'Differential diagnosis of inborn errors of metabolism',
    29: 'Laboratory findings distinguishing inborn errors of metabolism',
    34: 'Clinical conditions that mimic infantile botulism',
}


def block3_table_cell(cell):
    value = re.sub(r'\b(PCO|HCO|PO)\n([23])\b', r'\1\2', cell or '')
    # The source prints these cell-count exponents as superscripts.
    value = re.sub(r'\b10([39])(?=/[μL])', lambda match: '10' + match[1].translate(str.maketrans('39', '³⁹')), value)
    return compact(value)


def block3_pages(kind, media):
    doc = DOCS[3, kind]
    groups = collections.defaultdict(list)
    current = None
    for page in doc:
        number = page.number + 1
        if (kind, number) == ('Answers', 1):
            continue  # The overview key is verified separately.
        blocks = {}
        for block in page.get_text('dict', flags=fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES)['blocks']:
            if block['bbox'][1] >= page.rect.height - 38:
                continue
            value = compact(' '.join(''.join(span['text'] for span in line['spans']) for line in block['lines']))
            if value:
                blocks[block['number']] = (value, fitz.Rect(block['bbox']))
        headings = [int(match[1]) for value, _ in blocks.values() if (match := re.fullmatch(r'Question (\d+)', value))]
        if headings:
            assert len(headings) == 1 and headings[0] == len(groups) + 1, (kind, number, headings)
            current = headings[0]
        assert current is not None, (kind, number)

        tables = []
        table_regions = []
        if kind == 'Questions':
            for table in page.find_tables(strategy='lines_strict').tables:
                columns, *rows = [
                    [block3_table_cell(cell) for cell in row]
                    for row in table.extract()
                ]
                assert columns[0] in ('Laboratory Test', 'Test') and all(columns), (number, columns)
                tables.append({'title': 'Arterial blood gas' if current == 4 else 'Laboratory results', 'columns': columns, 'rows': rows})
                table_regions.append(fitz.Rect(table.bbox))
        captions = BLOCK3_FIGURE_TEXT.get((kind, number), [])
        skip = {block_id for caption in captions for block_id in caption}
        figures = []
        role = 'question' if kind == 'Questions' else 'explanation'
        images = sorted(page.get_image_info(xrefs=True), key=lambda image: (image['bbox'][1], image['bbox'][0]))
        assert len(images) == (len(captions) or int(kind == 'Answers' and number in BLOCK3_IMAGE_TABLES))
        for index, info in enumerate(images, 1):
            caption = ' '.join(blocks[block_id][0] for block_id in captions[index - 1]) if captions else BLOCK3_IMAGE_TABLES[number]
            if (kind, number, index) == ('Answers', 20, 2):
                caption += ' Source: Centers for Disease Control and Prevention.'
            extracted = doc.extract_image(info['xref'])
            data, extension = extracted['image'], extracted['ext']
            if (kind, number, index) in [('Questions', 12, 1), ('Answers', 20, 1)]:
                # These source assets are photographs. Retain a readable zoom size without the multi-megabyte PNGs.
                pixmap = fitz.Pixmap(doc, info['xref'])
                if pixmap.width > 1600:
                    pixmap = fitz.Pixmap(pixmap, 1600, round(pixmap.height * 1600 / pixmap.width))
                data, extension = pixmap.tobytes('jpg', jpg_quality=94), 'jpeg'
            filename = f'block3-q{current:02}-{role}-{number:02}-{index}.{extension}'
            (ASSETS / filename).write_bytes(data)
            label = f'Block 3, Q{current} — {"Table" if kind == "Answers" and number in BLOCK3_IMAGE_TABLES else "Figure"}'
            figures.append({'src': f'/PICUMCQBANK/images/prep-2026/{filename}', 'label': label, 'caption': caption})
            media.append({
                'block': 3, 'question': current, 'kind': kind, 'page': number, 'filename': filename,
                'sha256': hashlib.sha256(data).hexdigest(), 'sourceImageSha256': hashlib.sha256(extracted['image']).hexdigest(),
            })

        body = [
            value for block_id, (value, rect) in blocks.items()
            if block_id not in skip
            and not any(region.contains(rect) for region in table_regions)
            and not re.fullmatch(r'Question \d+|2026 PREP Blocks ICU 3|Questions and Choices', value)
            and value != 'Source: Centers for Disease Control and Prevention.'
        ]
        groups[current].append({'page': number, 'body': body, 'tables': tables, 'figures': figures})
    assert list(groups) == list(range(1, 21))
    return groups


def import_block3(questions, items, media):
    question_pages = block3_pages('Questions', media)
    answer_pages = block3_pages('Answers', media)
    key, = DOCS[3, 'Answers'][0].find_tables(strategy='lines_strict').tables
    overview = {int(number): compact(answer) for number, answer in key.extract()[1:]}
    for number, pages in question_pages.items():
        prompt = '\n'.join(paragraph for page in pages for paragraph in page['body'])
        options = list(re.finditer(r'(?m)^([A-D])\.\s+', prompt))
        assert [option[1] for option in options] == list('ABCD'), (number, prompt)
        choices = {
            option[1]: compact(prompt[option.end():options[index + 1].start() if index < 3 else len(prompt)])
            for index, option in enumerate(options)
        }
        answer_page_group = answer_pages[number]
        answer_text = '\n'.join(paragraph for page in answer_page_group for paragraph in page['body'])
        answer = re.fullmatch(r'Correct answer\s*([A-D])\.\s*(.+)', answer_text.splitlines()[0])
        assert answer and overview[number] == f'{answer[1]}. {answer[2]}' and choices[answer[1]] == answer[2], (number, answer_text[:150], choices)
        _, _, content = answer_text.partition('\nPREP Pearls\n')
        pearls_text, _, critique = content.partition('\nCritique\n')
        pearls = [compact(pearl) for pearl in pearls_text.split('•') if compact(pearl)]
        scenario = compact(prompt[:options[0].start()])
        assert scenario and critique and pearls and all(choices.values()), number
        question = {
            'id': 9040 + number, 'title': f'PREP 2026 Block 3 Question {number}',
            'scenario': scenario, 'choices': choices, 'correctAnswer': answer[1], 'correctAnswerText': answer[2],
            'explanation': critique.replace(' • ', '\n• ') + '\n\nPREP Pearls:\n' + '\n'.join('• ' + pearl for pearl in pearls),
            'source': 'PREP 2026 — ICU Block 3', 'category': 'PREP 2026 - Block 3',
        }
        tables = []
        for page in pages:
            for table in page['tables']:
                if number == 5 and tables:
                    assert tables[-1]['columns'] == table['columns']
                    tables[-1]['rows'].extend(table['rows'])
                else:
                    tables.append(table)
        if tables:
            question['clinicalData'] = tables
        if number == 11:
            question['sourceNotes'] = ['The source prints a temperature of 39.5 °F and gives inconsistent paired units for some laboratory values. The printed values are retained.']

        visuals = {}
        for role, group in [('question', pages), ('explanation', answer_page_group)]:
            figures = [figure for page in group for figure in page['figures']]
            if figures:
                visuals[role] = figures
        if visuals:
            question['visuals'] = visuals
        questions.append(question)
        items.append({
            'block': 3, 'questionNumber': number, 'id': question['id'],
            'questionPage': pages[0]['page'], 'questionPages': [page['page'] for page in pages],
            'answerPages': [page['page'] for page in answer_page_group],
            'answer': answer[1], 'sourceAnswerText': answer[2], 'tableRows': sum(len(table['rows']) for table in tables),
            'pearls': len(pearls), 'critiqueCharacters': len(critique), 'sourceNotes': question.get('sourceNotes', []),
            'questionFigures': len(visuals.get('question', [])), 'explanationFigures': len(visuals.get('explanation', [])),
        })


media = []
questions = []
items = []
for block in (1, 2):
    answers = group_answers(block)
    qdoc = DOCS[block, 'Questions']
    assert len(qdoc) == 20
    for number, page in enumerate(qdoc, 1):
        lines = native_lines(page)
        heading = next(line for line in lines if re.fullmatch(rf'Question\s+0?{number}(?:\s*/\s*20)?', line['text']))
        option_heading = next(line for line in lines if line['text'] in ('Select one answer:', 'Answer choices'))
        table, table_region = laboratory_table(page, lines, option_heading)
        scenario_lines = [line['text'] for line in lines if line['bbox'][1] > heading['bbox'][3] and line['bbox'][3] < option_heading['bbox'][1] and not (table_region and table_region[0] <= line['bbox'][1] <= table_region[1])]
        scenario = compact(' '.join(scenario_lines))
        options_text = '\n'.join(line['text'] for line in lines if line['bbox'][1] > option_heading['bbox'][3])
        choice_matches = list(re.finditer(r'(?m)^([A-D])\.\s*', options_text))
        assert [match[1] for match in choice_matches] == list('ABCD'), (block, number, options_text)
        choices = {match[1]: compact(options_text[match.end(): choice_matches[index + 1].start() if index + 1 < len(choice_matches) else len(options_text)]) for index, match in enumerate(choice_matches)}
        answer_pages = answers[number]
        answer_text = '\n'.join(line['text'] for answer_page in answer_pages for line in answer_page['lines'])
        answer = re.search(r'Correct answer\s*:?\s*([A-D])\.\s*([^\n]+)', answer_text)
        assert answer, (block, number, 'No source answer')
        pearl_marker = re.search(r'(?m)^PREP Pearls\s*$', answer_text)
        critique_marker = re.search(r'(?m)^Critique\s*$', answer_text)
        assert pearl_marker and critique_marker and critique_marker.start() > pearl_marker.end()
        pearl_text = answer_text[pearl_marker.end():critique_marker.start()].strip()
        pearls = [compact(text) for text in re.split(r'[•]', pearl_text) if compact(text)]
        critique = compact(answer_text[critique_marker.end():])
        explanation_data = []
        if (block, number) == (2, 18):
            answer_page = DOCS[block, 'Answers'][answer_pages[-1]['page'] - 1]
            triage, _ = laboratory_table(answer_page, answer_pages[-1]['lines'], {'bbox': (0, answer_page.rect.height - 38, 0, 0)})
            assert triage and len(triage['rows']) == 4
            triage.update(title='JumpSTART: category summary', columns=['Category', 'Description'])
            explanation_data.append(triage)
            critique = critique.split('JumpSTART: category summary')[0].strip()
        if (block, number) == (2, 19):
            marker = 'HLH-2004 criteria (5 of 8)'
            criteria_text = answer_text.split(marker, 1)[1]
            criteria = [compact(value) for value in criteria_text.split('•') if compact(value)]
            assert len(criteria) == 8
            explanation_data.append({'title': marker, 'columns': ['Criterion'], 'rows': [[criterion] for criterion in criteria]})
            critique = critique.split(marker)[0].strip()
        source_notes = []
        if (block, number) == (1, 15):
            note = re.search(r'The marked answer in the source is C.*?rather than hidden\.', critique)
            assert note
            source_notes.append(note[0])
            critique = compact(critique.replace(note[0], ''))
        assert scenario and all(choices.values()) and critique and pearls
        question = {'id': 9000 + (block - 1) * 20 + number, 'title': f'PREP 2026 Block {block} Question {number}', 'scenario': scenario, 'choices': choices, 'correctAnswer': answer[1], 'correctAnswerText': choices[answer[1]], 'explanation': critique + '\n\nPREP Pearls:\n' + '\n'.join('• ' + pearl for pearl in pearls), 'source': f'PREP 2026 — ICU Block {block}', 'category': f'PREP 2026 - Block {block}'}
        if table:
            question['clinicalData'] = [table]
        if explanation_data:
            question['explanationData'] = explanation_data
        if source_notes:
            question['sourceNotes'] = source_notes
        visuals = collections.defaultdict(list)
        question_image_hashes = set()
        for kind, source_pages in [('Questions', [number]), ('Answers', [item['page'] for item in answer_pages])]:
            for page_number in source_pages:
                source_page = DOCS[block, kind][page_number - 1]
                for index, image in enumerate(source_page.get_images(), 1):
                    pixmap = fitz.Pixmap(DOCS[block, kind], image[0])
                    pixel_hash = hashlib.sha256(pixmap.samples).hexdigest()
                    if kind == 'Answers' and pixel_hash in question_image_hashes:
                        media.append({'block': block, 'question': number, 'kind': kind, 'page': page_number, 'duplicateQuestionFigure': True, 'pixelSha256': pixel_hash})
                        continue
                    if kind == 'Questions':
                        question_image_hashes.add(pixel_hash)
                    extracted = DOCS[block, kind].extract_image(image[0])
                    role = 'question' if kind == 'Questions' else 'explanation'
                    filename = f'block{block}-q{number:02}-{role}-{index}.{extracted["ext"]}'
                    data = extracted['image']
                    (ASSETS / filename).write_bytes(data)
                    figure_number = len(visuals[role]) + 1
                    visuals[role].append({'src': f'/PICUMCQBANK/images/prep-2026/{filename}', 'label': f'Block {block}, Q{number} — {"Figure" if role == "question" else "Explanation figure"} {figure_number}', 'caption': f'Figure supplied with PREP 2026 Block {block}, Question {number}.'})
                    media.append({'block': block, 'question': number, 'kind': kind, 'page': page_number, 'filename': filename, 'sha256': hashlib.sha256(data).hexdigest(), 'pixelSha256': pixel_hash})
        if visuals:
            question['visuals'] = dict(visuals)
        questions.append(question)
        items.append({'block': block, 'questionNumber': number, 'id': question['id'], 'questionPage': number, 'answerPages': [answer_page['page'] for answer_page in answer_pages], 'answer': answer[1], 'sourceAnswerText': answer[2], 'tableRows': len(table['rows']) if table else 0, 'pearls': len(pearls), 'critiqueCharacters': len(critique), 'sourceNotes': source_notes, 'questionFigures': len(visuals['question']), 'explanationFigures': len(visuals['explanation'])})

import_block3(questions, items, media)

# Independently cross-check the Block 1 overview key against the per-item answers.
key_text = DOCS[1, 'Answers'][0].get_text()
key = dict((int(match[0]), match[1]) for match in re.findall(r'Q(\d{2})\s+([A-D])', key_text))
assert len(key) == 20
assert all(key[number] == questions[number - 1]['correctAnswer'] for number in key)
assert len(questions) == 60 and len(set(q['id'] for q in questions)) == 60
output = '// Generated by scripts/import-prep-2026.py from the supplied study PDFs.\nimport type { Question } from "@/types/question";\n\nexport const prep2026Questions: Question[] = ' + json.dumps(questions, indent=2, ensure_ascii=False) + ';\n'
(ROOT / 'data/prep-2026-questions.ts').write_text(output)
summary = {'questions': len(questions), 'blocks': 3, 'withExplanations': sum(bool(q['explanation']) for q in questions), 'withPrepPearls': sum(bool(i['pearls']) for i in items), 'clinicalTables': sum(bool(q.get('clinicalData')) for q in questions), 'explanationDataBlocks': sum(len(q.get('explanationData', [])) for q in questions), 'questionFigures': sum(i['questionFigures'] for i in items), 'explanationFigures': sum(i['explanationFigures'] for i in items), 'sourceNotes': sum(bool(i['sourceNotes']) for i in items), 'duplicateAnswerFiguresLinkedToQuestion': sum(bool(m.get('duplicateQuestionFigure')) for m in media)}
audit = {**summary, 'sources': [{'block': block, 'kind': kind, **info} for (block, kind), info in FILES.items()], 'items': items, 'media': media, 'provenance': 'Question wording, answer markings, pearls, critiques, figures and table values are from the supplied typeset study editions. The supplied summaries are retained; no new clinical guidance or missing content is generated.'}
(ROOT / 'data/prep-2026-audit.json').write_text(json.dumps(audit, indent=2, ensure_ascii=False) + '\n')
print(json.dumps(summary, indent=2))
