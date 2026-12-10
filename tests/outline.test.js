'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {headingOutline, chapterNumbers, imageInventory} = require('../src/core');

test('heading outline skips frontmatter, fences, indented code and inline code', () => {
  const text = '---\n# 不是标题\ntags: x\n---\n\n# 第一章\n\n```md\n## 围栏里的假标题\n```\n\n    ### 缩进代码也是假标题\n\n正文 `## 行内代码`。\n\n## 1.1 背景 [[笔记|别名]] ##\n\n### 1.1.1 CO<sub>2</sub>封存 [@key2020]\n';
  const rows = headingOutline(text);
  assert.deepEqual(rows.map(r => [r.level, r.text]), [
    [1, '第一章'],
    [2, '1.1 背景 别名'],
    [3, '1.1.1 CO2封存']
  ]);
  assert.ok(text.slice(rows[0].from).startsWith('# 第一章'), 'heading offset points at the heading line');
  assert.equal(text.slice(rows[1].from, rows[1].to).replace(/\r$/, ''), '## 1.1 背景 [[笔记|别名]] ##');
});

test('heading outline tolerates empty headings, seven hashes and CRLF offsets', () => {
  const rows = headingOutline('#\r\n正文\r\n####### 七个井号\r\n###### 六级 ##\r\n');
  assert.deepEqual(rows.map(r => [r.level, r.text]), [[1, ''], [6, '六级']]);
  const crlf = headingOutline('# A\r\n正文\r\n## B\r\n');
  assert.equal(crlf.length, 2);
  assert.ok('# A\r\n正文\r\n## B\r\n'.slice(crlf[1].from).startsWith('## B'), 'offset stays correct across CRLF lines');
});

test('outline feeds: figures and tables keep offsets usable next to headings', () => {
  const text = '# 第1章\n\n![图题 [@key]](a.png){#fig:a width=80%}\n\n: 表题 {#tbl:t}\n';
  const headings = headingOutline(text);
  const images = imageInventory(text);
  const tables = (() => require('../src/core').scanDocument(text).tables)();
  assert.equal(headings.length, 1);
  assert.equal(images.length, 1);
  assert.equal(images[0].id, 'a');
  assert.equal(tables.length, 1);
  assert.ok(headings[0].from < images[0].from && images[0].from < tables[0].from, 'document order: heading, figure, table');
});

test('outline numbers match pandoc-crossref output verified on the local binary', () => {
  // Ground truth from `pandoc --filter pandoc-crossref` with the thesis frontmatter
  // (chapters: true, chaptersDepth: -11): 图/表 count separately and sequentially
  // across the whole document; {.unnumbered} chapters do not reset counters;
  // untagged images receive no number.
  const text = [
    '# 摘要 {.unnumbered}',
    '',
    '![摘要图](a.png){#fig:pre}',
    '',
    '# 绪论',
    '',
    ': 绪论表 {#tbl:intro-t}',
    '',
    '| a | b |',
    '|---|---|',
    '| 1 | 2 |',
    '',
    '![绪论图](b.png){#fig:intro-f}',
    '',
    '![裸图不算号](c.png)',
    '',
    '# 附录 A {.unnumbered}',
    '',
    ': 附录表 {#tbl:app-t}',
    '',
    '| a | b |',
    '|---|---|',
    '| 3 | 4 |',
    ''
  ].join('\n');
  const parsed = require('../src/core').scanDocument(text);
  assert.deepEqual([...parsed.numbers.entries()], [['pre', 1], ['intro-f', 2]]);
  assert.deepEqual([...parsed.tableNumbers.entries()], [['intro-t', 1], ['app-t', 2]]);
  const images = imageInventory(text);
  const untagged = images.find(f => !f.id);
  assert.ok(untagged, 'untagged image stays in the inventory');
  assert.ok(!untagged.id, 'untagged image has no id (null/undefined), so the outline shows no number badge');
});

test('chapter numbering follows the chapter number written in heading text', () => {
  // Mirrors the real thesis structure: 摘要/Abstract are level-1 headings
  // WITHOUT {.unnumbered}, so positional counting (pandoc semantics) would
  // shift 第1章 to chapter 3. The outline instead reads the chapter number
  // from the heading text, matching the thesis tag style (#tbl:3-1 in 第3章).
  const text = [
    '# 摘要',
    '',
    '![摘要图](a.png){#fig:pre}',
    '',
    '# Abstract',
    '',
    '![英文摘要图](b.png){#fig:pre-en}',
    '',
    '# 第1章 绪论',
    '',
    ': 表一 {#tbl:t1}',
    '',
    '![图一](c.png){#fig:f1}',
    '',
    '$$',
    'D = Z_d - Z_u',
    '$$',
    '{#eq:throw}',
    '',
    '# 第3章 断裂特征',
    '',
    '![图三](d.png){#fig:f3}',
    '',
    '# 附录 A {.unnumbered}',
    '',
    ': 附录表 {#tbl:ta}',
    ''
  ].join('\n');
  const parsed = require('../src/core').scanDocument(text);
  const chapters = chapterNumbers(text, parsed);
  assert.deepEqual([...chapters.figNumbers.entries()],
    [['pre', '1'], ['pre-en', '2'], ['f1', '1-1'], ['f3', '3-1']]);
  assert.deepEqual([...chapters.tblNumbers.entries()], [['t1', '1-1'], ['ta', '3-1']]);
  assert.deepEqual([...chapters.eqNumbers.entries()], [['throw', '1-1']]);
});

test('caption English status detects adjacent bilingual caption blocks', () => {
  const {captionEnglishStatus, scanDocument} = require('../src/core');
  const text = [
    '![中文图题](a.png){#fig:a}',
    '',
    '::: {custom-style="Figure Caption EN"}',
    'Fig. [-@fig:a] English caption',
    ':::',
    '',
    '![无英文的图](b.png){#fig:b}',
    '',
    ': 中文表题 {#tbl:t}',
    '',
    '| a |',
    '|---|',
    '| 1 |',
    '',
    '::: {custom-style="Table Caption EN"}',
    'Table [-@tbl:t] English caption',
    ':::',
    ''
  ].join('\n');
  const status = captionEnglishStatus(text, scanDocument(text));
  assert.equal(status.get('fig:a'), true, 'adjacent Figure Caption EN block with matching label counts as present');
  assert.equal(status.get('fig:b'), false, 'no EN block means missing');
  assert.equal(status.get('tbl:t'), true, 'EN block found after the table body counts as present');
  const mismatched = '![图](a.png){#fig:a}\n\n::: {custom-style="Figure Caption EN"}\nFig. [-@fig:other] English\n:::\n';
  assert.equal(captionEnglishStatus(mismatched, scanDocument(mismatched)).get('fig:a'), false, 'EN block referencing another label counts as missing');
});
