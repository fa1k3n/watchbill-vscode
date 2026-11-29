import { strict as assert } from "node:assert";
import { test } from "node:test";
import { commandLine, quote } from "../wb/quote";

test("a plain word is quoted as one word of the shell", () => {
  assert.equal(quote("42"), "'42'");
  assert.equal(quote("issue-42-debounce"), "'issue-42-debounce'");
});

test("a value that would run something is quoted so that it does not", () => {
  assert.equal(quote("$(rm -rf ~)"), "'$(rm -rf ~)'");
  assert.equal(quote("`id`"), "'`id`'");
  assert.equal(quote("a; b && c | d"), "'a; b && c | d'");
});

test("a single quote in a value is kept, closed and opened around it", () => {
  assert.equal(quote("it's"), "'it'\\''s'");
});

test("a value with a line break or another control character is refused, since typing it would run it", () => {
  assert.throws(() => quote("one\nrm -rf ~"), /control character/);
  assert.throws(() => quote("one\rtwo"), /control character/);
  assert.throws(() => quote("bell\u0007"), /control character/);
});

test("the command line is wb, then each value quoted", () => {
  assert.equal(commandLine(["answer", "42", "review.q1", "1"]), "wb 'answer' '42' 'review.q1' '1'");
});
