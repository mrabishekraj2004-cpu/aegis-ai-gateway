import assert from "node:assert/strict";
import test from "node:test";
import { authCallbackURL } from "../src/auth-callback.js";

test("normalizes the auth callback to the current origin root", () => {
  assert.equal(
    authCallbackURL("https://aegis-ai-gateway-static.vercel.app/?mode=api#login"),
    "https://aegis-ai-gateway-static.vercel.app/"
  );
});

test("rejects non-web callback schemes", () => {
  assert.throws(() => authCallbackURL("javascript:alert(1)"), TypeError);
});
