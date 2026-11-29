"""Import the typed 2020 section and reviewed scan transcriptions for 2019/2017."""
import argparse
import hashlib
import json
import re
from pathlib import Path
import fitz

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / 'tmp/pdfs/pcckmp'
QUESTION = re.compile(r'^\s*Question\s*#?\s*(\d+)\b\s*[:.]?', re.I | re.M)
ANSWER = re.compile(r'^\s*ANSWER\s*[:;.]?\s*([A-E])\b', re.I | re.M)
OPTIONS = re.compile(r'^\s*([A-E])\s*[.)]\s*', re.M)
YEARS = {2020: 15000, 2019: 16000, 2017: 17000}

def clean(text):
    text = re.sub(r'\\([0-9A-F]{2})', lambda m: bytes([int(m[1], 16)]).decode('cp1252'), text)
    return ' '.join(text.split())

def item(year, number, stem, choices, key=None, explanation=None):
    return dict(id=YEARS[year]+number, title=f'PCCKMP {year} Question {number}',
                scenario=clean(stem), choices={k: clean(v) for k,v in choices.items()},
                correctAnswer=key, correctAnswerText=clean(choices[key]) if key else None,
                explanation=explanation, category=f'PCCKMP {year}', source=f'PCCKMP {year}')

def parse_native(doc):
    pages = [doc[i].get_text() for i in range(405)]
    starts = [(int(m[1]), i, m.end()) for i,t in enumerate(pages) if (m:=QUESTION.search(t))]
    assert [n for n,_,_ in starts] == list(range(1,201))
    for j,(number,index,start) in enumerate(starts):
        end = starts[j+1][1] if j+1<len(starts) else 405
        text = '\n'.join([pages[index][start:]] + pages[index+1:end])
        answer = ANSWER.search(text)
        prompt = text[:answer.start()]
        options = list(OPTIONS.finditer(prompt))
        choices = {m[1]: prompt[m.end(): options[k+1].start() if k+1<len(options) else len(prompt)]
                   for k,m in enumerate(options)}
        if number==2:
            choices['D'] = choices['D'].split('Parameter')[0]
        rationale = clean(text[answer.end():]) or None
        q = item(2020,number,prompt[:options[0].start()],choices,answer[1],rationale)
        yield q, dict(number=number,pages=list(range(index+1,end+1)), key='printed')

def read_json(file):
    return json.loads(file.read_text())

def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def build(source, companion, years):
    doc = fitz.open(source)
    assert len(doc)==754
    reviewed = read_json(ROOT/'data/pcckmp-archive-review.json')
    assert sha(source) == reviewed['sourceSha256']
    companion_doc = fitz.open(companion) if companion else None
    if companion:
        assert sha(companion) == reviewed['companionSha256']
    figures = reviewed.get('figures',[])
    directory=ROOT/'public/images/pcckmp-archive'
    directory.mkdir(parents=True,exist_ok=True)
    questions, audit = [], {}
    for year in years:
        records = list(parse_native(doc)) if year==2020 else [
            (item(year,r['number'],r['scenario'],r['choices'],r.get('key'),r.get('explanation')),r)
            for r in reviewed['scans'][str(year)]]
        for q,r in records:
            number=r['number']
            if r.get('archiveOnlyNumber'):
                q['title'] = f'PCCKMP {year} — PDF page {r["pages"][0]}'
            for field,value in reviewed.get('nativeOverrides',{}).get(str(number),{}).items() if year==2020 else []:
                q[field]=value
            q['references']=[f"Combined archive PDF, pages {', '.join(map(str,r['pages']))}."]
            if r.get('visuals'):
                q['visuals'] = r['visuals']
            if r.get('notes'):
                q['sourceNotes']=r['notes']
            for f in figures:
                if (f['year'],f['number'])!=(year,number):continue
                file=directory/f['filename']
                pdf=companion_doc if f.get('companion') else doc
                if pdf:
                    p=pdf[f['page']-1]
                    clip=fitz.Rect(f['crop'])
                    assert p.rect.contains(clip),f
                    p.get_pixmap(matrix=fitz.Matrix(2,2),clip=clip).save(file)
                assert file.is_file(),file
                q.setdefault('visuals',{}).setdefault(f['role'],[]).append(
                    dict(src=f'/images/pcckmp-archive/{file.name}',label=f['label'],caption=f['caption']))
            if year!=2020 and not q['correctAnswer']:
                q['sourceNotes']=[*q.get('sourceNotes',[]),'The archive does not provide an official answer key for this question.']
            if q['correctAnswer']:
                q['correctAnswerText']=q['choices'][q['correctAnswer']]
            keys=list(q['choices'])
            assert q['scenario'] and keys in [list('ABC'),list('ABCD'),list('ABCDE'),list('ABCDEF')] and all(q['choices'].values()),q
            questions.append(q)
        audit[year]=dict(questions=len(records), keyed=sum(bool(q['correctAnswer']) for q,_ in records),
                         explanations=sum(bool(q['explanation']) for q,_ in records),
                         sourceNumbers=[r['number'] for _,r in records])
    assert len({q['id'] for q in questions})==len(questions)
    (ROOT/'data/pcckmp-archive-questions.ts').write_text(
        '// Generated by scripts/import-pcckmp-archive.py.\nimport type { Question } from "@/types/question";\n\n'
        'export const pcckmpArchiveQuestions: Question[] = '+json.dumps(questions,ensure_ascii=False,indent=2)+';\n')
    (ROOT/'data/pcckmp-archive-audit.json').write_text(json.dumps(audit,indent=2)+'\n')
    print(json.dumps({y:{k:v for k,v in r.items() if k!='sourceNumbers'} for y,r in audit.items()},indent=2))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('--companion',type=Path)
    parser.add_argument('--years',type=int,nargs='+',default=list(YEARS))
    args=parser.parse_args()
    build(args.source,args.companion,args.years)
