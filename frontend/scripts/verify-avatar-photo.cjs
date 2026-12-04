const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const filename=path.join(__dirname,'..','src','lib','avatarPhoto.ts');
const compiled=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},fileName:filename,reportDiagnostics:true});
assert.equal((compiled.diagnostics||[]).length,0);
const mod={exports:{}};
new Function('module','exports',compiled.outputText)(mod,mod.exports);
const {openAvatarPicker,takeAvatarFile,prepareAvatarPhoto,prepareDreamCover,DREAM_COVER_MAX_LENGTH,AVATAR_MAX_BYTES}=mod.exports;
const prefix='data:image/jpeg;base64,';
async function run(){
 const first={type:'image/png',size:1000000},second={type:'image/jpeg',size:2000000};
 let selected=null,clicks=0;
 const input={value:'old',get files(){return selected?[selected]:[];},click(){assert.equal(this.value,'');clicks++;}};
 for(const file of [first,second,second]){
  input.value='old';openAvatarPicker(input);selected=file;input.value='file';
  assert.equal(takeAvatarFile(input),file);assert.equal(input.value,'');
 }
 selected=null;assert.equal(takeAvatarFile(input),null);assert.equal(clicks,3);
 let released=0,draws=[],failDecode=false,forceTooLarge=false;
 const canvas={width:0,height:0,getContext(){return {fillStyle:'',fillRect(){},drawImage(...args){draws.push(args.slice(1));}};},toDataURL(type,quality){assert.equal(type,'image/jpeg');const n=forceTooLarge||this.width===160?AVATAR_MAX_BYTES+3:12000;return prefix+Buffer.alloc(n).toString('base64');}};
 global.URL={createObjectURL(){return 'blob:test';},revokeObjectURL(url){assert.equal(url,'blob:test');released++;}};
 global.document={createElement(type){
  if(type==='canvas')return canvas;
  assert.equal(type,'img');
  return {naturalWidth:4000,naturalHeight:3000,onload:null,onerror:null,set src(value){queueMicrotask(()=>failDecode?this.onerror?.():this.onload?.());}};
 }};
 for(const file of [first,second,second]){
  const result=await prepareAvatarPhoto(file);
  assert.ok(result.startsWith(prefix));
  assert.ok(Buffer.from(result.slice(prefix.length),'base64').length<=AVATAR_MAX_BYTES);
  assert.equal(canvas.width,128);
 }
 assert.equal(released,3);assert.deepEqual(draws[0],[500,0,3000,3000,0,0,160,160]);
 failDecode=true;await assert.rejects(prepareAvatarPhoto(first),/invalid_image/);assert.equal(released,4);failDecode=false;
 forceTooLarge=true;await assert.rejects(prepareAvatarPhoto(first),/avatar_too_large/);assert.equal(released,5);assert.equal(canvas.width,96);
 await assert.rejects(prepareAvatarPhoto({type:'image/jpeg',size:26*1024*1024}),/source_too_large/);
 forceTooLarge=false;
 const cover=await prepareDreamCover(second);
 assert.ok(cover.startsWith(prefix));assert.ok(cover.length<=DREAM_COVER_MAX_LENGTH);
 assert.equal(canvas.width,1024);assert.equal(canvas.height,768);
 assert.deepEqual(draws.at(-1),[0,0,1024,768]);assert.equal(released,6);
 console.log('Avatar and cover regression: reusable picker, same-file selection, cancel, repeated preparation, crop, size cap, fallback, decode failure and URL cleanup passed.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
