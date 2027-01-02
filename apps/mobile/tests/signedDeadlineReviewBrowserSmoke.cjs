// The same exact deadline flow through the normal authenticated app route.
process.env.LIFEQUEST_QA_SIGNED_IN='1';
require('./deadlineReviewBrowserSmoke.cjs');
