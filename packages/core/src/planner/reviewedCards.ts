import { validProjectDate, type ProjectCard, type ProjectInput } from './projects';

export type ReviewedCardInput = ProjectInput & { dateTargetId?: string };
export type ReviewedCardResult = { added: number; dated: number; skipped: number };
function cardKey(card: Pick<ProjectCard,'kind'|'title'>) {
  const literal=card.title.trim().replace(/\s+/g,' ').toLowerCase();
  // The same exam is often named casually with an optional "exam" prefix
  // or suffix. Match only that conservative alias, never other subjects.
  // A natural project announcement may append the generic word
  // "project" to a saved title. Block that exact alias as a duplicate,
  // without fuzzy matching or rewriting a saved card.
  const name=card.kind==='exam'?(literal.replace(/^exam /,'').replace(/ exam$/,'').trim()||literal):
    (literal.replace(/ project$/,'').trim()||literal);
  return card.kind+':'+name;
}
export function reviewedProjectMatches(cards:readonly ProjectCard[],input:ProjectInput){
 if(input.kind!=='project')return [];
 return cards.filter(card=>cardKey(card)===cardKey(input));
}
export function reviewedExamMatches(cards:readonly ProjectCard[],input:ProjectInput){
 if(input.kind!=='exam')return [];
 return cards.filter(card=>cardKey(card)===cardKey(input));
}

export function missingExamDateTarget(cards: readonly ProjectCard[], input: ProjectInput) {
  if (input.kind!=='exam' || !validProjectDate(input.dueDate)) return undefined;
  const matching=reviewedExamMatches(cards,input);
  return matching.length===1 && !matching[0].completed && !matching[0].dueDate ? matching[0].id : undefined;
}

/** An explicitly reviewed missing date may be filled; a different or stale card is never updated. */
export function applyReviewedCards(before: ProjectCard[], inputs: readonly ReviewedCardInput[], makeId: () => string) {
  let cards=before;
  const result: ReviewedCardResult={added:0,dated:0,skipped:0};
  for (const {dateTargetId,...input} of inputs) {
    if (dateTargetId) {
      const target=cards.find(card=>card.id===dateTargetId);
      if (!target || missingExamDateTarget(cards,input)!==dateTargetId ||
          target.studyPlan?.sessions.some(session=>!session.complete && session.day>input.dueDate)) {
        result.skipped++; continue;
      }
      cards=cards.map(card=>card.id===dateTargetId?{...card,dueDate:input.dueDate}:card);
      result.dated++; continue;
    }
    if (cards.some(card=>cardKey(card)===cardKey(input))) {result.skipped++;continue;}
    cards=[...cards,{...input,id:makeId(),progress:[]}];
    result.added++;
  }
  return {cards,result};
}

/** A batch of new cards is all-or-none for names. Check the complete saved
 * library (including archived cards) plus the edited selected draft rows. */
export function newCardBatchConflict(cards:readonly ProjectCard[],items:readonly ProjectInput[]):string|null{
 const keys=new Set(cards.map(cardKey));
 for(const item of items){const key=cardKey(item);if(keys.has(key))return item.title;keys.add(key);}
 return null;
}
