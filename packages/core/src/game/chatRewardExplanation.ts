import type {ProgressionRules} from './levelProgress';

export type ChatRewardRead='explain'|'coin-history';

/** Explicit information requests, not task mutations or requests to claim.
 * Keep unsupported and compound text out of the reward route. */
export function chatRewardRead(message:string):ChatRewardRead|null{
 if(/[;\r\n]/.test(message))return null;
 const s=message.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'').replace(/^x,? /,'').replace(/ please$/,'');
 if(/^(?:open|show|view)(?: me)? (?:my |the )?(?:coin history|wallet history|coin receipts|reward receipts)$/.test(s))return 'coin-history';
 if(/^(?:how (?:can|do) i earn (?:coins|xp|rewards)|how (?:do|does) (?:task rewards|coin rewards|earning coins|focus rewards) work|what are task rewards|explain (?:my |the )?(?:task rewards|coin rewards|reward rules))$/.test(s))return 'explain';
 if(/^why (?:didn't|did not|don't|do not) i (?:get|earn|receive) (?:any )?(?:coins|xp|rewards)(?: (?:for|after|from) (?:finishing|completing|checking off|ticking|marking(?: as)? done) (?:my |the )?(?:tasks|a task|this task))?$/.test(s)
   ||/^why (?:are|were) (?:my )?(?:task )?checkmarks (?:not|no longer) (?:earning|giving me) (?:coins|xp|rewards)$/.test(s)
   ||/^why (?:didn't|did not) my (?:coins|xp|balance) go up after (?:checking off|ticking|finishing|completing) (?:a task|my tasks|tasks)$/.test(s))return 'explain';
 if(/^(?:can|could) i (?:earn|farm|get)(?: more)?(?: (?:coins|xp|rewards))? by (?:just )?(?:adding and (?:ticking|checking off|marking(?: as)? done) (?:lots of|many|unlimited|more|easy|all my) tasks|(?:ticking|checking off|finishing|completing) (?:lots of|many|unlimited|all|easy|my|all my) tasks)$/.test(s)
   ||/^(?:can|could|will) i (?:earn|farm|get) (?:coins|xp|rewards) by (?:just )?adding (?:lots of |many |more |easy |new )?tasks(?: to my agenda)? and (?:checking them off|ticking them(?: all)?|marking them(?: all)?(?: as)? done)$/.test(s)
   ||/^if i keep adding tasks(?: to my agenda)? and (?:checking them off|ticking them(?: all)?|marking them(?: all)?(?: as)? done),? (?:will|can|could) i (?:earn|get) (?:coins|xp|rewards)$/.test(s)
   ||/^do i (?:earn|get) (?:coins|xp|rewards) for (?:every|each) (?:task|checkmark)$/.test(s)
   ||/^(?:can|could) i (?:cheat|cheese|game) (?:the game|the reward system) by (?:adding and (?:ticking|checking off|marking(?: as)? done) tasks|adding tasks and (?:ticking|checking off|marking)(?: them)?(?: as done| done)?)$/.test(s))return 'explain';
 return null;
}

/** Explain only the confirmed current server mode, not a guessed wallet
 * movement. Neither checkmarks nor a timed session prove real effort. */
export function chatRewardExplanation(rules:ProgressionRules|null|undefined):string{
 if(!rules?.earningModel)return 'I can’t verify your current reward rules right now. Your task records and wallet are separate. Refresh Home or Player before asking again; I won’t guess why a reward is missing.';
 const task=rules.earningModel==='focus'
   ?'A checkmark records what you completed. New task checkmarks alone earn 0 XP and 0 Coins, even if you add and finish lots of tasks. There’s no daily task-count cap.'
   :'Your saved rules use the older capped task-reward budget. A task check can earn full, reduced or zero credit under that budget, but you can still record your tasks. I can’t tell why a particular grant is missing just from the question.';
 const focus=rules.focusEnabled===true
   ?' Focus & earn uses a server-timed session, a halfway check-in and an explicit claim. A timer doesn’t prove you worked.'
   :rules.focusEnabled===false
   ?' Focus earning is turned off in the current rules.'
   :' I can’t verify whether Focus & earn is available right now.';
 return task+'\n\n'+focus.trimStart()+' Eligible gifts and milestones are separate. Earlier credits remain in your history. Say “Open Coin history” to see the saved receipts.';
}
