import assert from "node:assert/strict";
import test from "node:test";
import { stripReplyMarkdown } from "../src/core/identity/voice/ReplyChecks";

/** LÉLU speaks plain prose; the code she hands over must survive being saved. */
test("code in a reply keeps every character, and its block", () => {
  const code = "```c\n#include <stdio.h>\nint area(int a, int b) { return a * b * 2; } // `ok` **not bold**\n```";
  assert.equal(stripReplyMarkdown(`Here it **is**:\n\n${code}\n\n# Done\nYes.`), `Here it is:\n\n${code}\n\nDone\nYes.`);
});

test("a block that is still streaming is already code", () => {
  assert.equal(stripReplyMarkdown("Look:\n\n```py\n# a comment\nx = 2 *"), "Look:\n\n```py\n# a comment\nx = 2 *");
});

test("prose around code is still plain, and paragraphs stay apart", () => {
  assert.equal(stripReplyMarkdown("| a | b |\n|---|---|\n| 1 | 2 |\n\n## After\ntext"), "| a | b |\n|---|---|\n| 1 | 2 |\n\nAfter\ntext");
  assert.equal(stripReplyMarkdown("Use `npm test` and ```oops``` here"), "Use npm test and oops here");
});
