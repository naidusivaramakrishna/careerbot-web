/**
 * The Confident and Analytical tones are hidden unless a build sets NEXT_PUBLIC_COVER_LETTER_NEW_TONES=true. Next.js
 * fixes NEXT_PUBLIC_* at build time, and the image build passes only the values its dockerfile declares as ARG and its
 * workflow passes as --build-arg. A flag that is read by the code but never passed on can never be switched on in an
 * image, so the release step "set it to true and redeploy" would do nothing. These tests follow the flag from the code
 * to the image build.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (relative: string) => readFileSync(resolve(process.cwd(), relative), "utf8").replace(/\r\n/g, "\n");

const FLAG = "NEXT_PUBLIC_COVER_LETTER_NEW_TONES";

describe("NEXT_PUBLIC_COVER_LETTER_NEW_TONES reaches the image build", () => {
  it("is the variable the tone list actually reads", () => {
    expect(read("src/modules/b2c/cover-letter/coverLetterTones.ts")).toContain(`process.env.${FLAG}`);
  });

  it("is declared in the dockerfile as an ARG that defaults to off and becomes an ENV before the build", () => {
    const dockerfile = read("dockerfile");
    expect(dockerfile).toMatch(new RegExp(`^ARG ${FLAG}=false$`, "m"));
    expect(dockerfile).toMatch(new RegExp(`^ENV ${FLAG}=\\$${FLAG}$`, "m"));
    expect(dockerfile.indexOf(`ENV ${FLAG}=`)).toBeLessThan(dockerfile.indexOf("RUN npm run build"));
  });

  it("is not in the dockerfile's list of build args that must not be empty, so leaving it out keeps the tones off", () => {
    const required = read("dockerfile").match(/for v in ([^;]+); do/);
    expect(required).not.toBeNull();
    expect(required![1]).not.toContain(FLAG);
  });

  it("is passed to the nightly image build, from a repository variable that falls back to off", () => {
    const workflow = read(".github/workflows/nightly-image.yml");
    expect(workflow).toContain(`--build-arg ${FLAG}="$${FLAG}"`);
    expect(workflow).toMatch(new RegExp(`^\\s+${FLAG}: \\$\\{\\{ vars\\.${FLAG} \\|\\| 'false' \\}\\}$`, "m"));
  });
});
