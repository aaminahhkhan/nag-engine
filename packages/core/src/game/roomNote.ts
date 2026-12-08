export type RoomNoteStage = 'available' | 'held' | 'read' | 'finished';
export type RoomNoteAction = 'take' | 'read' | 'return';
export function advanceRoomNote(stage: RoomNoteStage, action: RoomNoteAction) {
  if (stage === 'available' && action === 'take') return {stage:'held' as const, response:'ask' as const};
  if (stage === 'held' && action === 'read') return {stage:'read' as const, response:'offended' as const};
  if (stage === 'held' && action === 'return') return {stage:'finished' as const, response:'relieved' as const};
  if (stage === 'read' && action === 'return') return {stage:'finished' as const, response:'corner' as const};
  return {stage, response:null};
}

export const roomNotePages = [
  {id:'quiet-room', title:'When the room gets quiet', text:'I pretend not to notice when you come back. The room feels less quiet when you do.'},
  {id:'kept-place', title:'A place kept', text:'I left a bookmark right here. I thought you might want to sit with me a while. No need to talk.'},
  {id:'rain', title:'On a rainy day', text:'If it rains when you come in, you can stay a little longer. I don’t mind. That’s not an invitation to poke me.'},
] as const;
export type RoomNoteId = typeof roomNotePages[number]['id'];
export type RoomNotebook = { lastEncounter: string; pages: Array<{id: RoomNoteId; read: boolean}> };
export const emptyRoomNotebook: RoomNotebook = {lastEncounter:'',pages:[]};

export function nextRoomNote(notebook: RoomNotebook, day: string) {
  if (notebook.lastEncounter === day) return undefined;
  return roomNotePages.find(page => !notebook.pages.some(saved => saved.id === page.id));
}

export function storeRoomNote(notebook: RoomNotebook, id: RoomNoteId, read: boolean, day?: string): RoomNotebook {
  const original = notebook.pages.find(page => page.id === id);
  return {
    lastEncounter: day ?? notebook.lastEncounter,
    pages: original
      ? notebook.pages.map(page => page.id === id ? {...page,read: page.read || read} : page)
      : [...notebook.pages,{id,read}],
  };
}

export function readRoomNotebook(raw: string | null): RoomNotebook {
  if (!raw) return emptyRoomNotebook;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.pages)) return emptyRoomNotebook;
    const pages: RoomNotebook['pages'] = [];
    for (const page of roomNotePages) {
      const value = parsed.pages.find((candidate: unknown) =>
        !!candidate && typeof candidate === 'object' && (candidate as {id?: unknown}).id === page.id);
      if (value) pages.push({id:page.id,read:value.read === true});
    }
    return {lastEncounter:typeof parsed.lastEncounter === 'string' ? parsed.lastEncounter : '',pages};
  } catch { return emptyRoomNotebook; }
}
