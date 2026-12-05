/* No caches and no credential storage. Only the ephemeral media route is handled. */
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 const match=/^\/_jenlow\/semence-media\/([0-9a-f-]{36})$/.exec(url.pathname);
 if(url.origin!==self.location.origin||!match)return;
 event.respondWith((async()=>{
  if(event.request.method!=='GET'||!event.clientId)return new Response(null,{status:404});
  const client=await self.clients.get(event.clientId);
  if(!client)return new Response(null,{status:404});
  return new Promise(resolve=>{
   const channel=new MessageChannel();
   const finish=response=>{clearTimeout(timer);channel.port1.close();resolve(response);};
   const timer=setTimeout(()=>finish(new Response(null,{status:504})),20000);
   channel.port1.onmessage=({data})=>{
    if(!data||![200,206,401,403,404,416,503].includes(data.status)){finish(new Response(null,{status:503}));return;}
    const headers=new Headers(data.headers);
    headers.set('Cache-Control','no-store');headers.set('X-Content-Type-Options','nosniff');
    try{finish(new Response(data.body||null,{status:data.status,headers}));}
    catch{finish(new Response(null,{status:503}));}
   };
   try{client.postMessage({type:'jenlow-semence-media',id:match[1],range:event.request.headers.get('range')},[channel.port2]);}
   catch{finish(new Response(null,{status:503}));}
  });
 })());
});
