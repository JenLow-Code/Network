const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {handle}=require(process.env.NETWORK_GATEWAY_JS);
const migration=readFileSync(process.env.NETWORK_TALENT_SQL,'utf8');
test('real SQLite: private adaptation, exact mix delivery, author approval and duplicate protection',async()=>{
 const raw=new DatabaseSync(':memory:');
 raw.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE users(id TEXT PRIMARY KEY,handle TEXT,display_name TEXT,account_status TEXT);
 CREATE TABLE product_profiles(id TEXT PRIMARY KEY,user_id TEXT,product TEXT,status TEXT);
 CREATE TABLE net_identity_profiles(id TEXT PRIMARY KEY,user_id TEXT,product TEXT DEFAULT 'network',handle TEXT,display_name TEXT,bio TEXT DEFAULT '',church_name TEXT,profile_visibility TEXT DEFAULT 'private',show_church INTEGER DEFAULT 0,discoverable INTEGER DEFAULT 0,updated_at TEXT);
 CREATE TABLE net_profile_avatars(profile_id TEXT PRIMARY KEY NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,image TEXT NOT NULL CHECK(substr(image,1,23)='data:image/jpeg;base64,' AND length(image)<=131095));
 INSERT INTO users VALUES('a','alice','Alice','active'),('b','bob','Bob','active'),('c','carol','Carol','active');
 INSERT INTO product_profiles VALUES('na','a','network','active'),('nb','b','network','active'),('nc','c','network','active');
 INSERT INTO net_identity_profiles(id,user_id,handle,display_name) VALUES('na','a','alice','Alice'),('nb','b','bob','Bob'),('nc','c','carol','Carol');
 `);raw.exec(migration);raw.exec(readFileSync(process.env.NETWORK_CONTACT_SQL,'utf8'));raw.exec(readFileSync(process.env.NETWORK_PUBLICATIONS_SQL,'utf8'));raw.exec(readFileSync(process.env.NETWORK_BIBLE_BOOKMARKS_SQL,'utf8'));raw.exec(readFileSync(process.env.NETWORK_BIBLE_PRAYERS_SQL,'utf8'));raw.exec(readFileSync(process.env.NETWORK_BIBLE_FIRE_SQL,'utf8'));
 let failAspirationWrite=false;
 const db={prepare(sql){const stmt=raw.prepare(sql);return {bind(...values){return {first:async()=>stmt.get(...values)||null,all:async()=>({results:stmt.all(...values)}),run:async()=>{
 const aspirationWrite=/^(INSERT INTO|UPDATE|DELETE FROM) net_aspiration_workspaces\b/.test(sql);
 if(aspirationWrite&&failAspirationWrite)return {success:false,meta:{changes:0}};
 const before=aspirationWrite?Number(raw.prepare('SELECT total_changes() AS n').get().n):0;
 const changes=Number(stmt.run(...values).changes);
 return {success:true,meta:{changes:aspirationWrite?Number(raw.prepare('SELECT total_changes() AS n').get().n)-before:changes}};
 }}}}}};
 const security={fetch:async r=>{
  const token=r.headers.get('authorization');
  if(token!=='Bearer a'&&token!=='Bearer b'&&token!=='Bearer c'&&token!=='Bearer tools')return new Response(null,{status:401});
  const u=token==='Bearer tools'?'a':token.slice(7);
  return Response.json({user:{id:u,profile_id:'n'+u,product:token==='Bearer tools'?'tools':'network',account_status:'active',email:u+'@example.test'}});
 }};
 const objects=new Map(),partsByUpload=new Map();
 const resume=(key,uploadId)=>{
  const session=partsByUpload.get(uploadId);
  return {uploadId,async uploadPart(number,bytes){
   if(!session||session.key!==key)throw Error('missing upload');
   const etag=crypto.randomUUID();session.parts.set(number,{bytes,etag});return {partNumber:number,etag};
  },async complete(parts){
   if(!session||session.key!==key)throw Error('missing upload');
   const chunks=parts.map(p=>{const part=session.parts.get(p.partNumber);assert.equal(part.etag,p.etag);return Buffer.from(part.bytes);});
   const bytes=Buffer.concat(chunks);objects.set(key,{bytes,httpMetadata:session.httpMetadata});partsByUpload.delete(uploadId);return {size:bytes.length};
  },async abort(){partsByUpload.delete(uploadId);}};
 };
 const bucket={
  async createMultipartUpload(key,options){const id=crypto.randomUUID();partsByUpload.set(id,{key,httpMetadata:options.httpMetadata,parts:new Map()});return resume(key,id);},
  resumeMultipartUpload:resume,
  async put(key,body,options){const bytes=await new Response(body).arrayBuffer();objects.set(key,{bytes,httpMetadata:options?.httpMetadata});},
  async get(key){const item=objects.get(key);return item?{body:new Blob([item.bytes]).stream(),size:item.bytes.byteLength,httpMetadata:item.httpMetadata}:null;},
  async delete(key){objects.delete(key);}
 };
 const env={PROFILE_DB:db,SECURITY:security,ALLOWED_ORIGIN:'https://network.jenlow.net',MUSIC_MEDIA:bucket};
 const call=(method,path,token='a',body)=>handle(new Request('https://api-network.jenlow.net'+path,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),origin:'https://network.jenlow.net','x-user-id':'b',...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
 raw.exec(readFileSync(process.env.NETWORK_PREFERENCES_SQL,'utf8'));
 for(const name of ['0005_music_workspaces.sql','0006_music_memberships.sql','0007_music_assets.sql','0008_music_asset_references.sql','0009_music_proposals.sql'])raw.exec(readFileSync(join(__dirname,'../migrations',name),'utf8'));
 try{
 raw.exec("UPDATE net_identity_profiles SET profile_visibility='public',discoverable=1");
 const ok=async(method,path,token,body,status=200)=>{const r=await call(method,path,token,body);assert.equal(r.status,status,await r.clone().text());return r.json();};
 const wav=Buffer.alloc(64);wav.write('RIFF',0);wav.write('WAVE',8);
 const form=new FormData();form.append('audio',new Blob([wav],{type:'audio/wav'}),'original.wav');form.append('uploadId','music-adaptation-original');form.append('title','Original');form.append('creator','Alice');form.append('rightsConfirmed','true');
 const publication=await handle(new Request('https://api-network.jenlow.net/api/music/posts',{method:'POST',headers:{authorization:'Bearer a'},body:form}),env);
 assert.equal(publication.status,201,await publication.clone().text());
 const original=(await publication.json()).item; const source=original.id;
 const base='/api/music-workspaces',id='music-adaptation-1',item=base+'/'+id;
 const project={id,ownerEmail:'b@example.test',ownerName:'Bob',title:'Original',description:'',originalLanguage:'English',createdAt:'2026-12-02T00:00:00Z',instruments:[],versions:[],files:[],sections:[],lyrics:[],layers:[],needs:[],suggestions:[],messages:[],collaborationSourceId:source};
 assert.equal((await call('POST',base,'a',{project:{...project,ownerEmail:'a@example.test'}})).status,403);
 const created=await ok('POST',base,'b',{project},201);
 assert.equal(created.project.collaborationSourceId,source);
 assert.deepEqual((await ok('GET',base,'a')).items,[]);
 assert.equal((await call('PATCH',item,'c',{revision:1,project})).status,404);
 assert.equal((await call('POST',item+'/members','b',{profileId:'na',role:'active'})).status,403);
 const submit=(revision,token='b',bytes=wav)=>handle(new Request('https://api-network.jenlow.net/api/music/'+source+'/proposals?workspaceId='+id+'&revision='+revision,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'audio/wav','content-length':String(bytes.length)},body:bytes}),env);
 assert.equal((await submit(1)).status,422);
 const upload=await handle(new Request('https://api-network.jenlow.net'+item+'/assets',{method:'POST',headers:{authorization:'Bearer b','content-type':'audio/wav'},body:wav}),env);
 assert.equal(upload.status,201,await upload.clone().text());const asset=(await upload.json()).id;
 const file={id:'take',title:'Take',kind:'audio',localFileId:asset,durationSeconds:1,sectionIds:[],createdAt:project.createdAt};
 const changed={...created.project,files:[file],musicNext:{activeVersionId:'v1',versions:[{id:'v1',tracks:[{id:'t1',sourceFileId:'take',offsetSeconds:0}]}]}};
 const saved=await ok('PATCH',item,'b',{revision:1,project:changed});assert.equal(saved.revision,2);
 assert.equal((await submit(1)).status,409);
 assert.equal((await submit(2,'c')).status,409);
 assert.equal((await submit(2,'b',Buffer.alloc(64))).status,400);
 assert.equal((await call('PATCH',item,'b',{revision:2,project:{...saved.project,collaborationSourceId:undefined}})).status,403);
 const mix=Buffer.from(wav);mix[63]=17;
 const sent=await submit(2,'b',mix);assert.equal(sent.status,201,await sent.clone().text());
 const proposal=(await sent.json()).proposal;assert.equal(proposal.status,'submitted');
 const repeated=await submit(2,'b',mix);assert.equal(repeated.status,200);assert.equal((await repeated.json()).proposal.id,proposal.id);
 assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM net_notifications WHERE event_type='music_proposal_submitted'").get().n,1);
 assert.equal((await ok('GET','/api/me/music-proposals?role=received','a')).items[0].id,proposal.id);
 assert.equal((await ok('GET','/api/me/music-proposals?role=sent','b')).items[0].id,proposal.id);
 assert.deepEqual((await ok('GET','/api/me/music-proposals','c')).items,[]);
 const path='/api/music-proposals/'+proposal.id;
 for(const role of ['a','b']){const audio=await call('GET',path+'/audio',role);assert.equal(audio.status,200);assert.deepEqual(Buffer.from(await audio.arrayBuffer()),mix);}
 assert.equal((await call('GET',path+'/audio','c')).status,404);
 assert.equal((await call('POST',path+'/accept','b',{})).status,403);
 assert.equal((await ok('POST',path+'/review','a',{action:'test'})).proposal.reviewState,'testing');
 assert.equal((await ok('POST',path+'/accept','a',{})).proposal.status,'accepted');
 assert.equal((await call('POST',path+'/reject','a',{})).status,409);
 assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM net_notifications WHERE event_type='music_proposal_accepted' AND recipient_id='nb'").get().n,1);
 const unchanged=await call('GET','/api/publications/'+source+'/audio','a');assert.equal(unchanged.status,200);assert.deepEqual(Buffer.from(await unchanged.arrayBuffer()),wav);
 // Apply the migration with live asset references and an accepted proposal.
 const beforeAssets=raw.prepare('SELECT * FROM net_music_assets ORDER BY id').all();
 const beforeProposals=raw.prepare('SELECT * FROM net_music_proposals ORDER BY id').all();
 const beforeNotices=raw.prepare('SELECT * FROM net_notifications ORDER BY id').all();
 raw.exec(readFileSync(join(__dirname,'../migrations/0011_music_multipart.sql'),'utf8'));
 assert.deepEqual(raw.prepare('SELECT * FROM net_music_assets ORDER BY id').all(),beforeAssets);
 assert.deepEqual(raw.prepare('SELECT * FROM net_music_proposals ORDER BY id').all(),beforeProposals);
 assert.deepEqual(raw.prepare('SELECT * FROM net_notifications ORDER BY id').all(),beforeNotices);
 assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM net_music_asset_cleanup').get().n,0);
 const start=(purpose,scopeId,byteSize,token='b')=>ok('POST','/api/music-transfers',token,{purpose,scopeId,byteSize,mimeType:'audio/wav'},201);
 const binary=(path,token,body)=>handle(new Request('https://api-network.jenlow.net'+path,{method:'PUT',headers:{authorization:'Bearer '+token,'content-type':'application/octet-stream'},body}),env);
 const large=Buffer.alloc(24*1024*1024+53,37);large.write('RIFF',0);large.write('WAVE',8);
 const transfer=async(purpose,scope,bytes,token)=>{
  const session=await start(purpose,scope,bytes.length,token);
  const url='/api/music-transfers/'+session.uploadId,parts=[];
  assert.equal((await binary(url+'/parts/1','c',bytes.subarray(0,session.partBytes))).status,404);
  assert.equal((await binary(url+'/parts/1',token,Buffer.alloc(12))).status,400);
  for(let offset=0;offset<bytes.length;offset+=session.partBytes){
   const part=await binary(url+'/parts/'+(parts.length+1),token,bytes.subarray(offset,offset+session.partBytes));
   assert.equal(part.status,200,await part.clone().text());parts.push(await part.json());
  }
  assert.equal((await call('POST',url+'/complete','c',{parts})).status,404);
  const done=await ok('POST',url+'/complete',token,{parts});
  assert.equal(done.uploadId,session.uploadId);
  assert.deepEqual(await ok('POST',url+'/complete',token,{parts}),done);
  return done;
 };
 assert.equal((await call('POST','/api/music-transfers','c',{purpose:'workspace',scopeId:id,byteSize:large.length,mimeType:'audio/wav'})).status,403);
 assert.equal((await call('POST','/api/music-transfers','b',{purpose:'workspace',scopeId:id,byteSize:2*1024**3+1,mimeType:'audio/wav'})).status,413);
 const canceled=await start('workspace',id,large.length);
 await ok('DELETE','/api/music-transfers/'+canceled.uploadId,'b');
 assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM net_music_assets WHERE id=?').get(canceled.uploadId).n,0);
 const uploadedLarge=await transfer('workspace',id,large,'b');
 assert.ok(uploadedLarge.id.startsWith('r2:'+id+':'));
 const largeAudio=await call('GET',item+'/assets/'+uploadedLarge.uploadId,'b');
 assert.equal(largeAudio.status,200);assert.deepEqual(Buffer.from(await largeAudio.arrayBuffer()),large);
 const newFile={...file,id:'take-large',localFileId:uploadedLarge.id,durationSeconds:143};
 const newDraft={...saved.project,files:[file,newFile],musicNext:{activeVersionId:'v1',versions:[{id:'v1',tracks:[{id:'t1',sourceFileId:'take',offsetSeconds:0},{id:'t2',sourceFileId:'take-large',offsetSeconds:0}]}]}};
 await ok('PATCH',item,'b',{revision:2,project:newDraft});
 assert.equal(raw.prepare('SELECT attached FROM net_music_assets WHERE id=?').get(uploadedLarge.uploadId).attached,1);
 const published=await transfer('publication','',large,'b');
 const metadata={title:'Large original',creator:'Bob',rightsConfirmed:true,transferId:published.uploadId};
 assert.equal((await call('POST','/api/music/posts','c',metadata)).status,404);
 const p=await ok('POST','/api/music/posts','b',metadata,201);
 const duplicate=await ok('POST','/api/music/posts','b',metadata);assert.equal(duplicate.item.id,p.item.id);
 const audio=await call('GET','/api/publications/'+p.item.id+'/audio','a');assert.equal(audio.status,200);assert.deepEqual(Buffer.from(await audio.arrayBuffer()),large);
 assert.equal((await call('DELETE','/api/music-transfers/'+published.uploadId,'b')).status,409);
 // A second adaptation uses multipart for a mix exceeding the former 100 MB ceiling.
 const second='music-adaptation-large';
 const d=await ok('POST',base,'b',{project:{...project,id:second}},201);
 const take=await transfer('workspace',second,large,'b');
 const takeFile={...file,localFileId:take.id,durationSeconds:143};
 const draft=await ok('PATCH',base+'/'+second,'b',{revision:1,project:{...d.project,files:[takeFile],musicNext:{activeVersionId:'v1',versions:[{id:'v1',tracks:[{id:'t1',sourceFileId:'take',offsetSeconds:0}]}]}}});
 const bigMix=Buffer.alloc(100000001,41);bigMix.write('RIFF',0);bigMix.write('WAVE',8);
 const mixUpload=await transfer('proposal',source,bigMix,'b');
 const submitPath='/api/music/'+source+'/proposals?workspaceId='+second+'&revision='+draft.revision+'&transferId='+mixUpload.uploadId;
 const bigProposal=await ok('POST',submitPath,'b',{},201);
 const readMix=await call('GET','/api/music-proposals/'+bigProposal.proposal.id+'/audio','a');
 assert.equal(readMix.status,200);assert.deepEqual(Buffer.from(await readMix.arrayBuffer()),bigMix);
 assert.equal((await call('GET','/api/music-proposals/'+bigProposal.proposal.id+'/audio','c')).status,404);
 assert.equal((await call('DELETE','/api/music-transfers/'+mixUpload.uploadId,'b')).status,409);
 assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(),[]);

 }finally{raw.close();}
});
