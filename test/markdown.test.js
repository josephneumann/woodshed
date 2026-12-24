import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const md = vm.runInNewContext(readFileSync(new URL('../tools/markdown.js', import.meta.url), 'utf8') + '\n;WoodshedMarkdown');

test('links to the app open in place, web links in a new tab, others are words', () => {
  assert.equal(md('[Scales](tools/scale-trainer.html)'), '<p><a href="scale-trainer.html">Scales</a></p>');
  assert.equal(md('[Test it](metronome.html?due=tempo:84)'), '<p><a href="metronome.html?due=tempo:84">Test it</a></p>');
  assert.match(md('See https://example.com/a.'), /<a href="https:\/\/example.com\/a" target="_blank" rel="noopener">https:\/\/example.com\/a<\/a>\.<\/p>/);
  assert.equal(md('[x](javascript:alert(1))').includes('<a'), false);
});

test('nothing in an answer becomes markup of its own', () => {
  assert.equal(md('<img src=x onerror=alert(1)>'), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
  assert.equal(md('[a](https://x.y/"onmouseover="z)').includes('"onmouseover'), false);
});

test('quotes, lists, headings and a half-written code block', () => {
  assert.equal(md('> Slow first.\n> Then fast.'), '<blockquote>Slow first.<br>Then fast.</blockquote>');
  assert.equal(md('## Today\n- **One**\n- Two'), '<p class="md-head">Today</p><ul><li><strong>One</strong></li><li>Two</li></ul>');
  assert.equal(md('Tab:\n```\ne|--5--'), '<p>Tab:</p><pre>e|--5--</pre>');
});

test('underscores make emphasis around words, never inside a name', () => {
  assert.equal(md('_slow_ is fast'), '<p><em>slow</em> is fast</p>');
  assert.equal(md('open my_file_name'), '<p>open my_file_name</p>');
});
