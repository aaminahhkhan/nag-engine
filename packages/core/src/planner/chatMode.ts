/** Explicit read-only questions about X itself. Never route arbitrary
 * "AI" mentions, mixed planner requests or private content to a model. */
export type ChatModeQuestion='mode'|'understanding'|'privacy';
export function chatModeQuestion(message:string):ChatModeQuestion|null{
 const s=message.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\bu\b/g,'you').replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 if(/^(?:how x works|how (?:does x|do you|does (?:this|the chat)) work|(?:does (?:x|this|it|the chat)|do you) use (?:ai|artificial intelligence|a (?:local )?model)|(?:is (?:x|this|the chat)|are you) (?:ai|an ai|rule[- ]based)|rule[- ]based|what (?:is|does) rule[- ]based(?: mean)?|(?:is (?:x|this|the chat)|are you) powered by ai|what kind of ai (?:do you use|is this))$/.test(s))return 'mode';
 if(/^rule[- ]based[?,]? but (?:we|i) (?:can|could) say (?:a lot of|many|different) (?:things|messages)[,?]? how (?:will|does|can) (?:it|that) work$/.test(s)||/^(?:how (?:do|can) you understand (?:me|what i say|different messages|different things|my messages)|(?:can|do) you understand (?:everything|anything|every message|any message)(?: i (?:say|type))?|what (?:can|can't|cannot) you understand|what happens if you (?:don't|dont|do not) understand me|how can (?:a |the )?rule[- ]based (?:chat|system) understand me)$/.test(s))return 'understanding';
 if(/^(?:what (?:do|would) you send to (?:ai|the (?:local )?model|ollama)|(?:does|do) (?:x|you|this|the chat) send my (?:messages|tasks|memory|notes|data) to ai|(?:does|do) (?:x|you|this|the chat) share my (?:messages|tasks|memory|notes|data) with ai)$/.test(s))return 'privacy';
 return null;
}
export function chatModeReply(question:ChatModeQuestion,configured:boolean):string{
 const model=configured
  ?'A local model is selected, but that does not mean it is connected or used for this reply. You have to approve a separate AI request.'
  :'No local AI model is enabled here. You can set one up in Settings if you want.';
 if(question==='mode')return 'Most of what I say comes from written conversation rules, not a language model. I can also read your available saved planner records when you ask. '+model;
 if(question==='understanding')return 'I recognize specific requests and some short follow-ups. You can ask what’s left today or tell me to draft a task. I won’t understand every possible sentence; if I’m unsure, I ask rather than guessing. '+model;
 return 'Normal chat does not send your message to a language model. Optional local AI sends only the current reviewed request after you approve it, not your saved notes, task list or chat history. '+model;
}
