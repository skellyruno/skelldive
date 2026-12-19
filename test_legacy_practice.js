const a=require('node:assert/strict'),{test}=require('node:test')
const {compileBoard}=require('./practice')
const {reviewLegacyPractice}=require('./legacy_practice')
test('Opensky map migrates named steps but does not expose unsupported text',()=>{
 const r=reviewLegacyPractice({Vocal:['click Title','type {{project}}','expect Unstarred'],
  Private:['type passphrases do not belong here']},compileBoard)
 a.equal(r.format,'Opensky');a.equal(r.entries[0].source,'click Title; type {{project}}; expect Unstarred')
 a.equal(r.entries[1].source,null);a.doesNotMatch(JSON.stringify(r),/passphrases/)
})
test('Opendive version one preserves compatible lines and excludes raw OS actions',()=>{
 const r=reviewLegacyPractice({version:1,workflows:[
  {name:'Set color',lines:['click Color','expect Purple'],updatedAt:'timestamp'},
  {name:'Switch app',lines:['open something']},
  {name:'set COLOR',lines:['click Color']}
 ]},compileBoard)
 a.equal(r.format,'Opendive v1');a.ok(r.entries[0].source);a.equal(r.entries[1].source,null)
 a.equal(r.entries[2].issue,'Duplicate workflow name')
})
test('invalid version and inline new command separators rejected',()=>{
 a.throws(()=>reviewLegacyPractice({version:2,workflows:[]},compileBoard))
 const r=reviewLegacyPractice({Name:['click Title; click Star'],Bad:['click Title\nclick Star']},compileBoard)
 a.ok(r.entries.every(x=>x.source===null))
})

test('combine file formats, dedupe matching names, preserve different templates and re-import',()=>{
 const {combinePracticeReviews,practiceExport}=require('./legacy_practice')
 const first=reviewLegacyPractice({Mix:['click Title','type {{Project}}'],Invalid:['open calculator']},compileBoard)
 const second=reviewLegacyPractice({version:1,workflows:[
  {name:'mix',lines:['click title','type {{Project}}']},
  {name:'Mix',lines:['click Title','type {{project}}']},
  {name:'Color',lines:['click Color','expect Purple']}]},compileBoard)
 // Review rejects duplicate names within a single original file; use the
 // conflicting variant from a separate export instead.
 const third=reviewLegacyPractice({mix:['click Title','type {{project}}']},compileBoard)
 const combined=combinePracticeReviews([first,second,third])
 a.deepEqual(combined.entries.map(x=>x.name),['Mix','Color','mix (2)'])
 a.equal(combined.duplicates,1)
 a.equal(combined.renamed,1)
 a.equal(combined.unsupported,2)
 a.deepEqual(reviewLegacyPractice(practiceExport(combined.entries),compileBoard).entries.map(({name,source})=>({name,source})),combined.entries)
 a.equal(combinePracticeReviews([first,second],1).overflow,1)
})
test('renaming a 48-unit conflicting title keeps complete Unicode characters',()=>{
 const {combinePracticeReviews,practiceExport}=require('./legacy_practice')
 const name='a'.repeat(43)+'🩻abc'
 a.equal(name.length,48)
 const first=reviewLegacyPractice({[name]:['click Title']},compileBoard)
 const second=reviewLegacyPractice({[name]:['click Star']},compileBoard)
 const combined=combinePracticeReviews([first,second])
 a.equal(combined.entries[1].name,'a'.repeat(43)+' (2)')
 a.equal(reviewLegacyPractice(practiceExport(combined.entries),compileBoard).entries[1].issue,null)
 const bad=reviewLegacyPractice({'broken\ud83e':['click Star']},compileBoard)
 a.equal(bad.entries[0].issue,'Unsupported name')
})

test('Opensky template names can coincide with Opendive envelope keys',()=>{
 const {combinePracticeReviews,practiceExport}=require('./legacy_practice')
 const input={workflows:['click Star'],version:['click Title','type {{project}}'],Keep:['expect Green']}
 const reviewed=reviewLegacyPractice(input,compileBoard)
 a.equal(reviewed.format,'Opensky')
 a.deepEqual(reviewed.entries.map(x=>x.name),['workflows','version','Keep'])
 const {entries}=combinePracticeReviews([reviewed])
 a.equal(entries.length,3)
 a.deepEqual(reviewLegacyPractice(practiceExport(entries),compileBoard).entries.map(({name,source})=>({name,source})),entries)
 a.throws(()=>reviewLegacyPractice({workflows:[{name:'Unversioned',lines:['click Star']}]},compileBoard),/Opendive version 1/)
 a.throws(()=>reviewLegacyPractice({version:2,workflows:['click Star']},compileBoard),/Opendive version 1/)
})

test('file-scoped step cache preserves row validation and never bypasses full workflow compilation',()=>{
 const compileCalls=[]
 function fixtureCompile(source){
  compileCalls.push(source)
  if(source.includes('bad'))throw Error('unsupported')
  compileBoard(source)
 }
 const fixture={
   First:[' click Star ', 'expect Starred'],
   Second:['click Star','expect Starred'],
   Third:['click Star','bad'],
   Fourth:['bad','click Star']
 }
 const result=reviewLegacyPractice(fixture,fixtureCompile)
 a.deepEqual(result.entries.map(e=>e.issue),[null,null,'Step 2 is not supported in Practice','Step 1 is not supported in Practice'])
 a.deepEqual(compileCalls,['click Star','expect Starred','click Star; expect Starred','click Star; expect Starred','bad'])
 const fresh=reviewLegacyPractice({First:['click Star']},()=>{throw Error('changed compiler')})
 a.equal(fresh.entries[0].source,null)
})
