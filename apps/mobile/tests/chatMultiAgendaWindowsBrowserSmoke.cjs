process.env.LIFEQUEST_QA_CHAT_TASK_WINDOWS='1';
if(process.env.LIFEQUEST_QA_SHOTS)process.env.LIFEQUEST_QA_SHOTS+='/chat-multi-agenda';
require('./multiAgendaBatchPlannerBrowserSmoke.cjs');
