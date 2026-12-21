import { expect, it } from "vitest";
import { config, diagnose } from "../apps/api/startup.ts";
it("requires a database and rejects weak explicit secrets", () => {
  expect(() => config({}, false)).toThrow(/MONGODB_URI/);
  expect(() =>
    config(
      {
        MONGODB_URI: "mongodb://localhost",
        JWT_SECRET: "tiny",
        SETUP_CODE: "short",
      },
      false,
    ),
  ).toThrow(/JWT_SECRET.*SETUP_CODE/);
});
it("keeps unauthenticated registration disabled and creates independent keys", () => {
  const env = { MONGODB_URI: "mongodb://localhost" };
  const first = config(env, false);
  expect(first.setup).toBe("");
  expect(first.secret).not.toEqual(config(env, false).secret);
});
it("never echoes sensitive Mongo errors", () => {
  expect(diagnose({ code: 18, message: "confidential" })).toMatch(
    /authentication/,
  );
  expect(diagnose({ message: "querySrv confidential" })).toMatch(/DNS/);
  expect(diagnose(new Error("confidential"))).not.toContain("confidential");
});
