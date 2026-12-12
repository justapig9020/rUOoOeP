import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { messages } from '../i18n.js';
import { examples } from '../examples.js';

const chinese = await readFile(new URL('../../dist/index.html', import.meta.url), 'utf8');
const english = await readFile(new URL('../../dist/en/index.html', import.meta.url), 'utf8');

test('both language pages expose the controls required by the shared simulator', () => {
  const ids = (html) => [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]).sort();
  assert.deepEqual(ids(english), ids(chinese));
  assert.match(english, /<html lang="en">/);
  assert.match(chinese, /<html lang="zh-Hant">/);
  // The native-language switch is the only Chinese copy on the English page.
  assert.doesNotMatch(english.replace('繁中', ''), /\p{Script=Han}/u);
});

test('both languages provide runtime states, errors, tooltips, and example descriptions', () => {
  const inspect = (zh, en) => {
    assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
    for (const key of Object.keys(zh)) {
      assert.equal(typeof en[key], typeof zh[key]);
      if (typeof en[key] === 'object') inspect(zh[key], en[key]);
      else {
        const rendered = typeof en[key] === 'function' ? en[key](1, 42) : en[key];
        assert.equal(typeof rendered, 'string');
        assert.ok(rendered.length > 0, key);
        assert.doesNotMatch(rendered, /\p{Script=Han}/u, key);
      }
    }
  };
  inspect(messages.zh, messages.en);
  for (const example of Object.values(examples)) {
    assert.ok(example.description.zh);
    assert.ok(example.description.en);
    assert.doesNotMatch(example.description.en, /\p{Script=Han}/u);
  }
});

test('page links and assets resolve under the GitHub Pages repository subpath', async () => {
  const base = new URL('https://example.test/rUOoOeP/');
  for (const [html, page] of [[chinese, base], [english, new URL('en/', base)]]) {
    for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const link = new URL(match[1], page);
      if (link.origin !== base.origin) continue;
      assert.ok(link.pathname.startsWith(base.pathname), `Escaped repository path: ${match[1]}`);
      let path = link.pathname.slice(base.pathname.length);
      if (!path || path.endsWith('/')) path += 'index.html';
      const file = new URL(`../../dist/${path}`, import.meta.url);
      assert.ok((await stat(file)).isFile(), `Missing asset: ${path}`);
    }
    const switchLink = html.match(/class="language-switch" href="([^"]+)"/)[1];
    assert.equal(new URL(switchLink, page).pathname, page === base ? '/rUOoOeP/en/' : '/rUOoOeP/');
  }
  const app = await readFile(new URL('../../dist/app.js', import.meta.url), 'utf8');
  for (const match of app.matchAll(/(?:from\s+|import\()'([^']+)'/g)) {
    assert.ok((await stat(new URL(`../../dist/${match[1]}`, import.meta.url))).isFile());
  }
});
