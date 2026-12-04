import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";
import { type El, page, type Page } from "./page";

// #73, the owner on 2026-12-04 on the NUC: a row folded out in place while its hover fold-out showed left the hover
// laid over the rows below, so the same lines showed twice. Folding a row out closes its hover; a row folded out
// shows none; folded in again, the hover comes back the next time the pointer rests on the row.
// #66: run by the shared made-up page (page.ts), as the other tests of the page.

const plan = { ...planOf("waiting_on_a_person"), number: "42-debounce", branch: "issue-42-debounce" };
const panel = buildPanel(parseStatus(together([plan])), 0);
const NUMBER = "42-debounce";

const row = (p: Page): El => p.row(NUMBER);
const chevron = (p: Page): El => row(p).querySelector(".chevron")!;
const peek = (p: Page): El => p.$(".peek");
const hoverShows = (p: Page) => !peek(p).hidden;
const inPlace = (p: Page) => row(p).querySelector(".inplace") !== null;
/** The pointer comes onto the row and rests there for half a second. */
const hover = (p: Page) => {
  p.hover(row(p));
  p.advance(500);
};

function shown(): Page {
  const p = page();
  p.post({ state: "shown", panel, watch: [] });
  assert.ok(row(p), "the row is drawn");
  return p;
}

test("folding a row out with its icon closes its hover fold-out", () => {
  const p = shown();
  hover(p);
  assert.ok(hoverShows(p), "the hover fold-out shows on a folded row");
  p.click(chevron(p));
  assert.ok(inPlace(p), "the row is folded out in place");
  assert.ok(!hoverShows(p), "the hover fold-out has closed");
});

test("folding the selected row out with Enter or the right arrow closes its hover fold-out", () => {
  for (const k of ["Enter", "ArrowRight"]) {
    const p = shown();
    p.click(row(p));
    hover(p);
    assert.ok(hoverShows(p), k);
    p.key(p.$(".list"), k);
    assert.ok(inPlace(p), k);
    assert.ok(!hoverShows(p), k);
  }
});

test("a row folded out in place shows no hover fold-out while the pointer rests on it", () => {
  const p = shown();
  hover(p);
  p.click(chevron(p));
  hover(p);
  assert.ok(!hoverShows(p));
  // A redraw, as when wb's lines come, does not bring it back either.
  p.post({ state: "shown", panel, watch: [] });
  p.advance(500);
  assert.ok(!hoverShows(p));
});

test("folded in again, the hover fold-out comes back the next time the pointer rests on the row", () => {
  const p = shown();
  hover(p);
  p.click(chevron(p));
  p.click(chevron(p));
  assert.ok(!inPlace(p), "the row is folded in");
  assert.ok(!hoverShows(p), "not at once on the fold-in");
  hover(p);
  assert.ok(hoverShows(p), "on the next rest of the pointer");
});

test("a hover still waiting for the pointer to rest does not show once the row is folded out", () => {
  for (const how of ["icon", "Enter"]) {
    const p = shown();
    if (how === "Enter") p.click(row(p));
    // The pointer comes onto the row, and the row is folded out before half a second has passed.
    p.hover(row(p));
    if (how === "icon") p.click(chevron(p));
    else p.key(p.$(".list"), "Enter");
    assert.ok(inPlace(p), how);
    p.advance(500);
    assert.ok(!hoverShows(p), how);
  }
});
