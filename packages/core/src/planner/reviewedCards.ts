import { validProjectDate, type ProjectCard, type ProjectInput } from './projects';

export type ReviewedCardInput = ProjectInput & { dateTargetId?: string };
export type ReviewedCardResult = { added: number; dated: number; skipped: number };
function cardKey(card: Pick<ProjectCard,'kind'|'title'>) {
  return card.kind + ':' + card.title.trim().replace(/\s+/g,' ').toLowerCase();
}

export function missingExamDateTarget(cards: readonly ProjectCard[], input: ProjectInput) {
  if (input.kind!=='exam' || !validProjectDate(input.dueDate)) return undefined;
  const matching=cards.filter(card=>cardKey(card)===cardKey(input));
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
