import assert from "node:assert/strict";
import test from "node:test";
import { houSource, terms } from "../../assets/seasons/content.mjs";
import { termIds } from "../../assets/seasons/terms.mjs";

test("Seasons text follows the calendar from 立春 to 大寒", () => {
  assert.deepEqual(terms.map(t => t.id), termIds);
  assert.equal(terms.map(t => t.name).join(""),
    "立春雨水惊蛰春分清明谷雨立夏小满芒种夏至小暑大暑立秋处暑白露秋分寒露霜降立冬小雪大雪冬至小寒大寒");
  assert.equal(new Set(terms.map(t => t.motif)).size, 24);
  terms.forEach(({ name, season, motif, note }, i) => {
    const month = "孟仲季"[Math.floor(i / 2) % 3];
    assert.equal(season, month + "春夏秋冬"[Math.floor(i / 6)], name);
    assert.ok(motif && note, name);
  });
});

test("Each of the 72 signs has an explanation, with folklore marked as such", () => {
  const signs = terms.flatMap(t => t.hou);
  assert.equal(new Set(signs.map(s => s.name)).size, 72);
  for (const term of terms) {
    assert.equal(term.hou.length, 3, term.name);
    for (const { name, text } of term.hou) {
      assert.ok(name && text, term.name);
      if (/化为|入大水为|腐草为萤/.test(name)) assert.match(text, /古人.*想象/, name);
    }
  }
  assert.deepEqual(terms[7].hou.map(s => s.name), ["苦菜秀", "靡草死", "麦秋至"]);
  assert.equal(houSource.title, "月令七十二候集解");
  assert.equal(new URL(houSource.url).protocol, "https:");
});

test("Every artwork has a distinct, credited two-line excerpt for display and export", () => {
  assert.equal(new Set(terms.map(t => t.poem.lines.join(""))).size, 24);
  for (const { name, poem } of terms) {
    assert.ok(poem.dynasty && poem.author && poem.title, name);
    assert.equal(new URL(poem.url).protocol, "https:", name);
    assert.equal(poem.lines.length, 2, name);
    assert.match(poem.lines[0], /^\p{Script=Han}{4,7}，$/u, name);
    assert.match(poem.lines[1], /^\p{Script=Han}{4,7}[。？]$/u, name);
  }
});
