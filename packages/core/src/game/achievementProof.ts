/** A user-reviewed personal memory, never a claim that X verified an event. */
export type AchievementPhoto = Readonly<{mime:'image/jpeg'|'image/png';base64:string}>;
export type AchievementProofCard = Readonly<{
  id:string;title:string;note:string;createdAt:string;photo:AchievementPhoto;
}>;
export const ACHIEVEMENT_PHOTO_MAX_CHARS=1_200_000;
export type AchievementDraft=Readonly<{title:string;note:string;photo:AchievementPhoto|null}>;

export function achievementPhoto(base64:unknown):AchievementPhoto|null {
  if(typeof base64!=='string'||base64.length<16||base64.length>ACHIEVEMENT_PHOTO_MAX_CHARS||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)||base64.length%4!==0)return null;
  const mime=base64.startsWith('/9j/')?'image/jpeg':base64.startsWith('iVBORw0KGgo')?'image/png':null;
  return mime?{mime,base64}:null;
}

export function validateAchievementDraft(draft:AchievementDraft):string|null {
  const title=draft.title.trim(),note=draft.note.trim();
  if(!title||title.length>80)return 'Give your achievement a title of 1–80 characters.';
  if(!note||note.length>500)return 'Write a short explanation of what you achieved (1–500 characters).';
  const photo=achievementPhoto(draft.photo?.base64);
  if(!photo||photo.mime!==draft.photo?.mime)return 'Add a readable photo before saving this achievement.';
  return null;
}

export function buildAchievementCard(id:string,draft:AchievementDraft,createdAt:string):
  {card:AchievementProofCard}|{error:string} {
  const error=validateAchievementDraft(draft);
  if(error)return {error};
  if(!/^[a-zA-Z0-9-]{1,80}$/.test(id)||!Number.isFinite(Date.parse(createdAt)))
    return {error:'Could not identify this achievement. Try again.'};
  return {card:{id,title:draft.title.trim(),note:draft.note.trim(),createdAt:new Date(createdAt).toISOString(),photo:draft.photo!}};
}

export function readAchievementCard(value:unknown):AchievementProofCard|null {
  if(!value||typeof value!=='object')return null;
  const v=value as Record<string,unknown>;
  if(typeof v.id!=='string'||typeof v.title!=='string'||typeof v.note!=='string'||typeof v.createdAt!=='string'||
    !v.photo||typeof v.photo!=='object')return null;
  const raw=v.photo as Record<string,unknown>;
  const photo=achievementPhoto(raw.base64);
  if(!photo||photo.mime!==raw.mime)return null;
  const result=buildAchievementCard(v.id,{title:v.title,note:v.note,photo},v.createdAt);
  return 'card' in result?result.card:null;
}
