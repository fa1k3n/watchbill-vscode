import { strict as assert } from "node:assert";
import { test } from "node:test";
import { peekTop } from "../panel/model";

// #61, the answer to the review of PR #63: the list is a tree as VS Code's Explorer is, the row's menu opens from the
// keyboard, a row gone from wb is no longer kept folded out, and the hover fold-out of a low row opens above it.
// #66: all but the rule of peekTop are tested by running the page (panel_page66.test.ts).

test("the hover fold-out lies under the row where it fits, else above it where it fits there, else under it", () => {
  // peekTop(rowTop, rowBottom, height, viewHeight), in the view's own pixels; it returns the fold-out's top.
  assert.equal(peekTop(100, 160, 120, 600), 160);
  assert.equal(peekTop(400, 460, 140, 600), 460);
  assert.equal(peekTop(400, 460, 160, 600), 240);
  assert.equal(peekTop(300, 360, 300, 600), 0);
  assert.equal(peekTop(100, 160, 500, 600), 160);
});
