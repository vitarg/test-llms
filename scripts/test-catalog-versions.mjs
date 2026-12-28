import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { currentBenchmark } from "./benchmark-version.mjs";
import { renderCatalog } from "./render-catalog.mjs";

const template = await readFile(new URL("../pages/index.html", import.meta.url), "utf8");
const previous = {
  benchmarkVersion: "v1", slug: "first", model: "Local", title: "Game",
  startedAt: "2026-12-01T10:00:00Z", report: "First attempt", publish: "static", pinned: true,
};

test("the empty current catalog links to the archive in the selected language", () => {
  for (const [lang, archive] of [["ru", "./v1/"], ["en", "../en/v1/"]]) {
    const html = renderCatalog(template, [previous], lang);
    assert.ok(html.includes(`aria-current="page">${currentBenchmark} `));
    assert.ok(html.includes(`class="archive-link" href="${archive}"`));
    assert.ok(html.includes(`data-reports="report-first" href="${archive}"`));
    assert.doesNotMatch(html, /<article|<dialog/);
    assert.match(html, /tower-defense-prompt-v1\.md/);
    assert.ok(html.includes(`tower-defense-protocol-${currentBenchmark}.md`));
  }
});

test("a new attempt by the same model stays separate from its pinned v1 run", () => {
  const runs = [previous, {
    ...previous, benchmarkVersion: currentBenchmark, slug: "second", pinned: false, report: "New attempt",
  }];
  const latest = renderCatalog(template, runs);
  assert.match(latest, /id="report-second"/);
  assert.match(latest, /href="\.\/second\/"/);
  assert.doesNotMatch(latest, /id="report-first"|class="empty"|data-pinned/);

  const archive = renderCatalog(template, runs, "en", "v1");
  assert.match(archive, /tower-defense-protocol-v1\.md/);
  assert.match(archive, /id="report-first"/);
  assert.match(archive, /data-pinned/);
  assert.match(archive, /href="\.\.\/\.\.\/first\/"/);
  assert.match(archive, /href="\.\.\/\.\.\/v1\/#report-first"/);
  assert.doesNotMatch(archive, /id="report-second"|New attempt/);
});
