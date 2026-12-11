import assert from "node:assert/strict";
import { test } from "node:test";

import { createSseParser } from "./sse.ts";

test("assembles an event split across two reads", () => {
  const parser = createSseParser();
  const first = parser.push('data: {"type":"run_start","side":"le');
  assert.deepEqual(first, []);

  const second = parser.push('ft"}\n\n');
  assert.deepEqual(second, [{ type: "run_start", side: "left" }]);
});

test("returns each event when several arrive in one read", () => {
  const parser = createSseParser();
  const chunk = [
    'data: {"type":"run_start","side":"left"}',
    "",
    'data: {"type":"text_delta","side":"left","text":"Hi"}',
    "",
    "",
  ].join("\n");

  assert.deepEqual(parser.push(chunk), [
    { type: "run_start", side: "left" },
    { type: "text_delta", side: "left", text: "Hi" },
  ]);
});
