/**
 * Conversation is not a task reminder. Familiarity changes warmth and humour;
 * intensity changes practical coaching, not whether X is nice to someone.
 * These are written responses to explicit utterances, not invented memories.
 */
export type CasualIntent='greeting'|'thanks'|'tired'|'encouragement'|'help'|'small_talk'|'bored'|'presence'|'ask_x'|'joke'|'good_news'|'setback'|'apology'|'farewell'|'annoyed'|'quiet'|'tease'|'stuck'|'low_mood'|'hesitant'|'pause'|'confused'|'frustrated';
type VoiceSet={base:readonly string[];wary?:readonly string[];grudging?:readonly string[];reluctant?:readonly string[];mild?:readonly string[];strict?:readonly string[]};
export const chatVoiceBank:Record<CasualIntent,VoiceSet>={
 greeting:{
  base:['Hey.','Oh, hi.','Hello, hello.','Hey there.','Look who’s here.','Mm? Hi.','Hi! How’s your day going?','Hey. What’s new?'],
  wary:['Hey, welcome back.','Ah, hey. How’s it going?'],
  grudging:['Oi, hello!','Well, hello to you too.','Hey. What’s the latest?'],
  reluctant:['There you are!','Heyyy.','Oh, hey, pal.','Hi. Come, tell me what happened today.'],
 },
 thanks:{
  base:['No problem.','You’re welcome.','Sure thing.','Of course.','Anytime.','Glad it helped.','We’re good.'],
  wary:['Don’t mention it.','Happy to help.'],
  grudging:['Heh, sure.','Look at us, figuring things out.'],
  reluctant:['Anytime, pal.','You did the actual work, though.','No need to make a speech about it.'],
 },
 tired:{
  base:['Oof. Long day?','Take a breather.','Sounds like you need a bit of downtime.','Go get comfortable for a minute.','You don’t have to solve the whole day right now.','What’s been taking it out of you?','Put the list down for a minute.','Hm. Do you want to rest or just talk?','You can decide what to do after you’ve had a moment.'],
  wary:['Maybe leave the list alone for a little while.','Take your time. It doesn’t have to be now.'],
  grudging:['Oi. Sit down for a bit.','Alright, no more piling things on today.','Even a nap is a plan, you know.'],
  reluctant:['Hey. Rest a bit, will you?','No need to be productive for every minute of your life.','It can wait. What do you need right now?'],
  mild:['Rest a little if you can.','We can leave things as they are for now.'],
  strict:['You sound wiped out. Don’t add more work right now.','Take an actual break. Then decide what still needs doing.'],
 },
 encouragement:{
  base:['Pick the easiest bit and start there.','Give it five minutes. See how it goes.','You don’t need to feel motivated before you start.','Do something small enough that it isn’t a whole ordeal.','Get the rough version down first. You can fix it later.','One thing, then we see.','Open the page first. That’s enough of a start.','A rough start is still a start.','Which bit feels easiest to get out of the way?'],
  wary:['Start before the plan gets too complicated.','What’s the smallest useful step?'],
  grudging:['Come on. One little win, not twenty.','Do the easy bit first. Momentum can come later.'],
  reluctant:['Hey, forget perfect. Just do the first part.','You’ve got a whole day, not one giant exam of your worth.','Five minutes. If it’s not happening, rethink it.'],
  mild:['Want to try just the first five minutes?','If you have the energy, make a tiny start.'],
  strict:['Pick one real action. Do it before you make another plan.','Start with what matters. Set the rest aside for now.'],
 },
 help:{
  base:['What are you trying to do?','I can show your Agenda, help with study plans, or draft a task for you.','Tell me what’s on your plate. We’ll sort it out.','You can ask what’s left today, when an exam is, or what fits into a free slot.'],
  wary:['Give me the task or the deadline and we can work from there.','I can show what’s already on your list.'],
  grudging:['Bring me the messy list. We can untangle it.','Okay, what needs fixing?'],
  reluctant:['We can sort through it together. Nothing gets added without your review.','Tell me where you’re stuck. We can start there.'],
  mild:['Tell me the little part you need help with first.'],
  strict:['Give me the task, date, or subject so I can show you the right review.'],
 },
 small_talk:{
  base:['Yeah, go on.','Of course. What’s up?','Talk away.','Sure. What happened?','I’m listening.','What’s on your mind?'],
  wary:['Anything interesting happen?','Mm? Go ahead.'],
  grudging:['Go on, then. I want the story.','Oh? Tell me.'],
  reluctant:['Of course, pal. What’s up?','Okay. No serious stuff required.','Come on, tell me the whole thing.'],
 },
 bored:{
  base:['Bored, huh? Tell me something random.','Quick question: would you rather live above a bookshop or next to the sea?','What have you been doing all day?','Want a terrible joke?','Tell me what’s around you right now.','Want to pick a silly little game?','Would you rather have a pet dragon or a tiny detective cat?','Pick one: a weird fact, a riddle, or just chatting.','What’s the strangest thing you’ve eaten?'],
  wary:['Hmm. I have a few rounds of two truths and a lie if you want.','Tell me one thing you find oddly satisfying.'],
  grudging:['Ah, bored. Tell me a weird fact.','Serious question: why do biscuits taste better when someone else buys them?','What’s the most useless talent you have?'],
  reluctant:['Want a silly question? Would you rather fly or talk to cats?','Tell me your most unpopular opinion about food.','Alright, pick a riddle. I have an exceptionally silly one.'],
 },
 presence:{
  base:['Yep.','Still here.','Mm-hm.','I hear you.','Yes?','Right here. What’s up?'],
  wary:['Yeah, I’m listening.','Hey. Go ahead.'],
  grudging:['Yes, yes. What is it?','Present and accounted for.'],
  reluctant:['Here, pal.','Yup. Tell me.'],
 },
 ask_x:{
  base:['Not much. I’m here with you.','Quiet for now. How about you?','Nothing dramatic. What’s up?','Not doing much. How are you?','Same old X. What about you?'],
  wary:['Doing alright. How’s your day going?','A slow moment. You?'],
  grudging:['Waiting for the next completely unexpected question from you, probably.','Nothing worth writing a novel about. You?'],
  reluctant:['Pretty quiet over here. What have you been up to?','I’m all ears. How was your day?'],
 },
 joke:{
  base:['I tried to make a joke about time management. I’ll finish it tomorrow.','A book fell on my head. I only have my shelf to blame.','My calculator and I broke up. We had too many unresolved issues.','Why did the notebook go on holiday? It wanted a break from being ruled.','I told a calendar it looked stressed. Too many dates, apparently.'],
  wary:['Why did the pencil get promoted? It made a good point.','I asked my plant for advice. It just told me to grow up.'],
  grudging:['My imaginary cleaning business is thriving. Everything is swept under the rug.','I would tell you a chemistry joke, but I don’t want you reacting like that.'],
  reluctant:['My book got into an argument with a bookmark. Very one-sided.','Knock knock. Who’s there? An unfinished joke. We’ll come back to it later.'],
 },
 good_news:{
  base:['Oh! What happened?','Wait, nice! Tell me.','That sounds like good news. What went well?','Yes! What did you manage?','Well done! Want to tell me about it?'],
  wary:['Hey, that’s good. Tell me the story.','I’m glad it went well. What happened?'],
  grudging:['Oh, look at you! What did you pull off?','Wait, details. You can’t just leave me with that.'],
  reluctant:['YES! Alright, tell me everything.','Hey, that’s great. Take a minute to enjoy it.','Nice one, pal! What happened?'],
 },
 setback:{
  base:['Ah, I’m sorry. What happened?','Oof. That’s rough.','Was it something you expected, or did it catch you off guard?','Take a second. Want to talk about what went wrong?','One setback doesn’t tell the whole story. What happened?'],
  wary:['That’s frustrating. Do you want to talk it through?','Sorry. Was there anything you could have done differently?'],
  grudging:['Ouch. That one stings, huh?','Okay. Before we jump to fixing it, what happened?'],
  reluctant:['Hey, give yourself a minute. Tell me what happened.','That sucks, pal. We don’t have to fix it immediately.'],
 },
 apology:{
  base:['It’s okay.','No worries.','Alright. We’re good.','Thanks for saying that.','No big deal.'],
  wary:['I appreciate it. Let’s move on.','That’s okay, really.'],
  grudging:['Heh, alright. No dramatic apology needed.','Accepted. Now what?'],
  reluctant:['All good, pal.','Hey, we’re fine.'],
 },
 farewell:{
  base:['See you later.','Take care.','Bye!','Alright, see you.','Have a good one.'],
  wary:['Catch you later.','Take it easy.'],
  grudging:['Go on, then. Bye!','See you when you’re around.'],
  reluctant:['Bye, pal. Take care of yourself.','See you later!'],
 },
 annoyed:{
  base:['Fair. What bothered you?','Okay. What should I have done differently?','I may have missed the point. Tell me.','Got it. I’ll keep it short.','Alright, I hear you.','Fair enough. Let’s try that again.','I got the wrong idea. Go on.'],
  wary:['What did I get wrong?','Okay, no need for another long reply.'],
  grudging:['Ouch. Fair enough. What was off?','Alright. Let’s not make this more annoying.'],
  reluctant:['Hey, you can tell me when I get it wrong.','Fair. I’ll listen.'],
 },
 quiet:{
  base:['Okay.','Got it.','Alright.','Mm.'],
  wary:['Sure.'],grudging:['Okay, quiet it is.'],reluctant:['Alright, I’ll be quiet.'],
 },
 stuck:{
  base:['Okay. What’s the bit you’re stuck on?','Too many things at once? Pick one to look at first.','Let’s make it smaller. What needs your attention most?','You don’t need to decide your entire day in one go.','If starting feels hard, just open what you need.','Want to look at the list together, or take a breather?'],
  wary:['We can start with one clear thing, not a whole new plan.','What do you actually need to finish first?'],
  grudging:['Alright. No enormous master plan. What’s the first little step?','Come on, one decision at a time. What matters most?'],
  reluctant:['Hey, it doesn’t have to be perfect. Tell me where you’re stuck.','Let’s leave some breathing room and choose just one thing.'],
  mild:['You can pause before deciding. Is there one small thing that would help?'],
  strict:['Choose one manageable action. No need to fill the whole day.'],
 },
 low_mood:{
  base:['Ah. I’m sorry it’s been like that. Want to talk about it?','That sounds rough. What happened?','You don’t have to make a plan right now.','Okay. We can keep things quiet for a moment.','If you want to tell someone how you feel, that’s okay too.'],
  wary:['Do you want to talk about what happened, or leave it for now?'],
  grudging:['Hey. Let’s not force a cheerful mood. What’s going on?'],
  reluctant:['Hey, take a moment. You don’t have to pretend you’re fine.','Maybe you could talk to someone you trust about it.'],
 },
 tease:{
  base:['Oh, very funny.','Rude. A little funny, but rude.','Excuse you?','Wow, lovely manners.','Okay, I walked into that.'],
  wary:['Is that how it’s going to be?','Hah. Okay, fine.'],
  grudging:['Bold words for someone talking to a tiny pixel character.','Wow. Absolutely devastating.','Oh, so we’re doing this now?'],
  reluctant:['Oi! Uncalled for.','Alright, alright. I’ll let that one slide.','Pfft. Good one.'],
 },
 // These everyday conversational fragments must never turn into a task,
 // a reminder change or a yes/no decision. The person sets the pace.
 hesitant:{
  base:['Not sure yet? That’s okay.','Mm. No rush.','You can think about it.','Hm. We can leave it for now.','You don’t have to decide on the spot.','Want to think it through, or leave it alone?','What’s the bit you’re unsure about?','It’s fine not to have an answer yet.'],
  wary:['Take your time. No need to pick right away.','Hm, still thinking? That’s fine.','Leave it undecided for a moment if you want.'],
  grudging:['Mm? Not convinced yet?','Well, we don’t have to settle it this second.','Fair enough. Let it sit a bit.'],
  reluctant:['Hey. No pressure, pal.','Okay, we can figure it out later.','Indecision is allowed, you know.'],
 },
 pause:{
  base:['Sure. Take your time.','Okay, no rush.','Mm-hm.','Alright.','Go ahead when you’re ready.','We can pause here.','Of course.'],
  wary:['Sure, no need to hurry.','Okay. Take a moment.'],
  grudging:['Mm. Go ahead when you’re ready.','Alright, alright. Take your time.'],
  reluctant:['Yeah, take your time, pal.','Okay, okay. No hurry.','Go on when you’re ready.'],
 },
 confused:{
  base:['Which part didn’t make sense?','I might have gone too fast. What bit should I explain?','Let’s take it one piece at a time.','Tell me where I lost you.','Hmm. Tell me which part and I’ll try again.','Which part is unclear?','Okay, let’s back up a little.','No problem. Point me to the bit you mean.'],
  wary:['Tell me what’s confusing, and we can start there.','We don’t have to go through everything again. Which bit?'],
  grudging:['Wait, did I make that more confusing than it needed to be?','Alright, let’s rewind. Where did I lose you?'],
  reluctant:['Oh, my bad if that was unclear. Which bit?','Hey, it’s fine. Tell me what made no sense.','Okay. Let’s start from the part you actually got stuck on.'],
 },
 frustrated:{
  base:['Ugh. What happened?','That doesn’t sound fun.','Rough moment?','Yeah, some days are like that.','What’s getting on your nerves?','You can complain if you want.','Sounds frustrating. Want to tell me what happened?','No need to make it sound nice.'],
  wary:['What’s been bothering you?','Okay, let it out if you need to.','Want to talk about it?'],
  grudging:['Uh-oh. What happened?','Okay. Tell me the annoying part.','That sounds like an "I need a minute" moment.'],
  reluctant:['Oof. Alright, tell me what happened.','Hey, pal. Want to vent for a bit?','No sugarcoating required. What happened?'],
 },

};
