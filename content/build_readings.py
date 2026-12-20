"""Builds public/data/readings/*.json from the plain-text sources in content/readings/.

Format of a source file:
  @@ <unit key or ISO2> | <title>
  paragraph text (**bold** = a fact that also has a card)

  ## a heading
  ![caption](image url "credit" link)
  another paragraph
Blank lines separate paragraphs. A bare ISO2 code means the country unit "countries/<ISO2>".
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'content', 'readings')
OUT = os.path.join(ROOT, 'public', 'data', 'readings')
ART = json.load(open(os.path.join(ROOT, 'content', 'art_images.json'), encoding='utf8'))
IMG = re.compile(r'^!\[(.*?)\]\((\S+)(?:\s+"(.*?)")?(?:\s+(\S+))?\)$')

def lesson_sources():
    out = {}
    d = os.path.join(ROOT, 'public', 'data', 'country_lessons')
    for f in os.listdir(d):
        for c in json.load(open(os.path.join(d, f)))['countries']:
            srcs = []
            for k in c['cards']:
                for s in (k.get('source') or '').split(' ; '):
                    s = s.strip()
                    if s.startswith('http') and s not in srcs:
                        srcs.append(s)
            out['countries/' + c['country']] = srcs[:3]
    return out

def parse(text):
    items = []
    cur = None
    para = []
    def flush():
        if para and cur is not None:
            cur['blocks'].append({'p': ' '.join(para).strip()})
        para.clear()
    for raw in text.splitlines():
        line = raw.strip()
        if line.startswith('@@'):
            flush()
            key, _, title = line[2:].partition('|')
            key = key.strip()
            if re.fullmatch(r'[A-Z]{2}', key):
                key = 'countries/' + key
            cur = {'unit': key, 'title': title.strip(), 'blocks': []}
            items.append(cur)
        elif not line:
            flush()
        elif line.startswith('## '):
            flush()
            cur['blocks'].append({'h': line[3:].strip()})
        elif line.startswith('!['):
            flush()
            m = IMG.match(line)
            if not m:
                sys.exit('bad image line: ' + line)
            b = {'img': m.group(2), 'caption': m.group(1)}
            if m.group(3): b['credit'] = m.group(3)
            if m.group(4): b['link'] = m.group(4)
            if b['img'].startswith('@'):  # named picture from content/art_images.json
                a = ART[b['img'][1:]]
                b.update({'img': a['src'], 'credit': a['credit'], 'link': a['link']})
            cur['blocks'].append(b)
        elif line.startswith('sources:'):
            flush()
            cur['sources'] = line[8:].split()
        else:
            para.append(line)
    flush()
    return items

def main():
    os.makedirs(OUT, exist_ok=True)
    ls = lesson_sources()
    total = 0
    for f in sorted(os.listdir(SRC)):
        if not f.endswith('.txt'):
            continue
        items = parse(open(os.path.join(SRC, f), encoding='utf8').read())
        for it in items:
            if 'sources' not in it and it['unit'] in ls:
                it['sources'] = ls[it['unit']]
        name = f[:-4] + '.json'
        json.dump({'schema': 'reading-v1', 'readings': items}, open(os.path.join(OUT, name), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        words = sum(len(b['p'].split()) for it in items for b in it['blocks'] if 'p' in b)
        print(f'{name}: {len(items)} readings, {words} words')
        total += len(items)
    print('total', total)

if __name__ == '__main__':
    main()
