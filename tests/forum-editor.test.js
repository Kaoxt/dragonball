import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as DragonForumFormat from '../public/forum/format.js';
const {render, plainMentions} = DragonForumFormat;
test('production image policy permits local upload decoding and attachment previews only as images',()=>{
 const headers=fs.readFileSync(new URL('../public/_headers',import.meta.url),'utf8');
 const policy=headers.match(/^\s*Content-Security-Policy:\s*(.+)$/m)[1];
 const directives=Object.fromEntries(policy.split(';').map(value=>value.trim().split(/\s+/)).map(([name,...sources])=>[name,sources]));
 for(const scheme of ['blob:','data:']){
  assert.ok(directives['img-src'].includes(scheme),`${scheme} images must be usable by the upload compressor and previews`);
  for(const directive of ['script-src','frame-src','connect-src','default-src'])assert.ok(!directives[directive].includes(scheme),`${scheme} must stay restricted to images`);
 }
 assert.deepEqual(directives['object-src'],["'none'"]);
});
test('formatting supports toolbar syntax and keeps code literal',()=>{
 const html=render('**bold** *italic* ++underline++\n> quote\n- first\n- second\n1. numbered\n`**literal**`\n```\n<script>\n```');
 for(const expected of ['<strong>bold</strong>','<em>italic</em>','<u>underline</u>','<blockquote>quote</blockquote>','<ul><li>first</li><li>second</li></ul>','<ol><li>numbered</li></ol>','<code>**literal**</code>','&lt;script&gt;'])assert.ok(html.includes(expected),expected);
});
test('HTML and link attributes are escaped and dangerous schemes stay text',()=>{
 const html=render('<img src=x onerror=alert(1)>\n[x](javascript:alert(1))\n[x](https://example.com/"onclick="alert)');
 assert.ok(!html.includes('<img'));assert.ok(!html.includes('href="javascript:'));assert.ok(!html.includes('"onclick="'));assert.ok(html.includes('rel="noopener noreferrer nofollow"'));
 assert.ok(render('[ok](https://example.com)').includes('href="https://example.com/"'));
});

const memberId = '12345678-1234-1234-abcd-1234567890ab';
const token = name => '@[' + name.replace(/[\\[\]]/g, '\\$&') + '](member:' + memberId + ')';

function mockEditor(value='') {
  const element = () => Object.assign(new EventTarget(), {
    children: [], dataset: {}, append(...nodes) { this.children.push(...nodes); },
    replaceChildren() { this.children = []; }, before() {}, prepend() {}, closest() {},
    setAttribute() {}, removeAttribute() {}, getAttribute() {},
  });
  const input = element(), document = { createElement: element };
  Object.assign(input, {
    value, name:'body', maxLength:10000, form:element(), focus() { document.activeElement = input; },
    setRangeText(text,start,end) {
      this.value = this.value.slice(0,start) + text + this.value.slice(end);
      this.selectionStart = this.selectionEnd = start + text.length;
    },
  });
  input.form.querySelector = () => null;
  let picker, lookup, finish;
  input.after = node => { picker = node; };
  const queries = [];
  const window = { DragonForumFormat, DragonForum: { api({q}) {
    queries.push(q);
    return new Promise(resolve => { finish = resolve; });
  } } };
  vm.runInNewContext(fs.readFileSync(new URL('../public/forum/editor.js',import.meta.url),'utf8'), {
    document, window, Event, setTimeout(fn) { lookup = fn; }, clearTimeout() { lookup = null; },
  });
  window.DragonForumEditor.attach({querySelectorAll: () => [input]});
  document.activeElement = input;
  const type = (value, caret = value.length) => {
    input.value = value;
    input.selectionStart = input.selectionEnd = caret;
    input.dispatchEvent(new Event('input'));
  };
  const submit = () => {
    const formData = new Map();
    input.form.dispatchEvent(Object.assign(new Event('formdata'), {formData}));
    return formData.get('body');
  };
  return {input,picker,queries,type,submit,get lookup() { return lookup; },finish: result => finish(result)};
}

test('member autocomplete searches only the active handle and discards late results after punctuation', async () => {
  const editor = mockEditor();
  const {type,queries,picker,finish} = editor;
  type('Hey @Kaoxt');
  const result = editor.lookup();
  assert.deepEqual(queries, ['Kaoxt']);
  type('Hey @Kaoxt, hello!');
  finish({ members: [{member_id: memberId, author:'Kaoxt'}] });
  await result;
  assert.equal(picker.hidden,true);
  assert.equal(editor.lookup,null);
  for (const text of ['@Kaoxt ', '@Kaoxt please', 'email@Kaoxt', '> @Kaoxt', '`@Kaoxt', 'https://example.com/?@Kaoxt', token('Jamie Lee')]) {
    type(text);
    assert.equal(editor.lookup,null,text);
  }
  type('@Kaoxt',3);
  assert.equal(editor.lookup,null);
});

test('selected tags keep their account ID through surrounding edits without exposing it in the draft', async () => {
  const editor = mockEditor();
  const {input,type,submit} = editor;
  type('Hello @Jam');
  const result = editor.lookup();
  editor.finish({members:[{member_id:memberId,author:'Jamie Lee'}]});
  await result;
  input.dispatchEvent(Object.assign(new Event('keydown'), {key:'Enter'}));
  assert.equal(input.value,'Hello @Jamie Lee ');
  type('Hello @Jamie Lee today');
  type('Say hello @Jamie Lee today',9);
  const stored = 'Say hello ' + token('Jamie Lee') + ' today';
  assert.equal(submit(),stored);
  const reopened = mockEditor(stored);
  assert.equal(reopened.input.value,'Say hello @Jamie Lee today');
  assert.equal(reopened.submit(),stored);
  reopened.type(reopened.input.value,'Say hello @Jamie'.length);
  assert.equal(reopened.lookup,null,'a selected name must not reopen autocomplete');
  reopened.type('Say hello **@Jamie Lee** today',10);
  assert.equal(reopened.submit(),'Say hello **' + token('Jamie Lee') + '** today');
  reopened.type('Say hello @Jamie Lee2 today',21);
  assert.equal(reopened.submit(),'Say hello @Jamie Lee2 today');
  type('Say hello @Other today');
  assert.equal(submit(),'Say hello @Other today');
  const multiple = token('Tom ` T') + ' ' + token('Jamie Lee');
  assert.equal(mockEditor(multiple).submit(),multiple);
});

test('selected mentions render a clean label and a canonical internal member link', () => {
  const html = render('Hello ' + token('Jamie Lee') + '!');
  assert.ok(html.includes('<a class="forum-mention" href="/forums/#member/' + memberId + '">@Jamie Lee</a>'));
  assert.ok(!html.includes('](member:'));
  assert.ok(render(token('Jamie').replace(memberId, memberId.toUpperCase())).includes('#member/' + memberId));
  assert.equal(plainMentions('Hi ' + token('Jamie Lee')), 'Hi @Jamie Lee');
});

test('mention labels escape HTML and preserve literal formatting, brackets and backslashes', () => {
  const name = 'A [Team] \\ *name* `code` <img src=x> "Q"';
  const html = render(token(name));
  assert.ok(html.includes('@A [Team] \\ *name* `code` &lt;img src=x&gt; &quot;Q&quot;</a>'));
  assert.ok(!html.includes('<img'));
  assert.ok(!html.includes('<em>'));
  assert.ok(!html.includes('<code>'));
  assert.equal(plainMentions(token(name)), '@' + name);
});

test('invalid mention IDs and escaped literal tokens cannot become profile links', () => {
  for (const id of ['not-a-member', memberId + '" onclick="alert(1)', '../admin', 'javascript:alert(1)']) {
    const html = render('@[<b>name</b>](member:' + id + ')');
    assert.ok(!html.includes('class="forum-mention"'));
    assert.ok(!html.includes('<b>'));
  }
  assert.ok(!render('\\' + token('Jamie')).includes('class="forum-mention"'));
  assert.ok(render('\\\\' + token('Jamie')).includes('class="forum-mention"'));
});

test('mentions in code stay literal while quoted member labels remain readable', () => {
  for (const text of ['`' + token('Jamie') + '`', '```\n' + token('Jamie') + '\n```']) {
    const html = render(text);
    assert.ok(html.includes('<code>'));
    assert.ok(html.includes('](member:' + memberId + ')'));
    assert.ok(!html.includes('class="forum-mention"'));
  }
  const quote = render('> ' + token('Jamie Lee'));
  assert.ok(quote.includes('<blockquote>'));
  assert.ok(quote.includes('>@Jamie Lee</a>'));
});

test('language, tilde and indented fences keep mentions literal until the matching close', () => {
  for (const [open, close] of [['```js', '```'], ['~~~text', '~~~'], ['  ```', '  ```'], ['````', '````']]) {
    const html = render(open + '\n' + token('Jamie') + '\n' + close + '\n' + token('After code'));
    assert.ok(html.includes('<pre><code>' + token('Jamie') + '</code></pre>'));
    assert.equal((html.match(/class="forum-mention"/g) || []).length, 1);
    assert.ok(html.includes('>@After code</a>'));
  }
});

test('matching inline backtick runs can span lines without rendering mentions as links', () => {
  const html = render('Before ``first ` tick\n' + token('Jamie') + '`` after ' + token('Visible'));
  assert.ok(html.includes('<code>first ` tick\n' + token('Jamie') + '</code>'));
  assert.equal((html.match(/class="forum-mention"/g) || []).length, 1);
  assert.ok(html.includes('>@Visible</a>'));
});

test('encoded mention labels obey the same 160-character limit as the server', () => {
  const accepted = '@[' + '\\]'.repeat(80) + '](member:' + memberId + ')';
  const tooLong = '@[' + '\\]'.repeat(81) + '](member:' + memberId + ')';
  assert.ok(render(accepted).includes('class="forum-mention"'));
  assert.ok(!render(tooLong).includes('class="forum-mention"'));
  assert.equal(plainMentions(tooLong), tooLong);
});


test('a quoted author and message share one box, with the reply outside', () => {
  const html = render('> Kurt wrote:\n> Glad you like it!\n\nTest');
  assert.equal(html, '<blockquote>Kurt wrote:<br>Glad you like it!</blockquote><br><div>Test</div>');
});

test('quoted links in existing posts and new posts open the same reply', () => {
  for (const path of ['/forums/#topic/8?reply=3','/forums/topic/8?reply=3']) {
    assert.ok(render('> [Jamie wrote:]('+path+')').includes('<a href="/forums/topic/8?reply=3">Jamie wrote:</a>'));
  }
});

test('quoted paragraphs stay together while separate quotations stay separate', () => {
  const html = render('> First paragraph\n>\n> Second paragraph\n\nReply\n\n> Another quotation');
  assert.equal((html.match(/<blockquote>/g) || []).length, 2);
  assert.ok(html.includes('<blockquote>First paragraph<br><br>Second paragraph</blockquote>'));
  assert.ok(html.includes('<div>Reply</div>'));
});

test('multiline quotes preserve safe inline formatting and escaped HTML', () => {
  const html = render('> **Kurt wrote:**\n> <script>alert(1)</script>\n> [link](https://example.com)');
  assert.equal((html.match(/<blockquote>/g) || []).length, 1);
  assert.ok(html.includes('<strong>Kurt wrote:</strong><br>&lt;script&gt;'));
  assert.ok(html.includes('href="https://example.com/"'));
  assert.ok(!html.includes('<script>'));
});

test('uploaded images render inline with escaped captions and safe local URLs', () => {
  const path = '/api/forum/images/12345678-1234-4234-abcd-1234567890ab';
  const html = render('Before\n![Deck <img onerror="bad">](' + path + ')\nAfter');
  assert.ok(html.includes('class="forum-post-image"'));
  assert.ok(html.includes('src="' + path + '"'));
  assert.ok(html.includes('alt="Deck &lt;img onerror=&quot;bad&quot;&gt;"'));
  assert.ok(html.includes('<div>After</div>'));
  assert.equal((html.match(/<img /g) || []).length, 1);
});

test('image syntax stays literal in code, when escaped, or with untrusted URLs', () => {
  const image = '![Image](/api/forum/images/12345678-1234-4234-abcd-1234567890ab)';
  for (const value of ['`' + image + '`', '```\n' + image + '\n```', '\\' + image,
    '![x](javascript:alert(1))', '![x](data:image/svg+xml,test)', '![x](https://example.com/image.jpg)',
    '![x](/api/forum/images/../../admin)', '![x](/api/forum/images/12345678-1234-4234-abcd-1234567890ab?x="bad")']) {
    assert.ok(!render(value).includes('<img '), value);
  }
});
