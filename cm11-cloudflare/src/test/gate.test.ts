import { describe, expect, it } from "vitest";
import { passwordMatches } from "@/lib/gate.server";

describe("site password check", () => {
  it("accepts the exact password", () => {
    expect(passwordMatches("clave1", "clave1")).toBe(true);
  });
  it("rejects anything else", () => {
    expect(passwordMatches("clave2", "clave1")).toBe(false);
    expect(passwordMatches("", "clave1")).toBe(false);
    expect(passwordMatches("Clave1", "clave1")).toBe(false);
  });
});
