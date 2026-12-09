import AsyncStorage from '@react-native-async-storage/async-storage';

export type TeaMemory = Readonly<{sessions:number;lastServed:'tea'|'snack'|null}>;
const empty: TeaMemory={sessions:0,lastServed:null};
const writes=new Map<string,Promise<TeaMemory>>();
const keyFor=(ownerKey:string)=>'@lifequest/tea-with-x/v1/'+ownerKey;

function decode(raw:string|null):TeaMemory {
  try {
    const m=JSON.parse(raw??'null');
    return m && Number.isSafeInteger(m.sessions) && m.sessions>=0 &&
      (m.lastServed===null||m.lastServed==='tea'||m.lastServed==='snack')?m:empty;
  } catch{return empty;}
}

export async function loadTeaMemory(ownerKey:string) {
  const key=keyFor(ownerKey);
  await writes.get(key)?.catch(()=>{});
  return decode(await AsyncStorage.getItem(key));
}

export function saveTeaMoment(ownerKey:string,lastServed:'tea'|'snack') {
  const key=keyFor(ownerKey);
  const previous=writes.get(key);
  const write=(async()=>{
    await previous?.catch(()=>{});
    const saved=decode(await AsyncStorage.getItem(key));
    const next={sessions:saved.sessions+1,lastServed};
    await AsyncStorage.setItem(key,JSON.stringify(next));
    return next;
  })();
  writes.set(key,write);
  const clear=()=>{if(writes.get(key)===write)writes.delete(key);};
  void write.then(clear,clear);
  return write;
}
