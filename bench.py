"""Run with Python 3.11+ and Pillow. Query indexing cost is outside steady-state timings."""
from core import Index, tokens,ROOT
from time import perf_counter as clock
import platform,statistics,random,collections,math
from PIL import Image,ImageChops,ImageStat
from freefall.capture.gate import diff_score

def median_us(call,n):
    runs=[]
    for i in range(7):
        start=clock()
        for _ in range(n):
            call()
        runs.append((clock()-start)*1e6/n)
    return statistics.median(runs)

def compare(name,base,new,n):
    assert base()==new()
    a,b=median_us(base,n),median_us(new,n)
    print(f'{name}: {a:.3f} → {b:.3f} us, {a/b:.2f}x')

print(platform.system(),platform.machine(),platform.python_version())
rng=random.Random(302)
a=Image.frombytes('L',(96,60),rng.randbytes(5760))
for image,label in [(a.copy(),'equal thumbnails'),(Image.frombytes('L',(96,60),rng.randbytes(5760)),'different thumbnails')]:
    compare(label,lambda:ImageStat.Stat(ImageChops.difference(a,image)).mean[0],lambda:diff_score(a,image),2500)
text=(ROOT/'knowledge.md').read_text('utf8')
for size in (0,3000):
    start=clock()
    idx=Index(text+''.join(f'\n# Item {i}\nSession {i} code{i} observation' for i in range(size)))
    rows=[{} for _ in idx.docs]
    for key,post in idx.post.items():
        for i,n in post:
            rows[i][key]=n
    print(len(rows),'rows, both representations prepared in',round(1000*(clock()-start),2),'ms')
    def scan():
        scores=collections.Counter()
        for term in dict.fromkeys(tokens(query)):
            weight=math.log1p(len(rows)/(1+len(idx.post.get(term,()))))
            for i,row in enumerate(rows):
                if term in row:
                    scores[i]+=row[term]*weight
        return [idx.docs[i] for i,_ in scores.most_common(3)]
    for query in ['Skell Master crackling','Skellay','Windows VST3']:
        compare(query,scan,lambda:idx.search(query),100)
