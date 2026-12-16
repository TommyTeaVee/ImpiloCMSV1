import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeHtml, safeHref } from '../src/lib/safeHtml.js';

const noRun = (out) => {
  assert.doesNotMatch(out, /<script|<iframe|<img|<svg|<style|onerror|onload|onclick|javascript:|<object|<embed|<form/i, out);
};

test('keeps ordinary formatting', () => {
  assert.equal(sanitizeHtml('<p>Hi <strong>there</strong> <em>you</em></p><ul><li>a</li></ul>'),
    '<p>Hi <strong>there</strong> <em>you</em></p><ul><li>a</li></ul>');
  assert.equal(sanitizeHtml('<h2 class="x" style="color:red">Title</h2>'), '<h2>Title</h2>');
});

test('links: safe ones kept with rel, dangerous ones neutralised', () => {
  assert.equal(sanitizeHtml('<a href="https://impilomag.co.za/x?a=1&b=2">x</a>'),
    '<a href="https://impilomag.co.za/x?a=1&amp;b=2" rel="noopener noreferrer nofollow" target="_blank">x</a>');
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', 'jav&#x09;ascript:alert(1)',
    '&#106;avascript:alert(1)', 'javascript&colon;alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', '//evil.com']) {
    assert.equal(safeHref(bad), null, bad);
    const out = sanitizeHtml(`<a href="${bad}">x</a>`);
    assert.match(out, /^<a>x<\/a>$|^<a>x<\/a>/, out);
  }
  assert.equal(safeHref('/articles/x'), '/articles/x');
  assert.equal(safeHref('mailto:a@b.co'), 'mailto:a@b.co');
});

test('script-running markup is removed', () => {
  const vectors = [
    '<script>alert(1)</script>', '<SCRIPT SRC=//x.js></SCRIPT>', '<img src=x onerror=alert(1)>',
    '<svg onload=alert(1)>', '<iframe src="javascript:alert(1)"></iframe>', '<p onclick="alert(1)">x</p>',
    '<a href="javascript:alert(1)" onmouseover="alert(1)">x</a>', '<style>body{}</style>', '<<script>script>alert(1)<</script>/script>',
    '<p style="background:url(javascript:alert(1))">x</p>', '<object data="x"></object>', '<embed src="x">',
    '<math><mi xlink:href="javascript:alert(1)">x</mi></math>', '<form action="javascript:alert(1)"><button>x</button></form>',
    '<scr<script>ipt>alert(1)</script>', '<!--<script>alert(1)</script>-->', '<p>a</p><script',
    '<details open ontoggle=alert(1)>', '<body onload=alert(1)>', '<a href="&#0000106&#0000097vascript:alert(1)">x</a>',
  ];
  for (const v of vectors) noRun(sanitizeHtml(v));
});

test('stray brackets become text', () => {
  assert.equal(sanitizeHtml('<p>1 < 2 and 3 > 2</p>'), '<p>1 &lt; 2 and 3 &gt; 2</p>');
});
