import {getTrustTier} from '../rules/types';
import {pickFreshReply} from '../voice/pickFreshReply';
export type RoomExitMemory = { count: number; at: number };
export const ROOM_EXIT_MEMORY_MS = 10 * 60_000;

export function recentRoomExits(memory: RoomExitMemory | null, now: number): number {
  return memory && now >= memory.at && now - memory.at < ROOM_EXIT_MEMORY_MS ? memory.count : 0;
}

export function recordRoomExit(memory: RoomExitMemory | null, now: number): RoomExitMemory {
  return {count:Math.min(4,recentRoomExits(memory,now)+1),at:now};
}

const responses = [
  {nudge:'Once was enough. Let me get back to my page.',warning:'Hey. Give me a little space.', exit:'Out. I need a minute.'},
  {nudge:'I saved your spot. Can we not start that again?',warning:'You just came back. Were we not done?', exit:'We just did this. Give me a real minute.'},
  {nudge:'I left the book open this time. Let me finish the page.',warning:'I was going to finish this page, you know.', exit:'Third time. I’m finishing my chapter in peace.'},
  {nudge:'Can we sit here without the poking for a bit?',warning:'Listen. I’m not playing this game again.', exit:'I’m closing the door for a bit. We can start over later.'},
];

const boundaryLines={
 mild:{
  nudge:['Hey. Let’s just sit for a bit.','A little less tapping, please.','Mm, easy. I’m right here.'],
  warning:['Could you stop for a minute? I need a little space.','Hey, really. Give me a break from the taps.','Let’s leave it there, okay?'],
 },
 ordinary:{
  nudge:['You can talk, you know.','Psst. That was the third one.','Okay, okay. What is it?'],
  warning:['Hey. Enough tapping.','Oi. Stop that for a minute.','Alright, joke’s over.'],
 },
 strict:{
  nudge:['I’m not doing the poking thing. Talk to me instead.','Enough taps. Use your words.','Alright. Stop before I get up.'],
  warning:['Enough. Give me space or I’m closing the door.','Stop. I mean it this time.','Leave the poke button alone.'],
 },
} as const;

export function roomDialogueForVisit(priorExits:number,intensity=2,trust=20,recent:readonly string[]=[]){
 const index=Number.isFinite(priorExits)?Math.max(0,Math.min(3,Math.floor(priorExits))):0;
 const base=responses[index],tone=intensity===1?'mild':intensity===3?'strict':'ordinary';
 const voice=boundaryLines[tone];
 const warm=getTrustTier(trust)==='reluctant'&&index===0&&tone!=='strict';
 return {
  nudge:pickFreshReply([...(tone==='ordinary'?[base.nudge]:[voice.nudge[0]]),...(warm?['Hey, pal. Easy on the pokes.']:[]),...voice.nudge,base.nudge],recent),
  warning:pickFreshReply([...(tone==='ordinary'?[base.warning]:[voice.warning[0]]),...voice.warning,base.warning],recent),
  // The final boundary has unambiguous wording for each repeated visit.
  exit:base.exit,
 };
}

const firstPokes={
 chair:['Mm?','Hang on a second.','Oh. Hi.','You startled me.','Yes? Need something?','What is it?','Hey! Easy.'],
 rug:['Hm? What is it?','Hey. What’s up?','Yeah?','Oh, hello.','Was that a tap or a hello?','Mm-hm?','Did you come to hang out?'],
 back:['Oh. Back already?','Hey. Fresh start?','Ah, you’re back.','Okay, hi again.','Welcome back.','We can just talk this time.'],
} as const;
const habitPokes={
 reading:['Oh. One sec, let me finish this line.','Hm? I was in the middle of a page.','Alright, book down. What is it?','Hey. I nearly lost my place.','Mm? I was just reading.'],
 window:['Hm? I was looking out the window.','Oh. Didn’t see you there.','Hey. Distracted for a second.','Yeah? I was watching the window.','Oh, hi. I was looking outside.'],
} as const;
const familiar={
 wary:['Hey. Tell me.','Mm? Go on.'],
 grudging:['Oi, you!','Hah. Yes?','I felt that. What’s up?'],
 reluctant:['Psst. Hi, pal.','Oh, you’re here!','Heh. Hello to you too.','Hey. Come sit for a bit.'],
} as const;

export function roomFirstPoke(spot:'chair'|'rug',priorExits:number,pick:number,trust=20,recent:readonly string[]=[],habit?:'reading'|'window'){
 const tier=getTrustTier(trust);
 // A recent ejection gets its own measured return response; don't pretend
 // X was reading or happy when his current pose doesn't establish that.
 const activeHabit=priorExits===0&&((habit==='reading'&&spot==='chair')||(habit==='window'&&spot==='rug'))?habit:null;
 const choices=activeHabit?[...habitPokes[activeHabit]]:[...firstPokes[priorExits>0?'back':spot],...(priorExits===0&&tier!=='sus'?familiar[tier]:[])];
 const available=choices.filter(line=>!recent.includes(line));
 if(!available.length)return pickFreshReply(choices,recent);
 const bounded=Number.isFinite(pick)?Math.max(0,Math.min(available.length-1,Math.floor(pick*available.length))):0;
 return available[bounded];
}

/** Rapid decorative switches already have visible feedback. Let X finish
 * the current line, and don't narrate every state change. Critical room
 * responses (e.g. repeat watering) can still be queued separately. */
export function roomFurnitureShouldSpeak(now:number,last:number,alreadySpeaking:boolean,important:boolean){
 return important||(!alreadySpeaking&&now-last>=2700);
}

export function roomLineReadingMs(text: string): number {
  return Math.min(12_000, Math.max(3800, 2200 + [...text.trim()].length * 55));
}

export type RoomSpeechLine = {id: string; text: string};
export function queueRoomSpeech(current: readonly RoomSpeechLine[], incoming: readonly RoomSpeechLine[]) {
  const next = [...current];
  for (const line of incoming) {
    if (next.length >= 4) break;
    if (!line.text.trim() || next.some(item => item.id === line.id || item.text === line.text)) continue;
    next.push(line);
  }
  return next;
}

// Once X asks for space, leave the currently visible beat readable but don't
// make the boundary wait behind unrelated reactions. The exit is never dropped.
export function prioritizeRoomExit(current: readonly RoomSpeechLine[], exit: RoomSpeechLine) {
  const shown = current[0];
  return shown && shown.id !== exit.id ? [shown,exit] : [exit];
}
