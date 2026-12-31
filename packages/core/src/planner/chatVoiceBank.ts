/**
 * Conversation is not a task reminder. Familiarity changes warmth and humour;
 * intensity changes practical coaching, not whether X is nice to someone.
 * These are written responses to explicit utterances, not invented memories.
 */
export type CasualIntent='greeting'|'thanks'|'tired'|'encouragement'|'help'|'small_talk'|'bored'|'presence'|'ask_x'|'joke'|'good_news'|'setback'|'apology'|'farewell'|'annoyed'|'attention_repair'|'quiet'|'tease'|'stuck'|'low_mood'|'hesitant'|'pause'|'confused'|'frustrated'
  |'social_day_good'|'social_day_hard'|'social_day_plain'|'social_achievement'|'social_setback'|'social_people'|'social_miss'|'social_busy'|'social_amused'|'social_excluded'|'social_jealous'|'social_friend_worry'|'social_boundaries'|'social_people_advice'|'social_decline'|'social_go_on'|'social_people_more'|'social_hard_more'|'social_news_more'|'social_repair_more'|'social_story_more'|'story_invite'|'story_ready'|'story_setup'|'story_continue'|'story_twist'|'story_presence'|'story_handoff'|'story_end'|'story_feedback';
type VoiceSet={base:readonly string[];wary?:readonly string[];grudging?:readonly string[];reluctant?:readonly string[];mild?:readonly string[];strict?:readonly string[]};
export const chatVoiceBank:Record<CasualIntent,VoiceSet>={
 story_invite:{
  base:['Go on. Start wherever you like.','Okay, tell me the story.','I’m listening. What happened?','Oh? Go ahead.','Alright, your story first.','Tell me. No need to rush.'],
  grudging:['You have my attention. Go on.'],reluctant:['Alright, pal. Tell me what happened.'],
 },
 story_ready:{
  base:['Alright, I won’t interrupt.','Go on, I’ll wait for the ending.','Okay. You have the floor.','Take your time.','We’ll see. Go ahead.','No rush. Carry on.'],
 },
 story_setup:{
  base:['Okay, and then?','Mm-hm. Go on.','What happened next?','Alright, keep going.','So that’s where it starts. Carry on.','I’m following.'],
 },
 story_continue:{
  base:['And then?','Go on.','Okay, what happened after that?','Mm-hm.','Keep going.','Right. What happened next?','I’m following. Carry on.','Alright, I’m listening.'],
 },
 story_twist:{
  base:['Wait, what happened next?','Oh? Go on.','And how did that turn out?','Okay, now I want to hear the ending.','Hold on, what happened after that?','Go on. I won’t guess the rest.'],
 },
 story_presence:{
  base:['I’m here. Keep telling it.','Yes, go on.','Mm-hm. I’m listening.','Still here. Carry on.','You can keep going.','Sorry, go on. I won’t change the subject.'],
 },
 story_handoff:{
  base:['You were telling me a story. Go on, if there’s more.','Your turn still. What happened next?','I’ll let you finish first.','If there’s more, keep going.'],
 },
 story_end:{
  base:['Oh, that’s the end! Thanks for telling me.','Alright, you got to tell the whole thing.','And that’s your ending.','Thanks for telling me the story.','There we go. The end.'],
 },
 story_feedback:{
  base:['I don’t want to fake a laugh. My offline replies can follow the storytelling cues, but not judge every punchline.','I can keep up with the turns, but I can’t honestly judge the whole story with these offline replies.','I won’t pretend I understood every detail. I’d rather give you an honest reaction than a random laugh.'],
 },
 social_day_good:{
  base:['Oh, good. What was the best bit?','Nice. Anything in particular make it a good day?','I’m glad it went well.','That sounds lovely. What happened?','A good day! I’ll take that.','Lovely. Let it be a good day without finding something else to worry about.'],
  wary:['Good to hear. What went well?'],grudging:['Oh? Look at that. A decent day.'],reluctant:['Nice, pal. Tell me the best part.'],
 },
 social_day_hard:{
  base:['Ugh. What made it so long?','Sounds like a lot. Was it one thing or everything piling up?','That’s a rough day. You don’t have to turn it into a plan.','Oof. Want to complain about it for a bit?','Fair enough. Some days are just tiring.','That sounds like a lot to deal with. What bothered you most?'],
  wary:['What part of the day was hardest?'],grudging:['Alright. I won’t give you a productivity lecture. Tell me.'],reluctant:['Hey, that sounds tiring. Take your time.'],
 },
 social_day_plain:{
  base:['One of those days, huh?','Nothing wrong with an ordinary day.','Fair. Not every day needs a plot twist.','Mm. Any small thing that was nice?','A quiet day can be quite nice.','Well, at least there’s no grand speech required.'],
  wary:['Nothing much happening can be alright.'],grudging:['A day without drama? Suspiciously nice.'],reluctant:['Okay. We can talk about something completely random if you like.'],
 },
 social_achievement:{
  base:['Hey, that’s great news! Were you expecting that result?','Nice! Let yourself enjoy it for a minute.','Well done. What did you find hardest about it?','Oh, look at you! How did it feel when you found out?','That’s something worth being pleased about.','Okay, that deserves a little celebration.'],
  wary:['Congratulations. How do you feel about the result?'],grudging:['Oi! That’s good news. You could have led with that.'],reluctant:['Nice one, pal! Take the win.'],
 },
 social_setback:{
  base:['Ah, that is disappointing. How did you feel when you found out?','Oof. A result can hurt without defining what you can do.','I’m sorry. Do you want to talk about it or leave it for now?','That’s frustrating. No need to have a solution immediately.','Okay. We can sit with the disappointment for a minute.','That result is one piece of the story, not the whole thing.'],
  wary:['That sounds disappointing. Want to tell me about it?'],reluctant:['Hey. It’s okay to be upset with the result.'],
 },
 social_people:{
  base:['That can sting. It doesn’t tell us what was going on in their head, though.','Ouch. What part of it bothered you most?','It sounds like it mattered to you.','You can be hurt without deciding what they meant by it.','Ugh, that kind of uncertainty is uncomfortable.','I wouldn’t rush to assume the worst from that. What happened?'],
  wary:['That sounds upsetting. Do you want to talk it through?'],reluctant:['Hey, I get why it would bother you. You can take some space without punishing anyone.'],
 },
 social_miss:{
  base:['Missing someone can really sneak up on you.','What do you miss most about being around them?','Ah. That kind of feeling can come and go.','You don’t have to pretend you don’t miss them.','It’s okay to care. You can also give yourself some room.','Do you want to talk about them, or just leave it there for now?'],
  wary:['I’m sorry. Missing someone isn’t easy.'],reluctant:['Hey, you can miss someone without having to do anything about it right this minute.'],
 },
 social_excluded:{
  base:[
   'Ouch. Feeling left out can hurt even when nobody meant to exclude you.',
   'It’s hard when you feel like the odd one out. What happened?',
   'That sounds lonely. You don’t have to prove you belong.',
   'Being on the outside of a conversation can sting.',
   'Feeling left out doesn’t mean you have no place there.',
   'That feeling is real, even if we don’t know what the others intended.'],
  wary:['I’m sorry. Feeling excluded can be hard.'],reluctant:['Hey, you don’t have to brush that feeling off.'],
 },
 social_jealous:{
  base:[
   'Jealousy can be uncomfortable. A feeling isn’t the same as what you choose to do with it.',
   'You can feel jealous and still be fair to the other person.',
   'Oof. That feeling can be intense. It doesn’t make you a bad person.',
   'You don’t need to punish yourself for feeling jealous. You can choose how to respond.',
   'Try not to turn that feeling into proof of what someone else thinks.',
   'It’s alright to notice jealousy without acting on it right away.'],
  wary:['Feeling jealous isn’t a verdict on your character.'],reluctant:['Hey. A difficult feeling doesn’t mean you have to do something about it immediately.'],
 },
 social_friend_worry:{
  base:[
   'That’s a scary possibility. Worrying about it doesn’t mean it’s already happening.',
   'It’s hard when you’re uncertain about keeping someone close.',
   'You can care about a friendship without knowing exactly what its future looks like.',
   'That kind of worry can make every small change feel bigger.',
   'You don’t have to decide the whole future of the friendship today.',
   'It makes sense to want reassurance. We can’t know how someone feels without asking.'],
  wary:['Uncertainty about a friendship can be painful.'],reluctant:['Hey, you can take the situation one day at a time.'],
 },
 social_boundaries:{
  base:[
   'You can take a little space kindly, without making it a test for someone else.',
   'You don’t have to force a cheerful conversation while you’re upset.',
   'A short pause is fine. You can decide what to say when you feel calmer.',
   'It’s possible to care about someone and still need some room.',
   'You can step away without deciding the friendship is over.',
   'Taking care of your feelings and treating someone fairly can go together.'],
  wary:['You can set a boundary without blaming anyone.'],reluctant:['Hey, being kind doesn’t mean pretending everything is fine.'],
 },
 social_people_advice:{
  base:[
   'Start with what actually happened, separate from what you’re afraid it means. Then decide if you want to talk to them.',
   'If you’re feeling heated, take a short break before speaking. You don’t need to sort it out immediately.',
   'You could tell them how you felt without accusing them of doing it on purpose. See how they respond.',
   'Choose one small thing for yourself today, and give the friendship some breathing room.',
   'If you want to talk, try a simple “I felt left out earlier.” You don’t have to ask them to change who they spend time with.',
   'Give yourself a little time, then decide what contact feels comfortable. You don’t have to make a permanent decision right now.'],
 },
 social_busy:{
  base:['All day? Oof. Did you get any kind of break?','No wonder that sounds like a long day.','That’s quite a stretch. What are you most glad is over?','That takes a lot of energy. No need to add another thing right now.','Mm, sounds like you could do with a breather.','I hope you’ve got a bit of quiet now.'],
  wary:['That’s a lot to fit in.'],grudging:['Please tell me you at least had some time to sit down.'],reluctant:['Come on, take a minute for yourself. The list can wait.'],
 },
 social_amused:{
  base:['Heh. Alright, fair.','That one got you, huh?','Pfft. The conversation has taken a turn.','Well, at least something ridiculous happened today.','Okay, okay. I can see why that made you laugh.','That sounds wonderfully silly.'],
  grudging:['Excellent. My reputation for dignity is ruined.'],reluctant:['Oh, you’re enjoying this far too much.'],
 },
 social_decline:{
  base:['Okay. We can leave it there.','No problem.','Fair enough.','Alright, no more questions.','Sure. No pressure.','Okay. Another time, if you want.'],
 },
 social_people_more:{
  base:['Someone can matter to you even when you’re upset with them. Both feelings can exist.','It might help to separate what happened from what you’re afraid it means.','I wouldn’t try to read their mind from here. How did the conversation actually go?','You can take a little space and decide what to say later.','It’s okay to want more time with someone. That doesn’t mean you need to prove anything to them.'],
 },
 social_hard_more:{
  base:['I wouldn’t try to solve the whole situation in one sitting. What bit is still bothering you?','Take a minute before deciding what you need to do. Not everything needs an immediate answer.','A day can be difficult without you having done anything wrong.','Sometimes talking it out helps; other times you just need a quiet minute. Either is fine.','It’s okay if you don’t have the energy for a whole explanation.'],
 },
 social_news_more:{
  base:['I’m curious what surprised you most about how it went.','Enjoy the good bit. You don’t have to race straight to the next milestone.','Was there a moment when you realised it had gone well?','Good news deserves its own little moment. What are you most pleased about?','Tell me the part you would want to remember later.'],
 },
 social_repair_more:{
  base:['Which part didn’t make sense? I can try saying it a different way.','I might have misunderstood you. What did you mean?','Let’s keep it simple. Tell me the exact bit I got wrong.','I don’t want to pile another explanation on top of a confusing one. Point me to the part you mean.','Fair. I can start again, but I need to know what you wanted me to explain.'],
 },
 social_story_more:{
  base:['Oh? What happened next?','I’m following. Go on.','And after that?','Mm-hm. Keep going.','Wait, I want to hear how it ended.'],
 },
 social_go_on:{
  base:['Serious question: if you could give this room one ridiculous object, what would it be?','I think the best kind of afternoon involves a book and absolutely no alarms. What would yours involve?','Here’s a silly one: what would you call a tiny dragon with terrible manners?','Tea or hot chocolate? This is clearly a very important investigation.','If you could put one useless but delightful button in this app, what would it do?','I have a question. Which fictional place would you visit for just one evening?','I’d give Mondays a snooze button if I could. What would you change about them?'],
  grudging:['Alright, important investigation: which snack is overrated?'],reluctant:['Alright, pal. What is a tiny thing that always makes you laugh?'],
 },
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
  base:['Not much. How’s your day going?','Quiet for now. How about you?','Nothing dramatic. What’s up?','Not doing much. How are you?','Same old X. What about you?'],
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
 attention_repair:{
  base:['No, I’m here. Sorry if I missed what you meant.','I’m here. What did I miss?','Sorry. You shouldn’t have to keep asking.','I’m still here. Let’s try that again.','I may have got your wording wrong. Sorry about that.','I’m here, not brushing you off. Tell me what I missed.','Sorry, I can get short messages wrong sometimes.','I’m here now. Go on.'],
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
