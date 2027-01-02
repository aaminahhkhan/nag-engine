/** Same identity for manual and chat chapter capture. */
const clean=(value:string)=>value.trim().replace(/\s+/g,' ').toLowerCase();
export const chapterSubjectKey=clean;
export const chapterIdentityKey=(chapter:{subject:string;title:string})=>JSON.stringify([clean(chapter.subject),clean(chapter.title)]);
