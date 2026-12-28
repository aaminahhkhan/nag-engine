export type FileClue = { name: string; modifiedAt: number | null };
export type ProjectFileEvidence = FileClue & { checkedAt: number; source?: 'manual'|'folder'|'transfer'; transferredAt?: number };
export const FILE_SCAN_LIMIT = 1000;

export function normalizeFileClue(name: string, modifiedAt: number | null): FileClue | null {
  const clean = name.trim();
  // Never store paths, control marks, or oversized names.
  if (!clean || clean.length > 180 || clean === '.' || clean === '..' ||
    /[/\\\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(clean)) return null;
  return {name: clean, modifiedAt: modifiedAt !== null && Number.isFinite(modifiedAt) && modifiedAt > 0 && modifiedAt <= 8.64e15 ? modifiedAt : null};
}

function words(value: string) {
  return value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function findFileClues(files: ArrayLike<FileClue>, phrase: string) {
  const terms = [...new Set(words(phrase))];
  if (!terms.length) return {matches: [], limited: false};
  const matches: FileClue[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < Math.min(files.length, FILE_SCAN_LIMIT); i++) {
    const f = files[i];
    const clue = normalizeFileClue(f.name, f.modifiedAt);
    if (!clue || !/\.(?:pdf|docx?|odt|txt|md|xlsx?|pptx?|png|jpe?g|webp)$/i.test(clue.name)) continue;
    const tokens = new Set(words(clue.name.replace(/\.[^.]+$/, '')));
    if (!terms.every(term => tokens.has(term))) continue;
    const key = JSON.stringify([clue.name, clue.modifiedAt]);
    if (seen.has(key)) continue;
    seen.add(key);
    matches.push(clue);
  }
  matches.sort((a,b) => (b.modifiedAt ?? 0) - (a.modifiedAt ?? 0) || a.name.localeCompare(b.name));
  return {matches: matches.slice(0, 10), limited: files.length > FILE_SCAN_LIMIT || matches.length > 10};
}

/** An explicit folder's complete listing is required before suggesting a
 * filename to save. Duplicates, even with equal timestamps, are ambiguous. */
export function findUniqueFolderClues(files:ArrayLike<FileClue>,phrase:string){
  if(!Number.isSafeInteger(files.length)||files.length<0||files.length>FILE_SCAN_LIMIT)return {kind:'incomplete' as const};
  const byName=new Map<string,{file:FileClue;count:number}>();
  for(let i=0;i<files.length;i++){
    const entry=files[i];
    if(!entry||typeof entry.name!=='string')return {kind:'incomplete' as const};
    const clue=normalizeFileClue(entry.name,entry.modifiedAt);
    if(!clue||clue.name!==entry.name)continue;
    const key=clue.name.normalize('NFC').toLowerCase(),prior=byName.get(key);
    if(prior)prior.count++;else byName.set(key,{file:clue,count:1});
  }
  const unique=Array.from(byName.values()).filter(entry=>entry.count===1).map(entry=>entry.file);
  return {kind:'ok' as const,...findFileClues(unique,phrase),ambiguous:Array.from(byName.values()).some(entry=>entry.count>1)};
}

export function restoreFileEvidence(value: unknown): ProjectFileEvidence | undefined {
  if (!value || typeof value !== 'object') return;
  const data = value as Partial<ProjectFileEvidence>;
  if (typeof data.name !== 'string' || typeof data.checkedAt !== 'number' ||
      !Number.isFinite(data.checkedAt) || data.checkedAt <= 0 || data.checkedAt > 8.64e15) return;
  const clue = normalizeFileClue(data.name, typeof data.modifiedAt === 'number' ? data.modifiedAt : null);
  if (!clue) return;
  if(data.source==='transfer'&&typeof data.transferredAt==='number'&&Number.isSafeInteger(data.transferredAt)&&data.transferredAt>0&&data.transferredAt<=data.checkedAt)
    return {...clue,checkedAt:data.checkedAt,source:'transfer',transferredAt:data.transferredAt};
  return {...clue,checkedAt:data.checkedAt,...(data.source==='folder'||data.source==='manual'?{source:data.source}:{})};
}

export type SavedFileCheck =
  | { kind:'found'; file:FileClue }
  | { kind:'not_found'|'ambiguous'|'incomplete' };

export function checkSavedFilename(files: ArrayLike<FileClue>, name: string): SavedFileCheck {
  const expected=normalizeFileClue(name,null);
  if (!expected) return {kind:'not_found'};
  const key=(name:string)=>name.normalize('NFC').toLowerCase();
  let match:FileClue|null=null;
  for(let i=0;i<Math.min(files.length,FILE_SCAN_LIMIT);i++){
    const entry=files[i];
    const clue=normalizeFileClue(entry.name,entry.modifiedAt);
    if (!clue || key(clue.name)!==key(expected.name)) continue;
    if (match) return {kind:'ambiguous'};
    match=clue;
  }
  if (files.length>FILE_SCAN_LIMIT) return {kind:'incomplete'};
  return match ? {kind:'found',file:match} : {kind:'not_found'};
}
