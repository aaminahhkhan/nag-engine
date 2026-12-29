/** Transactional, account-keyed browser-only object store. Allows structured
 * clone of non-portable directory/crypto handles without JSON or localStorage.
 * Callers own record validation and exact-revision/retirement policy. */
export const browserOwnerId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function open(database:string,store:string):Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(Error('Browser private storage is unavailable.'));return;}
  const request=indexedDB.open(database,1);let closed=false;
  request.onupgradeneeded=()=>request.result.createObjectStore(store,{keyPath:'owner'});
  request.onblocked=()=>{closed=true;reject(Error('Close other LifeQuest tabs and retry.'));};
  request.onerror=()=>reject(request.error??Error('Could not open private storage.'));
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();if(closed)db.close();else resolve(db);};
 });
}
export async function ownerBrowserTransaction<T>(database:string,store:string,owner:string,mode:IDBTransactionMode,fn:(raw:unknown,store:IDBObjectStore)=>T):Promise<T>{
 if(!browserOwnerId.test(owner))throw Error('Invalid account.');
 const db=await open(database,store);
 try{return await new Promise<T>((resolve,reject)=>{
  const tx=db.transaction(store,mode),os=tx.objectStore(store),req=os.get(owner);
  let result:T,problem:unknown;
  req.onsuccess=()=>{try{result=fn(req.result,os);}catch(e){problem=e;tx.abort();}};
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(problem??tx.error??Error('Private storage changed.'));
  tx.onerror=()=>reject(problem??tx.error??Error('Private storage failed.'));
 });}finally{db.close();}
}
