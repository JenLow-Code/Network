/** Conservative three-way merge: never overwrite competing changes to a field. */
export function mergeMusicRevision<T extends object>(base:T,local:T,remote:T):T|null{
 const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
 const b=base as Record<string,unknown>,l=local as Record<string,unknown>,r=remote as Record<string,unknown>;
 const merged={...r};
 for(const key of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(r)])){
  if(['updatedAt','ownerEmail','ownerName','createdAt','id'].includes(key))continue;
  if(same(b[key],l[key]))continue;
  if(!same(b[key],r[key])&&!same(l[key],r[key]))return null;
  if(l[key]===undefined)delete merged[key];else merged[key]=l[key];
 }
 return merged as T;
}
