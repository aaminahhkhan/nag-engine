/** A narrow, read-only choice to rest now. No duration, clock, calendar edit,
 * care record or alert is inferred, and an explicit task prefix never matches. */
export function isExplicitRestNow(message:string):boolean{
 const s=message.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'').replace(/\brn$/,'right now').replace(/\s+(?:right )?now$/,'');
 const action='(?:rest|sleep|go to (?:bed|sleep)|take a (?:break|nap)|have a (?:break|nap)|nap|lie down)';
 return new RegExp('^(?:'+action+'|just rest|(?:i (?:just )?(?:need|want|have) to|i should|let me|i(?:\\x27m| am) going to|i(?:\\x27d| would) like to) '+action+'|i(?:\\x27m| am) going to bed|i (?:just )?(?:need|want) (?:a break|a nap))$').test(s);
}
