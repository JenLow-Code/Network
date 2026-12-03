const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
function load(name){
 const source=fs.readFileSync(path.join(__dirname,'../src/domain',name+'.ts'),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m={exports:{}};new Function('module','exports','require',js)(m,m.exports,require);return m.exports;
}
const {musicLanguageOptions,searchMusicLanguages}=load('musicLanguages');
const languages=musicLanguageOptions();
assert.ok(languages.length>180);
assert.ok(searchMusicLanguages(languages,'jap').some(v=>v==='japonais'));
assert.ok(searchMusicLanguages(languages,'esp').includes('Español'));
assert.deepEqual(searchMusicLanguages(['Français','Anglais','Éwé','Japonais'],'e'),['Éwé','Français'].filter(v=>v==='Éwé'));
assert.deepEqual(searchMusicLanguages(['Kikongo','Kongo','Akan'],'ko'),['Kongo','Kikongo']);
const {mergeMusicRevision}=load('musicRevisionMerge');
const base={id:'a',title:'old',language:'French',files:[],updatedAt:'1'};
assert.deepEqual(mergeMusicRevision(base,{...base,title:'new'},{...base,language:'English',updatedAt:'2'}),{...base,title:'new',language:'English',updatedAt:'2'});
assert.equal(mergeMusicRevision(base,{...base,title:'local'},{...base,title:'remote'}),null);
assert.equal(mergeMusicRevision(base,{...base,files:[{id:'one'}]},{...base,files:[{id:'two'}]}),null);
assert.deepEqual(mergeMusicRevision({...base,verse:'a'},{...base},{...base,language:'English'}),{...base,language:'English'});
const {hasArrangedRecording}=load('musicPublishing');
const files=[{id:'recording',kind:'audio',localFileId:'r2:music-abc:12345678-1234-1234-1234-123456789abc',mimeType:'audio/wav'},{id:'score',kind:'score'}];
assert.equal(hasArrangedRecording([],files),false);
assert.equal(hasArrangedRecording([{tracks:[]}],files),false);
assert.equal(hasArrangedRecording([{tracks:[{sourceFileId:'score'}]}],files),false);
assert.equal(hasArrangedRecording([{tracks:[{sourceFileId:'recording'}]}],files),true);
assert.equal(hasArrangedRecording([{tracks:[{sourceFileId:'deleted'}]}],files),false);
console.log('PASS music language typeahead, safe revision merge, and publication gate');
