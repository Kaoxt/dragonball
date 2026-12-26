import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as DragonForumFormat from '../public/forum/format.js';
import { notificationLink } from '../public/forum/notification-links.js';
import vm from 'node:vm';

test('both inboxes label quote and tag alerts and preserve older notifications',()=>{
 const link=(reason,followedForum)=>notificationLink({id:3,actor:{author:'Kai & Jo'},topicTitle:'Deck <ideas>',url:'/forums/topic/2?reply=7',reason,followedForum},DragonForumFormat.esc);
 assert.equal(link('quote','General'),'<a data-notification="3" href="/forums/topic/2?reply=7">Kai &amp; Jo quoted you in <strong>Deck &lt;ideas&gt;</strong></a>');
 assert.match(link('mention','General'),/tagged you in/);
 assert.match(link(null,'General'),/started a new topic in General/);
 assert.match(link(),/mentioned or quoted you in/);
});

const sections=[{id:2,name:'TCG & Games'},{id:1,name:'Community'}];
const categories=[{id:1,name:'Gameplay',section_id:2,topic_count:2,reply_count:3},{id:2,name:'Introductions',section_id:1,topic_count:0,reply_count:0}];
async function render(hash,data={},admin=false){
 const handlers={},requests=[],nodes=new Map();
 const node=()=>({textContent:'',addEventListener(){},setAttribute(){},removeAttribute(){},querySelector(){return null;},querySelectorAll(){return [];},classList:{toggle(){}}});
 const root={...node(),dataset:{},innerHTML:'',closest:()=>({classList:{toggle(){}}}),addEventListener:(type,fn)=>handlers[type]=fn,insertAdjacentHTML(position,html){this.innerHTML+=html;}};
 const document={getElementById(id){if(id==='forum-content')return root;if(['forum-search-dialog','manage-topic-toggle','jump-to-reply','reply-form','moderate-topic','posting-settings','post-news'].includes(id))return null;if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);},querySelectorAll:()=>[],addEventListener(){}};
 const location=new URL('https://dragonballocg.com/'+(admin?'forums/admin/':'forums/')+'?design=v2'+hash);
 const move=(_state,_unused,url)=>{location.href=url.href;};
 const context=vm.createContext({history:{pushState:move,replaceState:move},window:{DragonForumFormat,addEventListener(){},DragonIssueMedia:{avatar:()=>''}},document,location,URL,URLSearchParams});
 vm.runInContext(fs.readFileSync(new URL('../public/forum/common.js',import.meta.url),'utf8'),context);
 context.window.DragonForum.api=async q=>{requests.push(q);return {sections,categories,topics:[],stats:{members:0,topics:0,replies:0,posts:0},members:[],...data};};
 vm.runInContext(fs.readFileSync(new URL(`../public/forum/${admin?'admin':'forum'}.js`,import.meta.url),'utf8'),context);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(document.getElementById('forum-error').textContent,'');
 return {html:root.innerHTML,handlers,requests,location};
}
const breadcrumb=html=>html.match(/<nav class="forum-breadcrumbs"[^>]*>(.*?)<\/nav>/s)[1];
test('topic headers show sorting at any size and a second pager only above 25 topics',async()=>{
 const topic={id:9,title:'A discussion',member_id:'alice',author:'Alice',created_at:'2026-12-21',unread:1};
 const data={authenticated:true,canPost:true,postingOpen:true,page:1,pageSize:25,topics:[topic]};
 const small=await render('#list?category=1',{...data,total:25,totalPages:1});
 assert.match(small.html,/Start New Topic[\s\S]*Mark forum as read[\s\S]*Sort By[\s\S]*forum-unread[\s\S]*A discussion/);
 assert.doesNotMatch(small.html,/forum-pagination/);
 assert.deepEqual([...small.html.matchAll(/data-sort="(\w+)"/g)].map(m=>m[1]),['updated','title','start','views','helpful','replies','custom']);
 assert.match(small.html,/data-sort="updated" aria-pressed="true"/);
 const large=await render('#list?category=1&q=game&sort=start&page=2',{...data,total:26,totalPages:2,page:2});
 assert.equal(large.html.match(/class="forum-pagination"/g).length,2);
 assert.match(large.html,/forum-topic-toolbar[\s\S]*#list\?category=1&amp;q=game&amp;sort=start&amp;page=1[\s\S]*Page 2 of 2[\s\S]*Mark forum as read/);
 assert.match(large.html,/data-sort="start" aria-pressed="true"/);
 assert.equal(large.requests[0].sort,'start');
 const empty=await render('#list?category=1&filter=unread&lastReply=7',{...data,total:0,totalPages:1,topics:[]});
 assert.match(empty.html,/data-sort="custom" aria-pressed="true"/);
 assert.match(empty.html,/No topics match these filters.*#list\?category=1&amp;sort=updated.*Clear filters/);
 assert.doesNotMatch(empty.html,/forum-pagination/);
});
test('guests can sort a forum and follow a sign-in link for marking it read',async()=>{
 const {html}=await render('#list?category=1',{totalPages:1,page:1});
 assert.match(html,/<a class="forum-mark-read" href="\/account\/\?next=[^"]*%23list%3Fcategory%3D1"/);
 assert.doesNotMatch(html,/<button[^>]*class="forum-mark-read"/);
 assert.match(html,/<summary>Sort By<\/summary>/);
});

test('forum index groups forums by section order and escapes heading content',async()=>{
 const {html}=await render('');
 const groups=html.match(/<section class="issue-results forum-group".*?<\/section>/gs);
 assert.equal(groups.length,2);
 assert.match(groups[0],/TCG &amp; Games/);assert.match(groups[0],/Gameplay/);assert.doesNotMatch(groups[0],/Introductions/);
 assert.match(groups[1],/Introductions/);assert.doesNotMatch(groups[1],/Gameplay/);
 assert.match(html,/href="#section\/2"/);
});
test('NEW appears beside only active forum names, including activity in a subforum',async()=>{
 const child={id:3,parent_id:2,name:'Game reports',has_new:1,section_id:1};
 const data={categories:[...categories,child]};
 const index=await render('',data);
 const tag='<span class="latest-new">New</span>';
 assert.equal(index.html.split(tag).length-1,1);
 assert.ok(index.html.includes('Introductions&nbsp;'+tag));
 const parent=await render('#list?category=2',data);
 assert.ok(parent.html.includes('Game reports&nbsp;'+tag));
 const section=await render('#section/2',{section:sections[0],categories:[{...categories[0],has_new:1}]});
 assert.ok(section.html.includes('Gameplay&nbsp;'+tag));
});
test('section, forum and topic breadcrumbs resolve current parent names and stable links',async()=>{
 const section=await render('#section/2',{section:sections[0],categories:[categories[0]]});
 assert.equal(section.requests[0].view,'section');assert.equal(section.requests[0].id,'2');
 assert.match(breadcrumb(section.html),/href="\/forums\/".*Home.*aria-current="page">TCG &amp; Games/);
 const forum=await render('#list?category=1');
 assert.match(breadcrumb(forum.html),/href="\/forums\/#section\/2">TCG &amp; Games.*aria-current="page">Gameplay/);
 const topic={id:8,title:'A topic <title>',category_id:1,category_name:'Gameplay',member_id:'member',body:'A post',created_at:'2026-11-02',reply_count:0};
 const detail=await render('#topic/8',{topic,replies:[]});
 assert.match(breadcrumb(detail.html),/Home.*href="\/forums\/#section\/2">TCG &amp; Games.*href="\/forums\/#list\?category=1">Gameplay.*aria-current="page">A topic &lt;title&gt;/);
 assert.equal((breadcrumb(detail.html).match(/aria-hidden="true">&gt;<\/span>/g)||[]).length,3);
 const moved=await render('#topic/8',{topic,replies:[],categories:[{...categories[0],section_id:1},categories[1]]});
 assert.match(breadcrumb(moved.html),/href="\/forums\/#section\/1">Community/);
 assert.doesNotMatch(breadcrumb(moved.html),/TCG/);
});
test('subforums appear above Start New Topic and include their parent in breadcrumbs',async()=>{
 const parent={id:6,name:'Feedback and Suggestions',section_id:1};
 const child={id:13,name:'Game Bugs and Issues',description:'Test <steps>',section_id:1,parent_id:6};
 const data={categories:[...categories,parent,child],authenticated:true,canPost:true,postingOpen:true};
 const index=await render('',data);
 assert.doesNotMatch(index.html,/Game Bugs and Issues/);
 const feedback=await render('#list?category=6',data);
 assert.match(feedback.html,/aria-label="Subforums"[\s\S]*href="#list\?category=13"[\s\S]*Game Bugs and Issues[\s\S]*Test &lt;steps&gt;[\s\S]*Start New Topic/);
 const bugs=await render('#list?category=13',data);
 assert.doesNotMatch(bugs.html,/aria-label="Subforums"/);
 assert.match(breadcrumb(bugs.html),/href="\/forums\/#list\?category=6">Feedback and Suggestions.*aria-current="page">Game Bugs and Issues/);
 const topic={id:8,title:'Timer stalls',category_id:13,member_id:'member',body:'Steps to reproduce',created_at:'2026-12-23'};
 const detail=await render('#topic/8',{...data,topic,replies:[]});
 assert.match(breadcrumb(detail.html),/Feedback and Suggestions.*href="\/forums\/#list\?category=13">Game Bugs and Issues.*Timer stalls/);
 const admin=await render('#categories',data,true);
 assert.match(admin.html,/Subforum of Feedback and Suggestions/);
});
test('breadcrumb navigation retains design selection and respects modified clicks',async()=>{
 const result=await render('#list?category=1');
 let prevented=false;
 const event={button:0,target:{closest:()=>({href:'https://dragonballocg.com/forums/',target:'',hasAttribute:()=>false})},preventDefault(){prevented=true;}};
 result.handlers.click(event);assert.equal(prevented,true);assert.equal(result.location.hash,'');assert.equal(result.location.search,'?design=v2');
 prevented=false;result.handlers.click({...event,ctrlKey:true});assert.equal(prevented,false);
});
test('admin exposes section creation, section editing, and forum assignment without losing old routes',async()=>{
 const sectionsPage=await render('#sections',{},true);
 assert.match(sectionsPage.html,/data-section="2"/);assert.match(sectionsPage.html,/>Add section<\/button>/);
 const forumsPage=await render('#categories',{},true);
 assert.match(forumsPage.html,/href="#sections"/);assert.match(forumsPage.html,/name="sectionId"/);
 assert.match(forumsPage.html,/<option value="2" selected>TCG &amp; Games/);assert.match(forumsPage.html,/>Save forum<\/button>/);
});

test('the Edited note only appears on posts with a visible edit',async()=>{
 const post={id:1,title:'An edited topic',category_id:1,body:'Read this',created_at:'2026-12-21',edited_at:'2026-12-22'};
 const detail=async edit_hidden=>(await render('#topic/1',{topic:{...post,edit_hidden},replies:[{...post,edit_hidden}]})).html;
 assert.equal(((await detail(0)).match(/class="forum-edited-note"/g)||[]).length,2);
 assert.doesNotMatch(await detail(1),/forum-edited-note/);
});
test('mobile post dates omit only the current year and preserve full timestamps', async () => {
 const year=new Date().getFullYear();
 const topic={id:5,member_id:'one',author:'One',title:'Dates',category_id:1,body:'Topic'};
 for(const y of [year,year-1]){
   const date=new Date(y,11,2,12);
   const detail=await render('#topic/5',{topic:{...topic,created_at:date.toISOString()},replies:[]});
   const short=date.toLocaleDateString(undefined,y===year?{month:'short',day:'numeric'}:{month:'short',day:'numeric',year:'numeric'});
   const postDate=detail.html.match(/<span class="forum-post-date">(.*?)<\/time>/)[1];
   assert.ok(postDate.includes(`<span class="mobile-topic-only">${short}</span>`));
   assert.ok(postDate.includes(`datetime="${date.toISOString()}"`));
   assert.match(postDate,/class="topic-full-date">Posted /);
 }
});
test('posts show staff badges only while profiles show every member group', async () => {
 const topic={id:5,member_id:'one',author:'One',member_group:'Administrator',title:'Roles',category_id:1,created_at:'2026-11-02',body:'Topic'};
 const reply={id:7,member_id:'two',author:'Two',member_group:'Member',created_at:'2026-11-03',body:'Reply'};
 const moderator={...reply,id:8,member_id:'three',author:'Three',member_group:'Moderator'};
 const detail=await render('#topic/5',{topic,replies:[reply,moderator]});
 const badges=[...detail.html.matchAll(/<aside class="forum-post-author">([\s\S]*?)<\/aside>/g)];
 assert.equal(badges.length,3);
 for (const [index,member] of [topic,reply,moderator].entries()) {
   const asset=member.member_group.toLowerCase()+'.webp';
   const image=fs.readFileSync(new URL('../public/assets/news/forum-badges/'+asset,import.meta.url));
   assert.equal(image.toString('ascii',12,16),'VP8L');
   const width=1+(image.readUInt16LE(21)&0x3fff);
   const height=1+((image.readUInt32LE(21)>>>14)&0x3fff);
   assert.equal(height,138);
   const profile=await render('#member/'+member.member_id,{member,isAdmin:true});
   const badge=profile.html.match(/<img class="forum-role-badge"[^>]+>/)[0];
   assert.ok(badge.includes('/assets/news/forum-badges/'+asset));
   assert.ok(badge.includes(`alt="${member.member_group}" width="${width}" height="${height}"`));
   const sidebar=badges[index][1];
   assert.match(sidebar,/forum-author-stats/);
   if(member.member_group==='Member')assert.doesNotMatch(sidebar,/forum-role-badge/);
   else assert.ok(sidebar.indexOf(badge)>sidebar.indexOf('forum-author-stats'));
   assert.doesNotMatch(profile.html,/<dt>Member group<\/dt>/);
 }
});

test('Message List renders escaped previews and keeps folder, search and filters on links',async()=>{
 const message={member_id:'peer',author:'Kai & Jo',created_at:'2026-12-24',id:18,unread:2,
   first_body:'**League finals**\nSecond line',body:'> Quoted text\n\nNext <round> & final',reply_count:3};
 const source=fs.readFileSync(new URL('../public/forum/messenger.js',import.meta.url),'utf8');
 const context=vm.createContext({window:{DragonForumFormat,DragonIssueMedia:{avatar:()=>''},
   DragonForum:{esc:DragonForumFormat.esc,date:value=>value}},URLSearchParams});
 vm.runInContext(source.replace('export async function renderMessenger','async function renderMessenger'),context);
 const options={sort:'replies',filter:'unread',scope:'messages',q:'Next <round> & final'};
 const renderList=conversations=>context.inbox({conversations,hasMore:true},'new',2,options);
 const html=renderList([message]);
 assert.match(html,/<strong>League finals<\/strong>/);
 assert.match(html,/Next &lt;round&gt; &amp; final/);
 assert.doesNotMatch(html,/Quoted text|Second line|<round>/);
 assert.match(html,/You and Kai &amp; Jo/);
 assert.match(html,/aria-label="3 replies"/);
 assert.match(html,/aria-label="Select conversation with Kai &amp; Jo"/);
 const links=[...html.matchAll(/href="#messages\?([^"]*)"/g)].map(([,query])=>
   Object.fromEntries(new URLSearchParams(query.replaceAll('&amp;','&'))));
 assert.deepEqual(links,[{member:'peer',folder:'new',page:'2',...options},
   {folder:'new',...options},{folder:'new',page:'3',...options}]);
 assert.match(renderList([]),/No matching conversations.*#messages\?folder=new">Clear filters/);
});
