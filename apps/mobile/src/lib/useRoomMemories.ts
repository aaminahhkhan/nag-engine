import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addRainStroke, clearRainDrawing, createFutureLetter, openFutureLetter, undoRainStroke,
  type FutureLetter, type RainDrawing, type RainPoint } from '@foundation/core';

type Journal = { letters: FutureLetter[]; drawing: RainDrawing };
const empty = ():Journal=>({letters:[],drawing:clearRainDrawing(0)});
const pending = new Map<string,Promise<void>>();
function restore(raw:string|null):Journal {
  const journal=empty();
  if (!raw) return journal;
  try {
    const data=JSON.parse(raw);
    if (Array.isArray(data?.letters)) for(const source of data.letters.slice(0,24)) {
      try {
        const item=createFutureLetter(source);
        if (journal.letters.some(x=>x.id===item.id)) continue;
        journal.letters.push(typeof source.openedAt==='string' ? openFutureLetter(item,source.openedAt) : item);
      } catch { /* Ignore only the damaged entry. */ }
    }
    if (Array.isArray(data?.drawing?.strokes)) for(const stroke of data.drawing.strokes.slice(0,24)) {
      try { journal.drawing=addRainStroke(journal.drawing,stroke.points,data.drawing.updatedAt); } catch { /* Skip damaged strokes. */ }
    }
  } catch { /* Invalid local data leaves an empty journal. */ }
  return journal;
}
export function useRoomMemories(account:string,enabled:boolean) {
  const key='@lifequest/room-memories/v1/'+account;
  const current=useRef<{key:string;data:Journal}|null>(null);
  const [local,setLocal]=useState<typeof current.current>(null);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    if (!enabled || !account) return;
    let active=true;
    setError('');
    void (pending.get(key)??Promise.resolve()).catch(()=>{}).then(()=>AsyncStorage.getItem(key))
      .then(raw=>{if(active){current.current={key,data:restore(raw)};setLocal(current.current);setSaving(false);}})
      .catch(()=>{if(active)setError('Couldn’t open your saved room memories.');});
    return ()=>{active=false;};
  },[key,account,enabled]);
  const ready=enabled&&local?.key===key;
  function update(edit:(data:Journal)=>Journal):boolean {
    if (!ready || current.current?.key!==key) return false;
    let next:Journal;
    try {next=edit(current.current.data);} catch(e){setError(e instanceof Error?e.message:'That didn’t work.');return false;}
    current.current={key,data:next};setLocal(current.current);setSaving(true);setError('');
    const write=(pending.get(key)??Promise.resolve()).catch(()=>{}).then(()=>AsyncStorage.setItem(key,JSON.stringify(next)));
    pending.set(key,write);
    void write.catch(()=>{if(current.current?.key===key)setError('This change couldn’t save on this device.');})
      .finally(()=>{if(pending.get(key)===write){pending.delete(key);if(current.current?.key===key)setSaving(false);}});
    return true;
  }
  return { ready, error, saving, data:ready?local!.data:null,
    writeLetter:(body:string,today:string,openOn:string)=>update(data=>{
      if(data.letters.length>=24)throw Error('The drawer holds up to 24 letters. Remove one first.');
      if(!body.trim())throw Error('Write something before sealing your letter.');
      const id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
      return {...data,letters:[createFutureLetter({id,writtenAt:today,openOn,message:body.trim()}),...data.letters]};
    }),
    openLetter:(id:string,today:string)=>update(data=>({...data,letters:data.letters.map(item=>item.id===id?openFutureLetter(item,today):item)})),
    deleteLetter:(id:string)=>update(data=>({...data,letters:data.letters.filter(item=>item.id!==id)})),
    draw:(points:readonly RainPoint[])=>update(data=>{
      if(data.drawing.strokes.length>=24)throw Error('The pane is full. Undo a stroke or wipe the glass.');
      return {...data,drawing:addRainStroke(data.drawing,points,Date.now())};
    }),
    undo:()=>update(data=>({...data,drawing:undoRainStroke(data.drawing,Date.now())})),
    wipe:()=>update(data=>({...data,drawing:clearRainDrawing(Date.now())})),
  };
}

export type RoomMemories = ReturnType<typeof useRoomMemories>;
