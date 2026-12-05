'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {wordCountEstimate} = require('../src/core');

// 口径基准：Word COM ComputeStatistics(0) 在本机 Word 实测结果（2026-12-05）。
test('Word 字数口径复现 COM 实测结果', () => {
  assert.equal(wordCountEstimate('你好，世界。'), 6);
  assert.equal(wordCountEstimate('hello world'), 2);
  assert.equal(wordCountEstimate('abc123 456'), 2);
  assert.equal(wordCountEstimate('你好，世界。hello world 123'), 9);
  assert.equal(wordCountEstimate('English 与中文混排 test'), 7);
  assert.equal(wordCountEstimate('：：？？——……'), 6);
  assert.equal(wordCountEstimate('——'), 1);
  assert.equal(wordCountEstimate('……'), 1);
});

test('剔除 Frontmatter、引用键、嵌入路径与版式语法', () => {
  assert.equal(wordCountEstimate('---\ntags: [a]\n---\n\n正文两字。'), 5);
  assert.equal(wordCountEstimate('结果如 [@a; @b] 所示。'), 7);
  assert.equal(wordCountEstimate('![图1 模式](path/x.png)'), 4);
  assert.equal(wordCountEstimate('![[_a.png|示意图]]'), 3);
  assert.equal(wordCountEstimate('$$\nX\n$$\n{#eq:a}\n'), 1);
  assert.equal(wordCountEstimate('$$\nY\n$$\n'), 0);
  assert.equal(wordCountEstimate('其中 $R$ 为比值'), 5);
  assert.equal(wordCountEstimate('CO~2~ 浓度'), 3);
  assert.equal(wordCountEstimate('==关键==结论'), 4);
  assert.equal(wordCountEstimate('| A | 氦 |\n|---|---|\n| 1 | 2 |'), 4);
  assert.equal(wordCountEstimate('> [!note] 提示\n> 内容'), 4);
  assert.equal(wordCountEstimate('10\\~20 MPa'), 3);
  assert.equal(wordCountEstimate('<sup>3</sup>He'), 2);
  assert.equal(wordCountEstimate('# 标题\n- 项目一\n2. 项目二'), 8);
});
