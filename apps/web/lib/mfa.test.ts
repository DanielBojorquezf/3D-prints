import { describe, expect, it } from "vitest";

import { isMfaEnforced, needsMfaStepUp } from "./mfa";

describe("isMfaEnforced", () => {
  it.each([
    [{ NODE_ENV: "production" }, true],
    [{ NODE_ENV: "development" }, false],
    [{ NODE_ENV: "development", AUTH_MFA_ENFORCED: "true" }, true],
    [{ NODE_ENV: "production", AUTH_MFA_ENFORCED: "false" }, false],
    [{ NODE_ENV: "test", AUTH_MFA_ENFORCED: " TRUE " }, true],
  ])("%j -> %s", (env, expected) => {
    expect(isMfaEnforced(env)).toBe(expected);
  });
});

describe("needsMfaStepUp", () => {
  it.each([
    ["owner", "aal1", true, true],
    ["admin", undefined, true, true],
    ["owner", "aal2", true, false],
    ["lab", "aal1", true, false],
    ["ventas", "aal1", true, false],
    ["cliente", "aal1", true, false],
    ["owner", "aal1", false, false],
    [null, "aal1", true, false],
  ])("rol %s, %s, obligatoria=%s -> %s", (role, aal, enforced, expected) => {
    expect(needsMfaStepUp(role, aal, enforced)).toBe(expected);
  });
});
