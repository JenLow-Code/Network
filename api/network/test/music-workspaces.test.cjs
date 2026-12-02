const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {handle}=require(process.env.NETWORK_GATEWAY_JS);
test('private scores: authenticated creation, real persistence, ownership, revision and deletion',async()=>{
 const raw=new DatabaseSync(':memory:');
 try{
 raw.exec("PRAGMA foreign_keys=ON; CREATE TABLE users(id TEXT PRIMARY KEY,account_status TEXT); CREATE TABLE product_profiles(id TEXT PRIMARY KEY,user_id TEXT,product TEXT,status TEXT); CREATE TABLE net_identity_profiles(id TEXT PRIMARY KEY,user_id TEXT,display_name TEXT); INSERT INTO users VALUES('a','active'),('b','active'); INSERT INTO product_profiles VALUES('na','a','network','active'),('nb','b','network','active'); INSERT INTO net_identity_profiles VALUES('na','a','Alice'),('nb','b','Bob');");
 raw.exec(readFileSync(join(__dirname,'../migrations/0005_music_workspaces.sql'),'utf8'));
 const db={prepare(sql){const stmt=raw.prepare(sql);return {bind(...values){return {first:async()=>stmt.get(...values)||null,all:async()=>({results:stmt.all(...values)}),run:async()=>({success:true,meta:{changes:Number(stmt.run(...values).changes)}})}}}}};
 const security={fetch:async r=>{
  const token=r.headers.get('authorization');
  if(!['Bearer a','Bearer b','Bearer tools'].includes(token))return new Response(null,{status:401});
  const u=token==='Bearer tools'?'a':token.slice(7);
  return Response.json({user:{id:u,profile_id:'n'+u,product:token==='Bearer tools'?'tools':'network',account_status:'active',email:u+'@example.test'}});
 }};
 const env={PROFILE_DB:db,SECURITY:security,ALLOWED_ORIGIN:'https://network.jenlow.net'};
 const base='/api/music-workspaces',id='music-test-1',item=base+'/'+id;
 const call=(method,path,token,body)=>handle(new Request('https://api-network.jenlow.net'+path,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),origin:'https://network.jenlow.net',...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
 const ok=async(method,path,token,body,status=200)=>{const r=await call(method,path,token,body);assert.equal(r.status,status,await r.clone().text());return r.json();};
 const project={id,ownerEmail:'a@example.test',ownerName:'untrusted',title:'Christmas',description:'',originalLanguage:'English',createdAt:'2026-12-02T00:00:00Z',instruments:[],versions:[],files:[],sections:[],lyrics:[],layers:[],needs:[],suggestions:[],messages:[]};
 assert.equal((await call('GET',base,null)).status,401);
 assert.equal((await call('GET',base,'tools')).status,403);
 assert.equal((await call('POST',base,'b',{project})).status,403);
 const created=await ok('POST',base,'a',{project},201);
 assert.equal(created.revision,1);assert.equal(created.project.ownerName,'Alice');
 assert.deepEqual((await ok('GET',base,'b')).items,[]);
 const files=['Piano','Keyboard'].map((title,i)=>({id:'s'+i,title,kind:'score',sectionIds:[],instrumentTone:i?'Orgue':'Piano doux',tempoBpm:90,musicEvents:[{id:'n'+i,instrument:'piano',midi:60+i*7,startBeats:0,lengthBeats:1,velocity:90}]}));
 const changed={...created.project,files,musicNext:{versions:[{id:'v1',tracks:files.map(f=>({sourceFileId:f.id,offsetSeconds:0}))}]}};
 assert.equal((await call('PATCH',item,'b',{revision:1,project:changed})).status,404);
 assert.equal((await call('PATCH',item,'a',{revision:1,project:{...changed,files:[{...files[0],localFileId:'fake'}]}})).status,422);
 const saved=await ok('PATCH',item,'a',{revision:1,project:changed});
 assert.equal(saved.revision,2);
 assert.equal((await call('PATCH',item,'a',{revision:1,project:changed})).status,409);
 assert.deepEqual((await ok('GET',base,'a')).items[0].project.files,files);
 assert.equal((await call('DELETE',item,'b',{revision:2})).status,404);
 await ok('DELETE',item,'a',{revision:2});
 assert.deepEqual((await ok('GET',base,'a')).items,[]);
 assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{raw.close();}
});
