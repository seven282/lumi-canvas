// v1.6.36: dual licensing guard — AGPL-3.0 + commercial.
// The license files are the product's legal surface; this
// stops them being deleted or quietly reworded in a later
// round (same guard style as the version-consistency tests).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("dual license (AGPL-3.0 + commercial)", () => {
  test("LICENSE is the full AGPL-3.0 text", () => {
    const license = read("LICENSE");
    expect(license).toContain("GNU AFFERO GENERAL PUBLIC LICENSE");
    expect(license).toContain("Version 3, 19 November 2007");
    // Patent grant and the network-source duty are the two
    // clauses the dual-license choice rests on.
    expect(license).toContain("11. Patents.");
    expect(license).toContain(
      "13. Remote Network Interaction; Use with the GNU General Public License.",
    );
    expect(license).toContain("17. Interpretation of Sections 15 and 16.");
    expect(license.length).toBeGreaterThan(30_000);
  });

  test("commercial license file states the dual-license split", () => {
    const commercial = read("LICENSE-COMMERCIAL.md");
    expect(commercial).toContain("Junyu Ning");
    expect(commercial).toContain("AGPL-3.0");
    expect(commercial).toContain("闭源");
    expect(commercial).toContain("SaaS");
    // The file itself grants nothing; the signed agreement does.
    expect(commercial).toContain("不授予");
  });

  test("README, CONTRIBUTING and package.json agree", () => {
    const readme = read("README.md");
    expect(readme).toContain("双许可");
    expect(readme).toContain("AGPL-3.0-only");
    expect(readme).toContain("LICENSE-COMMERCIAL.md");
    expect(readme).not.toContain("私有个人项目");
    const contributing = read("CONTRIBUTING.md");
    expect(contributing).toContain("贡献者授权");
    expect(contributing).toContain("再授权");
    const pkg = JSON.parse(read("package.json")) as {
      license?: string;
      version?: string;
    };
    expect(pkg.license).toBe("AGPL-3.0-only OR LicenseRef-Commercial");
    expect(pkg.version).toBe(read("VERSION").trim());
  });
});
