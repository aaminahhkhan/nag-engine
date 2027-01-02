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
  if (notebook.lastEncounter >= day) return undefined;
  return roomNotePages.find(page => !notebook.pages.some(saved => saved.id === page.id));
}

export function storeRoomNote(notebook: RoomNotebook, id: RoomNoteId, read: boolean, day?: string): RoomNotebook {
  const original = notebook.pages.find(page => page.id === id);
  return {
    lastEncounter: day && day > notebook.lastEncounter ? day : notebook.lastEncounter,
    pages: original
      ? notebook.pages.map(page => page.id === id ? {...page,read: page.read || read} : page)
      : [...notebook.pages,{id,read}],
  };
}

/** Load an existing notebook without treating unreadable bytes as a new room. */
export function decodeRoomNotebook(raw: string | null): RoomNotebook {
  if (raw === null) return emptyRoomNotebook;
  const parsed = JSON.parse(raw) as Partial<RoomNotebook> | null;
  if (!parsed || !Array.isArray(parsed.pages) || typeof parsed.lastEncounter !== 'string' ||
    (parsed.lastEncounter !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(parsed.lastEncounter))) {
    throw Error('Unreadable room notebook');
  }
  const pages: RoomNotebook['pages'] = [];
  for (const entry of parsed.pages) {
    if (!entry || typeof entry.read !== 'boolean' || !roomNotePages.some(page => page.id === entry.id) ||
      pages.some(page => page.id === entry.id)) throw Error('Unreadable room notebook');
    pages.push({id: entry.id, read: entry.read});
  }
  return {lastEncounter: parsed.lastEncounter, pages};
}

export function readRoomNotebook(raw: string | null): RoomNotebook {
  try { return decodeRoomNotebook(raw); }
  catch { return emptyRoomNotebook; }
}
