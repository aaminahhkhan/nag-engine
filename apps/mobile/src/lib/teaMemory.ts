import AsyncStorage from './accountStorage';

export type TeaMemory = Readonly<{sessions:number;lastServed:'tea'|'snack'|null}>;
const empty: TeaMemory={sessions:0,lastServed:null};
const writes=new Map<string,Promise<TeaMemory>>();
const keyFor=(ownerKey:string)=>'@lifequest/tea-with-x/v1/'+ownerKey;

function decode(raw:string|null):TeaMemory {
  if (raw===null) return empty;
  const memory=JSON.parse(raw);
  if (!memory || !Number.isSafeInteger(memory.sessions) || memory.sessions<0 ||
    (memory.lastServed!==null && memory.lastServed!=='tea' && memory.lastServed!=='snack')) {
    throw new Error('Invalid tea history');
  }
  return memory;
}

export async function loadTeaMemory(ownerKey:string) {
  const key=keyFor(ownerKey);
  await writes.get(key)?.catch(()=>{});
  return decode(await AsyncStorage.getItem(key));
}

export function saveTeaMoment(ownerKey:string,lastServed:'tea'|'snack') {
  const key=keyFor(ownerKey);
  const previous=writes.get(key);
  async function commit() {
    const raw=await AsyncStorage.getItem(key);
    const saved=decode(raw);
    const next={sessions:saved.sessions+1,lastServed};
    if (!Number.isSafeInteger(next.sessions)) throw new Error('Tea history is full');
    if (!await AsyncStorage.compareAndSetItem(key,raw,JSON.stringify(next))) {
      throw new Error('Tea history changed during the save');
    }
    return next;
  }
  const write=(async()=>{
    await previous?.catch(()=>{});
    const locks=typeof navigator==='undefined' ? undefined : navigator.locks;
    return locks ? locks.request('lifequest:'+key,commit) : commit();
  })();
  writes.set(key,write);
  const clear=()=>{if(writes.get(key)===write)writes.delete(key);};
  void write.then(clear,clear);
  return write;
}
