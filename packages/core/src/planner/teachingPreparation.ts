/** Optional generic examples for the owner's own teaching preparation.
 * They are editable, unscheduled drafts, never student records or predictions. */
export const teachingPreparationTemplates={
  'student-test':{
    label:'Student test preparation',
    description:'From chosen chapters to a checked question paper.',
    text:[
      'Milestone: Choose syllabus and chapters',
      'Milestone: Draft the question paper',
      'Review: Check marks and answer key',
      'Milestone: Prepare final test copies',
    ].join('\n'),
  },
  'lesson-notes':{
    label:'Lesson notes preparation',
    description:'From the lesson scope to a checked teaching copy.',
    text:[
      'Milestone: Choose lesson scope',
      'Milestone: Draft notes and examples',
      'Review: Check facts and exercises',
      'Milestone: Prepare the teaching copy',
    ].join('\n'),
  },
} as const;
export type TeachingPreparationId=keyof typeof teachingPreparationTemplates;
export function isTeachingPreparationId(value:unknown):value is TeachingPreparationId{
  return typeof value==='string'&&Object.prototype.hasOwnProperty.call(teachingPreparationTemplates,value);
}
