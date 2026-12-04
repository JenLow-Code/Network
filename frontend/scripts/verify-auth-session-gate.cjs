/** UI authentication guard invariants. Backend privacy is tested separately. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const layout=read('app/_layout.tsx');
const provider=read('src/context/AuthProvider.tsx');
const supabase=read('src/lib/supabaseClient.ts');
const api=read('src/lib/api/client.ts');
const login=read('app/login.tsx');
const oauth=read('app/auth/callback.tsx');
// Fail closed when a developer adds a new screen and forgets to protect it.
const appDir=path.join(__dirname,'..','app');
function allScreens(dir,prefix=''){
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const relative=prefix?prefix+'/'+entry.name:entry.name;
    if(entry.isDirectory())return allScreens(path.join(dir,entry.name),relative);
    return entry.isFile()&&entry.name.endsWith('.tsx')&&
      !entry.name.startsWith('_')&&!entry.name.startsWith('+')
      ?[relative.replace(/\.tsx$/,'')]:[];
  });
}
const list=layout.match(/const PRIVATE_SCREENS=\[([\s\S]*?)\] as const;/);
assert.ok(list,'Expo private screen registry is missing');
const protectedScreens=new Set([...list[1].matchAll(/'([^']+)'/g)].map(m=>m[1]));
const allowedPublic=new Set(['index','login','auth/callback']);
const uncovered=allScreens(appDir).filter(route=>
  !allowedPublic.has(route)&&!protectedScreens.has(route));
assert.deepEqual(uncovered,[],'Every file-based private route must be protected');

const profile=read('app/profile.tsx');
const root=read('app/index.tsx');
const checks=[
  ['OAuth failures return to ordinary login with a fixed notice; root no longer exchanges independently',oauth.includes("router.replace({pathname:'/login',params:{oauthNotice:notice}})")&&root.includes("pathname:'/auth/callback',params:{code}")&&root.includes("pathname:'/login',params:{oauthNotice:classifyOAuthNotice(oauthError)}")&&!root.includes('exchangeCodeForSession')&&!root.includes('Google login:')&&!oauth.includes('setError(')&&login.includes('{googleNotice?<Text')&&login.includes('oauthNoticeMessage(classifyOAuthNotice(')],
  ['Local inactivity never rejects a new session before provider and Worker verification',provider.indexOf('const raw=activityKey?await AsyncStorage.getItem(activityKey)')>provider.indexOf('if(!workerAccepted)')&&provider.includes('verifiedActivityKey.current===sessionActivityKey(next.access_token,next.user.id)')],
  ['Concurrent callback and auth-state events share one verification per bearer',provider.includes('verification.current.run(candidate.access_token,async isCurrent=>')&&provider.includes('verification.current.invalidate()')&&provider.includes('revision!==verification.current.revision()')&&api.includes('if(!isCurrent())return null;')],
  ['Callback URL cleanup cannot cancel in-flight OAuth verification',oauth.indexOf('if (attempted.current) return;')<oauth.indexOf('const code = params.code;')&&oauth.includes('if (!accepted && mounted.current)')&&!oauth.includes('let alive = true;')],
  ['Visible personal profile logout calls the real auth provider and prevents duplicate submission',
    profile.includes("accessibilityLabel={t('logout')}")&&profile.includes('await auth.signOut()')&&profile.includes('disabled={signingOut}')&&profile.includes('name="log-out-outline"')],
  ['Every private screen requires the unified API-verified identity',
    layout.includes('<Stack.Protected guard={!!user&&!validationError} redirectTo="/login">')&&
    protectedScreens.has('discover')&&protectedScreens.has('music-hub')],
  ['Supabase login alone can never authorize the UI',
    provider.includes('const token=await exchangeSupabaseBearer(candidate.access_token,isCurrent)')&&
    provider.includes("API_BASE+'/v1/auth/me'")&&
    provider.includes('if(!workerAccepted)')&&
    provider.includes('setSession(null)')],
  ['Server mapping must match the Supabase-verified account',
    provider.includes("result.user?.email?.toLowerCase()===data.user.email.toLowerCase()")&&
    provider.includes("result.user?.account_status==='active'")],
  ['Missing or rejected API identity redirects to Login rather than Discovery',
    layout.includes("if((!user||validationError)&&!isAuthRoute)")&&
    layout.includes("router.replace('/login')")&&
    login.includes('Réessayer la vérification')],
  ['Signed-in users cannot access posts anonymously through API fallback',
    api.includes("path.startsWith('/api/')?'required'")&&
    api.includes("'/v1/auth/supabase/exchange'")&&
    !api.includes('currentAccessToken() ?? (auth ===')],
  ['OAuth does not bypass the Worker verification',
    oauth.includes('await completeOAuthSession(data.session)')&&
    oauth.includes('if (attempted.current) return;')&&
    !oauth.includes('await revalidate()')&&
    !oauth.includes("else router.replace('/discover')")],
  ['Google PKCE authorization code is exchanged exactly once (never on re-render)',
    oauth.includes("const attempted = useRef(false)")&&
    oauth.includes("if (attempted.current) return;")&&
    oauth.includes("attempted.current = true;")&&
    oauth.includes("if (!initialized) return;")&&
    !oauth.includes("if(initialized&&validationError)")],
  ['OAuth validation passes explicit server-verified session rather than stale initial session',
    provider.includes('completeOAuthSession:verify')&&
    api.includes('export async function exchangeSupabaseBearer(supabaseBearer:string,isCurrent:()=>boolean=()=>true)')&&
    api.includes('lastBridgeFailure={code,status:response.status}')&&
    login.includes('Diagnostic serveur : {authFailure}')],
  ['Auth callback and login remain accessible',
    layout.includes("path==='/auth/callback'")&&layout.includes("path==='/login'")],
  ['Private screen hidden until validated',
    layout.includes('if(!initialized)return')&&layout.includes('opacity:locked?0:1')],
  ['Logged-out or worker-unverified visitors see no navigation menu',
    layout.includes('!desktop&&!!user&&!validationError?')&&
    layout.includes('desktop&&!!user&&!validationError?')],
  ['Stored Supabase session validated by its authentication server',
    provider.includes('client().auth.getUser(candidate.access_token)')&&provider.includes('setSession(candidate)')],
  ['Two-hour revalidation with silent short-lived token refresh',
    provider.includes('SESSION_VALIDATION_MS=2*60*60*1000')&&
    supabase.includes('autoRefreshToken: true')],
  ['One week without activity requires new sign-in',
    provider.includes('INACTIVITY_TIMEOUT_MS=7*24*60*60*1000')&&
    provider.includes('sessionActivityKey(candidate.access_token,uid)')&&
    provider.includes('localActivityBaseline(raw,now,INACTIVITY_TIMEOUT_MS)')&&
    !provider.includes('ACTIVITY_KEY+uid')],
  ['Auth event does not directly invoke Supabase verification and foreground resumes use the same check',
    provider.includes('const handoff=createAuthEventHandoff()')&&provider.includes('handoff.schedule(()=>{')&&
    provider.includes('revision===verification.current.revision())void verify(next)')&&
    provider.includes("window.addEventListener('focus',visible)")&&provider.includes("window.addEventListener('pageshow',visible)")&&
    provider.includes("window.removeEventListener('focus',visible)")&&provider.includes("window.removeEventListener('pageshow',visible)")],
  ['Background refresh never extends inactivity window',
    provider.includes("event==='TOKEN_REFRESHED'")&&
    provider.includes('Token rotation is not user activity')],
  ['Explicit user activity and logout call the server session endpoints',
    provider.includes("api('/core/session/activity',{method:'POST',auth:'required'}")&&
    provider.includes("('/core/session/revoke',{method:'POST',auth:'required'")&&provider.includes('revocationConfirmed=result.ok===true')&&provider.includes("failure==='session_revoked_or_inactive'")],
  ['Browser and native session survives ordinary restarts',
    supabase.includes('persistSession: true')],
];
for(const [name,passes] of checks){
  if(passes)console.log('PASS',name);
  else console.error('FAIL',name);
}
assert.ok(checks.every(([,passes])=>passes),'Authentication guard regression');


// Execute the actual coordinator source, not a second model of its behavior.
const ts=require('typescript');
const js=ts.transpileModule(read('src/lib/api/sessionVerification.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};
new Function('module','exports',js)(mod,mod.exports);
const {createAuthEventHandoff,createSessionVerification}=mod.exports;
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
(async()=>{
  const coordinator=createSessionVerification();
  const work=deferred();let calls=0;
  const first=coordinator.run('candidate-a',async current=>{calls++;assert.ok(current());return work.promise;});
  const duplicate=coordinator.run('candidate-a',async()=>{throw Error('duplicate verification');});
  assert.equal(first,duplicate);
  await Promise.resolve();assert.equal(calls,1);
  work.resolve(true);assert.deepEqual(await Promise.all([first,duplicate]),[true,true]);
  const pending=deferred();let obsolete;
  const older=coordinator.run('old',async current=>{obsolete=current;return pending.promise;});
  await Promise.resolve();
  const newer=coordinator.run('fresh',async current=>{assert.ok(current());return true;});
  assert.equal(obsolete(),false);
  pending.resolve(true);
  assert.equal(await older,false);assert.equal(await newer,true);
  const revoked=deferred();
  const logout=coordinator.run('fresh',async()=>revoked.promise);
  await Promise.resolve();coordinator.invalidate();revoked.resolve(true);
  assert.equal(await logout,false);
  assert.equal(await coordinator.run('rejected',async()=>false),false);
  assert.equal(await coordinator.run('rejected',async()=>true),true);
  console.log('PASS executable session verification: duplicate callback, superseded candidate, logout and failed verification retry');
  const handoff=createAuthEventHandoff();
  const events=[];
  let inAuthCallback=true;
  handoff.schedule(()=>{assert.equal(inAuthCallback,false);events.push('obsolete');});
  handoff.schedule(()=>{assert.equal(inAuthCallback,false);events.push('latest');});
  assert.deepEqual(events,[]);
  inAuthCallback=false;
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.deepEqual(events,['latest']);
  handoff.schedule(()=>events.push('after-signout'));
  handoff.cancel();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.deepEqual(events,['latest']);
  console.log('PASS auth-event handoff: outside callback, latest event wins, logout cancels pending verification');
})().catch(error=>{console.error(error);process.exitCode=1;});


// Exercise the real AuthProvider verification path with simulated provider/Worker
// responses and persistent storage from an expired earlier login. No real JWTs,
// private accounts or network requests are involved.
const compileModule=(file,requireModule=()=>{throw Error('unexpected dependency');},fetcher=()=>{throw Error('unexpected fetch');})=>{
  const compiled=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
  const module={exports:{}};
  new Function('require','module','exports','fetch',compiled)(requireModule,module,module.exports,fetcher);
  return module.exports;
};
const activity=compileModule('src/lib/api/sessionActivity.ts');
const uid='11111111-1111-4111-8111-111111111111';
const oldSid='22222222-2222-4222-8222-222222222222';
const newSid='33333333-3333-4333-8333-333333333333';
const token=(sid,rotation=1)=>'synthetic.'+Buffer.from(JSON.stringify({sub:uid,session_id:sid,rotation})).toString('base64url')+'.test';
const oldKey=activity.sessionActivityKey(token(oldSid),uid);
const freshKey=activity.sessionActivityKey(token(newSid),uid);
assert.notEqual(oldKey,freshKey);
assert.equal(activity.sessionActivityKey(token(newSid,2),uid),freshKey);
assert.equal(activity.sessionActivityKey('invalid',uid),null);
assert.equal(activity.sessionActivityKey(token(newSid),'44444444-4444-4444-8444-444444444444'),null);
const week=7*24*60*60*1000;
const now=Date.now();
assert.equal(activity.localActivityBaseline(String(now-week-100),now,week),now);
assert.equal(activity.localActivityBaseline(String(now-1000),now,week),now-1000);
assert.equal(activity.localActivityBaseline(String(now+1000),now,week),now);
function providerHarness({workerReject=false,identityMismatch=false,storageUnavailable=false}={}){
  const events=[];
  const storage=new Map([['jenlow.network.activity.v1.'+uid,String(now-week-1000)],[oldKey,String(now-week-1000)]]);
  const user={id:uid,email:'synthetic@example.test',is_anonymous:false};
  const candidate={user,access_token:token(newSid)};
  const sb={auth:{
    getUser:async bearer=>{events.push('provider');assert.equal(bearer,candidate.access_token);return {data:{user},error:null};},
    signOut:async()=>{events.push('logout');return {error:null};},
  }};
  const React={
    createContext:()=>({Provider:'ContextProvider'}),
    createElement:(_type,props)=>props,
    useCallback:fn=>fn,
    useContext:()=>null,
    useEffect:()=>{},
    useMemo:fn=>fn(),
    useRef:current=>({current}),
    useState:value=>[value,()=>{}],
  };
  const storageApi={
    getItem:async key=>{events.push('read:'+key);if(storageUnavailable)throw Error('unavailable');return storage.get(key)??null;},
    setItem:async(key,value)=>{events.push('write:'+key);storage.set(key,value);},
    removeItem:async key=>{storage.delete(key);},
  };
  const dependencies={
    react:React,'react-native':{Alert:{alert(){}},AppState:{},Platform:{OS:'web'}},
    '@react-native-async-storage/async-storage':storageApi,'expo-linking':{},'expo-web-browser':{maybeCompleteAuthSession(){}},
    '@/lib/supabaseClient':{authConfigured:true,supabase:sb},
    '@/lib/api/session':{setAccessToken(){}},'@/lib/authApi':{API_BASE:'https://synthetic.example.test'},
    '@/lib/api/sessionVerification':{createAuthEventHandoff,createSessionVerification},'@/lib/api/sessionActivity':activity,
    '@/lib/api/client':{
      api:async()=>{events.push('server-activity');return {ok:true};},
      exchangeSupabaseBearer:async(bearer,current)=>{events.push('worker-exchange');assert.equal(bearer,candidate.access_token);assert.ok(current());return workerReject?null:'synthetic-worker-bearer';},
      latestAuthBridgeFailure:()=>workerReject?{code:'session_revoked_or_inactive',status:401}:null,
      onSessionChange:()=>()=>{},
    },
  };
  const {AuthProvider}=compileModule('src/context/AuthProvider.tsx',name=>{
    if(!(name in dependencies))throw Error('Unexpected dependency '+name);
    return dependencies[name];
  },async url=>{
    events.push('worker-me');assert.ok(url.endsWith('/v1/auth/me'));
    return {ok:true,json:async()=>({user:{email:identityMismatch?'different@example.test':user.email,account_status:'active'}})};
  });
  const auth=AuthProvider({children:null}).value;
  return {auth,candidate,events,storage};
}
(async()=>{
  const fresh=providerHarness();
  assert.equal(await fresh.auth.completeOAuthSession(fresh.candidate),true);
  assert.deepEqual(fresh.events.slice(0,4),['provider','worker-exchange','worker-me','read:'+freshKey]);
  assert.ok(!fresh.events.includes('logout'));
  assert.ok(!fresh.events.includes('server-activity'));
  assert.ok(!fresh.events.some(event=>event==='read:'+oldKey||event==='read:jenlow.network.activity.v1.'+uid));
  assert.ok(Number(fresh.storage.get(freshKey))>now-week);
  const revoked=providerHarness({workerReject:true});
  assert.equal(await revoked.auth.completeOAuthSession(revoked.candidate),false);
  assert.deepEqual(revoked.events,['provider','worker-exchange','logout']);
  const mismatch=providerHarness({identityMismatch:true});
  assert.equal(await mismatch.auth.completeOAuthSession(mismatch.candidate),false);
  assert.deepEqual(mismatch.events,['provider','worker-exchange','worker-me']);
  const unavailable=providerHarness({storageUnavailable:true});
  assert.equal(await unavailable.auth.completeOAuthSession(unavailable.candidate),true);
  assert.ok(!unavailable.events.includes('logout'));
  console.log('PASS actual AuthProvider: fresh login ignores expired account/old-session timestamp; revoked server session and identity mismatch remain rejected; storage failure cannot revoke new login');
})().catch(error=>{console.error(error);process.exitCode=1;});

const notices=compileModule('src/lib/api/oauthNotice.ts');
assert.equal(notices.classifyOAuthNotice('OAuth state not found or expired'),'expired');
assert.equal(notices.classifyOAuthNotice('access_denied'),'cancelled');
assert.equal(notices.oauthNoticeMessage('expired'),'La connexion a expiré. Réessaie avec Google.');
assert.equal(notices.oauthNoticeMessage('toString'),'');
assert.equal(notices.oauthNoticeMessage('arbitrary provider error'),'');
console.log('PASS safe OAuth notices and routing invariants');
