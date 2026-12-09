import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initialPuzzleBox, playRps, rotatePuzzleDial, tallyRps, tryOpenPuzzleBox,
  type Hand, type PuzzleBoxState, type RpsScore } from '@foundation/core';

type Save = { puzzle:PuzzleBoxState; score:RpsScore; airplaneBest:number; [key:string]:unknown };
const pending=new Map<string,Promise<void>>();
const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=1_000_000?n:0;
function read(raw:string|null):Save {
  let decoded:unknown;
  try {decoded=JSON.parse(raw??'null');} catch {decoded=null;}
  const from=decoded&&typeof decoded==='object'&&!Array.isArray(decoded)?decoded as Partial<Save>:{};
  const p=from.puzzle;
  const valid=Array.isArray(p?.dials)&&p.dials.length===3&&p.dials.every(d=>Number.isInteger(d)&&d>=0&&d<=3);
  return {...from,
    puzzle:valid&&p ? {dials:p.dials,opened: p.opened===true, attempts:count(p.attempts)} : initialPuzzleBox(),
    score:{wins:count(from.score?.wins),losses:count(from.score?.losses),draws:count(from.score?.draws)},
    airplaneBest:Math.min(100,count(from.airplaneBest)),
  };
}
export function useRoomGames(account:string,enabled:boolean) {
  // Same key and fields as the integration branch's room activity draft.
  const key='@lifequest/room-activities/v1/'+account;
  const current=useRef<{key:string;data:Save}|null>(null);
  const [saved,setSaved]=useState<typeof current.current>(null);
  const [error,setError]=useState('');
  useEffect(()=>{
    if(!account||!enabled)return;
    let live=true;setError('');
    void (pending.get(key)??Promise.resolve()).catch(()=>{}).then(()=>AsyncStorage.getItem(key)).then(raw=>{
      if(live){current.current={key,data:read(raw)};setSaved(current.current);}
    }).catch(()=>{if(live)setError('Game progress couldn’t load.');});
    return()=>{live=false;};
  },[account,enabled,key]);
  const ready=enabled&&saved?.key===key;
  function save(change:(data:Save)=>Save) {
    const active=current.current;
    if (!ready||active?.key!==key)return;
    const next=change(active.data);
    current.current={key,data:next};setSaved(current.current);setError('');
    const write=(pending.get(key)??Promise.resolve()).catch(()=>{}).then(()=>AsyncStorage.setItem(key,JSON.stringify(next)));
    pending.set(key,write);
    void write.catch(()=>{if(current.current?.key===key)setError('Your game progress couldn’t save on this device.');})
      .finally(()=>{if(pending.get(key)===write)pending.delete(key);});
  }
  function play(hand:Hand) {
    const active=current.current;
    if(!ready||active?.key!==key)return null;
    const {wins,losses,draws}=active.data.score;
    let seed=127;
    for(const character of account)seed=(Math.imul(seed,31)+character.charCodeAt(0))|0;
    const rounds=wins+losses+draws;
    const round=playRps(hand,rounds,seed);
    save(data=>({...data,rounds:rounds+1,score:tallyRps(data.score,round)}));
    return round;
  }
  return { ready,error,data:ready?saved!.data:null,play,
    rotate:(index:0|1|2)=>save(data=>({...data,puzzle:rotatePuzzleDial(data.puzzle,index)})),
    open:()=>save(data=>({...data,puzzle:tryOpenPuzzleBox(data.puzzle)})),
    recordFlight:(points:number)=>{if(points>(current.current?.data.airplaneBest??0))save(data=>({...data,airplaneBest:points}));},
  };
}
export type RoomGameStore=ReturnType<typeof useRoomGames>;
