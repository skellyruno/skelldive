import sys
if len(sys.argv) not in (2, 3) or (len(sys.argv) == 3 and sys.argv[2] != "--build"): raise SystemExit("Usage: python benchmark_index.py /path/to/baseline/core.py [--build]")
import gc, importlib.util, random, statistics, time, timeit
from pathlib import Path
from core import Index
spec=importlib.util.spec_from_file_location("old", sys.argv[1])
old=importlib.util.module_from_spec(spec);spec.loader.exec_module(old)
base=Path('knowledge.md').read_text('utf-8')
if len(sys.argv) == 3:
 fixture = ''.join(f'\n# skbenchmarkproject{i}\nSynthetic project guide {i} has step skbenchmarkoption{i} and identifier skbenchmarkartifact{i}.\n' for i in range(9000))
 for label, text in [('bundled',base),('9000 synthetic sections',base+fixture)]:
  times = [[],[]]
  for trial in range(32):
   built = [None,None]
   order = (0,1) if trial % 2 == 0 else (1,0)
   for i in order:
    cls = (old.Index,Index)[i]
    gc.collect()
    start = time.perf_counter_ns()
    built[i] = cls(text)
    times[i].append((time.perf_counter_ns()-start)/1e6)
   assert built[0].docs == built[1].docs and built[0].post == built[1].post
   assert list(built[0].post) == list(built[1].post)
  median = ' -> '.join(f'{statistics.median(t):.3f}' for t in times)
  p95 = ' -> '.join(f'{sorted(t)[30]:.3f}' for t in times)
  print(f'{label}: index build median {median} ms, p95 {p95} ms')
 raise SystemExit(0)
rnd=random.Random(9)
synthetic=base+"\n"+"\n".join(f"# Skellbench{i}\n"+" ".join(rnd.choices(["chorus","release","stereo","vst3","window","latency","skellforge"],k=8)) for i in range(3000))
exact=["windows vst3","skellforge","stereo chorus","latency release"]
typos=["skellforg","skellforg windows","skellbenc0","skellbenc3"]
for n,label,text,queries in [(1800,'built-in exact',base,exact),(180,'large exact',synthetic,exact),(300,'large repeated single tag',synthetic,['chorus','release','latency','SkellForge']),(18,'large repeated typo',synthetic,typos)]:
 a,b=old.Index(text),Index(text)
 assert [a.search(q) for q in queries]==[b.search(q) for q in queries]
 for idx in (a,b):
  for q in queries: idx.search(q)
 def f(x):return statistics.median(timeit.repeat(lambda:[x.search(q) for q in queries],number=n,repeat=5))*1e6/n/len(queries)
 x,y=f(a),f(b)
 print(f"{label}: {x:.2f} -> {y:.2f} us/query ({x/y:.2f}x)")
