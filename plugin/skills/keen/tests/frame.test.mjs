import test from "node:test";
import assert from "node:assert/strict";
import { pageScript } from "../scripts/frame.mjs";
import { browserSkip, launch } from "./browser.mjs";

test("requires an explicit unit", () => assert.throws(() => pageScript([]), /selector/));

test("separates clipping, offscreen, missing, hidden and intercepted units", { skip: browserSkip }, async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 400 }, hasTouch: true });
    await page.setContent(`<!doctype html><style>
      body { margin:0 } main { height:90px; overflow:auto } article { height:60px }
      aside { position:fixed; inset:0 0 auto; height:50px }
      </style><main><article></article><article></article><article></article><article hidden></article></main>
      <footer style="margin-top:320px;height:80px"></footer><aside></aside>`);
    const script = pageScript(["article", "footer", "[id='missing']"]);
    const { groups: [rows, bottom, missing] } = await page.evaluate(script);
    assert.deepEqual(rows, { selector: "article", matched: 4, full: 1, partial: 1, outside: 1, noBox: 1,
      medianHeight: 60, first: { top: 0, left: 0, fraction: 1 }, hitMisses: [{ index: 0, missed: ["centre", "top", "left", "right"] }] });
    assert.equal(bottom.outside, 1);
    assert.equal(missing.matched, 0);
    assert.equal(missing.first, null);
    await page.locator("aside").evaluate(el => el.style.top = "52px");
    assert.deepEqual((await page.evaluate(script)).groups[0].hitMisses, [{ index: 0, missed: ["bottom"] }]);
    await page.setViewportSize({ width: 390, height: 500 });
    await page.locator("aside").evaluate(el => el.remove());
    const after = await page.evaluate(script);
    assert.equal(after.groups[1].full, 1);
    assert.deepEqual(after.groups[0].hitMisses, []);
    assert.equal((await page.evaluate(pageScript(["nav"]))).groups[0].matched, 0);
  } finally { await browser.close(); }
});
