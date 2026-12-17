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
