from pathlib import Path
import json, re, pdfplumber
root=Path(__file__).resolve().parents[1]
data=root/'shared/data'
config=json.loads((data/'availability.json').read_text())
words=pdfplumber.open(next((root/'resources').glob('*Retained*pdf'))).pages[0].extract_words()
print('Team Players Overseas Salary Deduction Available (lakh)')
rows=[]
for i,team in enumerate('CSK DC GT KKR LSG MI PBKS RR RCB SRH'.split()):
    x=53+94.1*(i%5)
    y=147 if i<5 else 471
    lines={}
    for w in words:
        if x<=w['x0']<x+94 and y<=w['top']<y+242:
            lines.setdefault(round((w['top']-y)/8.5),[]).append(w['text'])
    lines=[l for l in lines.values() if '=' not in l]

    for line in lines[:-5]:
        name=' '.join(line[:-1]).strip('* ').replace('(T)','').strip()
        rows.append(dict(team=team,name=name,salaryLakh=int(line[-1]),isOverseas='*' in ''.join(line),traded='(T)' in ''.join(line),removedAfterRetention=name in config['removedAfterRetention'].get(team,[])))
    group=[p for p in rows if p['team']==team]
    totals=[int(l[-1]) for l in lines[-5:]]
    print(team,*totals)
    assert [len(group),sum(p['isOverseas'] for p in group),sum(p['salaryLakh'] for p in group)]==totals[:3]
    assert 13000-sum(totals[2:4])==totals[4]
    t=next(t for t in json.loads((data/'teams.json').read_text()) if t['code']==team)
    active=[p for p in group if not p['removedAfterRetention']]
    assert (len(active),sum(p['isOverseas'] for p in active),totals[4]+sum(p['salaryLakh'] for p in group if p['removedAfterRetention']))==(t['players'],8-t['overseasSlots'],t['purseLakh'])
def key(s):return re.sub('[^a-z]','',s.lower())
file=data/'retained.json'
old=json.loads(file.read_text()) if file.exists() else []
roles={key(p['name']):p for p in old}
for p in rows:
    prior=roles.get(key(p['name']),dict(role='BAT',bowlingType=None))
    p.update(role=prior['role'],bowlingType=prior['bowlingType'])
pool=json.loads((data/'players.json').read_text())
print('Overlap', sorted({key(p['name']) for p in rows}&{key(p['firstName']+p['surname']) for p in pool}))
file.write_text(json.dumps(rows,indent=2)+'\n')

