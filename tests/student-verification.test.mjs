import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calculateStudentPriceKobo,
  deriveStudidToken,
  hashStudentIdentifier,
  hasStudentAffiliation,
  signStudidState,
  verifyStudidState,
} from "../lib/student-verification.ts";

test("student discount calculates 40 percent off the registered kobo amount", () => {
  assert.equal(calculateStudentPriceKobo(1_250_000), 750_000);
  assert.equal(calculateStudentPriceKobo(2_490_000), 1_494_000);
  assert.equal(calculateStudentPriceKobo(3_560_000), 2_136_000);
  assert.throws(() => calculateStudentPriceKobo(0));
  assert.throws(() => calculateStudentPriceKobo(1.5));
});

test("only an explicit student affiliation qualifies", () => {
  assert.equal(hasStudentAffiliation(["student"]), true);
  assert.equal(hasStudentAffiliation(["Student"]), true);
  assert.equal(hasStudentAffiliation(["faculty"]), false);
  assert.equal(hasStudentAffiliation(["staff"]), false);
  assert.equal(hasStudentAffiliation([]), false);
  assert.equal(hasStudentAffiliation(undefined), false);
  assert.equal(hasStudentAffiliation("student"), false);
});

test("Studid callback state is signed, user-bound, and tamper evident", () => {
  const secret = "test-secret-value-with-at-least-thirty-two-bytes";
  const state = signStudidState({ id: "verification-123", nonce: "nonce-value", userId: "user-123" }, secret);
  assert.deepEqual(verifyStudidState(state, secret), {
    id: "verification-123",
    nonce: "nonce-value",
    userId: "user-123",
  });
  assert.equal(verifyStudidState(`${state}tampered`, secret), null);
  assert.equal(verifyStudidState(state, "a-different-secret-with-enough-bytes"), null);
});

test("Studid verification and identity tokens are deterministic and distinct by purpose", () => {
  const secret = "test-secret-value-with-at-least-thirty-two-bytes";
  assert.equal(deriveStudidToken(secret, "nonce"), deriveStudidToken(secret, "nonce"));
  assert.notEqual(deriveStudidToken(secret, "nonce"), deriveStudidToken(secret, "other"));
  assert.equal(hashStudentIdentifier("university-id", secret), hashStudentIdentifier("university-id", secret));
  assert.notEqual(hashStudentIdentifier("university-id", secret), deriveStudidToken(secret, "university-id"));
  assert.throws(() => deriveStudidToken("too-short", "nonce"));
});
