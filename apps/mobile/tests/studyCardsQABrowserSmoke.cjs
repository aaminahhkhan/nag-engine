const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-study-qa-shots';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 try{
 const page=await ctx.newPage(),errors=[],network=[];
 page.on('pageerror',e=>errors.push(e.message));await ctx.route('https://lifequest-demo.invalid/**',route=>{network.push(route.request().url());return route.abort()});
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
 await page.goto(site+'?fixture=study-cards-qa');await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();
 await b('New card').tap();await b('Exam').tap();await f('Card name').fill('Native QA exam');await b('Save card').tap();await t('Native QA exam').waitFor();
 await b('Open syllabus').tap();await b('Add chapter').tap();await f('Chapter subject').fill('Testing');await f('Chapter title').fill('Regression');await b('Save chapter').tap();await t('Chapter saved.').waitFor();
 await b('Plan study: Regression').tap();await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();await t('0 studied · 30 planned · 0 min unplanned').waitFor();
 await page.screenshot({path:out+'/study-qa-chapter-'+w+'.png'});await b('Hide syllabus').tap();
 await b('Open revision practice').tap();await b('Add question').tap();await f('Revision question').fill('Regression QA question');await b('Multiple choice type').tap();
 for(const [letter,value] of [['A','WrongQA'],['B','CorrectQA'],['C','OtherQA'],['D','LastQA']])await f('Option '+letter).fill(value);
 await page.getByRole('radio',{name:'Correct option B',exact:true}).tap();await f('Revision explanation').fill('CorrectQA follows the recorded rule.');await b('Link question to Regression').tap();await b('Save question').tap();
 await t('1 due · 1 total').waitFor();await b('Review due cards').tap();assert.equal(await t('CorrectQA follows the recorded rule.').count(),0);await page.getByRole('radio',{name:/WrongQA/}).tap();await b('Check answer').tap();await t('Not quite.').waitFor();await t('Answer: CorrectQA').waitFor();await t('CorrectQA follows the recorded rule.').waitFor();
 await page.screenshot({path:out+'/study-qa-graded-'+w+'.png'});await b('Next question').tap();await t('0 of 1 correct').waitFor();await b('Log revision result').tap();await b('Revision result saved').waitFor();await b('Back to questions').tap();await t('0 due · 1 total').waitFor();
 await page.reload();await t('Native QA exam').waitFor();await b('Open syllabus').tap();await t('0 studied · 30 planned · 0 min unplanned').waitFor();await b('Hide syllabus').tap();await b('Open revision practice').tap();await t('0 due · 1 total').waitFor();await b('Close revision practice').tap();await t('Revision practice: 0 of 1 correct.').waitFor();await b('View recall details').tap();await t('Chose: WrongQA · Correct: CorrectQA').waitFor();await t('Explanation: CorrectQA follows the recorded rule.').waitFor();
 await page.getByText('Chose: WrongQA · Correct: CorrectQA',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/study-qa-history-'+w+'.png'});
 await b('Switch fictional study owner').tap();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();assert.equal(await t('Native QA exam').count(),0);
 await b('Switch fictional study owner').tap();await t('Native QA exam').waitFor();
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('Study QA '+w+'px: actual local card/chapter, date-only study, graded quiz/reload, owner isolation and zero network PASS');
 }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
