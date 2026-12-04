import { plainLea } from "./leaText";

describe("plainLea", () => {
  it("drops markdown marks", () => {
    expect(plainLea("## Today\n**3 hot leads** need a call:\n- Sam\n* Ana\n\n\n\nSee [the list](/leads).")).toBe("Today\n3 hot leads need a call:\n• Sam\n• Ana\n\nSee the list.");
  });
  it("drops a choices block left in the text", () => {
    expect(plainLea('Pick one.\n<<choices>>{"question":"?","options":[]}<</choices>>')).toBe("Pick one.");
  });
});
