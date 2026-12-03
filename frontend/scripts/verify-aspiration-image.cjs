const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const filename=path.join(__dirname,'..','src','lib','prepareDreamImage.ts');
const compiled=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},fileName:filename,reportDiagnostics:true});
assert.equal((compiled.diagnostics||[]).length,0);
const mod={exports:{}};
new Function('module','exports',compiled.outputText)(mod,mod.exports);
const {prepareDreamImage,ASPIRATION_IMAGE_MAX_BYTES}=mod.exports;
const prefix='data:image/jpeg;base64,';
async function run(){
 let released=0,broken=false,oversize=false,drawn=[];
 const canvas={width:0,height:0,getContext(){return {fillStyle:'',fillRect(){},drawImage(...args){drawn.push(args.slice(1));}};},toDataURL(type){assert.equal(type,'image/jpeg');return prefix+Buffer.alloc(oversize||this.width>960?ASPIRATION_IMAGE_MAX_BYTES+1:60000).toString('base64');}};
 global.URL={createObjectURL(){return 'blob:test';},revokeObjectURL(){released++;}};
 global.document={createElement(type){
  if(type==='canvas')return canvas;
  assert.equal(type,'img');
  return {naturalWidth:4800,naturalHeight:3600,onload:null,onerror:null,set src(value){queueMicrotask(()=>broken?this.onerror?.():this.onload?.());}};
 }};
 const file={type:'image/jpeg',size:12*1024*1024};
 const result=await prepareDreamImage(file);
 assert.ok(result.length<140000);assert.equal(canvas.width,960);assert.equal(canvas.height,720);assert.equal(released,1);
 assert.deepEqual(drawn[0],[0,0,1280,960]);
 broken=true;await assert.rejects(prepareDreamImage(file),/invalid_image/);assert.equal(released,2);
 broken=false;oversize=true;await assert.rejects(prepareDreamImage(file),/image_too_large/);assert.equal(released,3);
 console.log('Aspiration image: large source, aspect ratio, encoded API limit, fallback and decode failure verified.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
