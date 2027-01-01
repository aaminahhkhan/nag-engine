const assert=require('node:assert/strict');
/** Enter the actual single-card detail rather than controlling hidden editors. */
async function cardSection(page,name){
 const tab=page.getByRole('tablist',{name:'Card sections',exact:true}).getByRole('tab',{name:'Card '+name.toLowerCase(),exact:true});
 if(!await tab.isVisible())return; // due-recall queue has its own focused routes
 if(await tab.getAttribute('aria-selected')!=='true')await tab.tap();
 assert.equal(await tab.getAttribute('aria-selected'),'true','Card section must be selected: '+name);
}
async function openProjectCard(page,title,{completed=false,section}={}){
 const detail=page.getByTestId('project-card-detail').filter({has:page.getByRole('heading',{name:title,exact:true})});
 if(await detail.isVisible()){if(section)await cardSection(page,section);return detail;}
 const library=page.getByTestId('project-card-library');
 if(!await library.isVisible()&&await page.getByRole('button',{name:'Show all cards',exact:true}).isVisible())await page.getByRole('button',{name:'Show all cards',exact:true}).tap();
 await library.waitFor();
 const filter=library.getByRole('radio',{name:completed?'Completed cards':'Current cards',exact:true});
 if(completed&&!await filter.isVisible()){const review=library.getByRole('button',{name:'Review and history filters',exact:true});if(await review.isVisible()&&await review.getAttribute('aria-expanded')!=='true')await review.tap();}
 if(await filter.getAttribute('aria-checked')!=='true')await filter.tap();
 const open=library.getByRole('button',{name:'Open card: '+title,exact:true});await open.tap();await detail.waitFor();
 assert.equal(await library.isVisible(),false);
 if(section)await cardSection(page,section);
 return detail;
}
module.exports={openProjectCard,cardSection};
