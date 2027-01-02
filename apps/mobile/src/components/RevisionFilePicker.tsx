import AuthoredTextFilePicker,{authoredTextPickerAvailable} from './AuthoredTextFilePicker';
import {reviewRevisionTextFile,reviewNativeRevisionTextFile,type RevisionFileDraft} from '@foundation/core';

export const revisionFilePickerAvailable=authoredTextPickerAvailable;
const count=(n:number,singular:string,plural:string)=>n+' '+(n===1?singular:plural);
export default function RevisionFilePicker({scope,disabled,hasText,onChoose}:{scope:string;disabled:boolean;hasText:boolean;onChoose:(draft:RevisionFileDraft,scope:string)=>void}){
 return <AuthoredTextFilePicker scope={scope} disabled={disabled} onChoose={onChoose}
  title="Already have a question list?" copy="Choose one .txt or .md file you wrote. Use the format above (1–10 cards, up to 5,000 characters). Nothing is uploaded or sent to AI."
  testId="revision-file-picker" inputTestId="revision-file-input" chooseLabel="Choose recall text file" busyLabel="Reading chosen recall file…" reviewLabel="Review imported recall cards" discardLabel="Discard selected file"
  reviewCopy={(hasText?'Reviewing this file replaces the unsaved text currently in the editor.':'Review each card before choosing which to save.')+' No saved cards change yet.'}
  summary={draft=>count(draft.rows.length,'valid card','valid cards')+' · '+count(draft.rows.filter(r=>!r.choices).length,'flashcard','flashcards')+' · '+count(draft.rows.filter(r=>r.choices).length,'quiz','quizzes')+'.'}
  decodeFile={reviewRevisionTextFile} decodeNative={reviewNativeRevisionTextFile}/>;
}
