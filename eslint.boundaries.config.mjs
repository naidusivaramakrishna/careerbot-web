// Module boundary rules for the modular-monolith refactor (Stage 3, AB#2914).
//
// REPORT-ONLY. This file is NOT part of eslint.config.mjs, so `npm run lint`,
// the CI ESLint gate and `next build` never load it. It is used only by
// `npm run lint:boundaries` (scripts/boundaries/report.mjs), which prints a
// violation report and exits 0 (unless --fail-on-finished, see below). Owner
// decision 2026-11-02: a module's rules become BLOCKING once that module has finished its move (roadmap Part 4 R1):
// CI runs the report with --fail-on-finished, which fails only on findings in
// the modules listed in scripts/boundaries/finished-modules.json (AB#2981).
//
// Zones mirror the target tree (roadmap Part 1.2 + Part 5 "WEB PATH RULE"):
//   src/modules/foundation/<module>          -> packages/foundation/
//   src/modules/candidate-features/<module>  -> packages/candidate-features/
//   src/modules/assessment-runner/<module>   -> packages/assessment-runner/
//   src/modules/b2c/<module>                 -> apps/b2c/modules/
//   src/modules/college/<module>             -> apps/college/modules/
// Everything else under src/ is "legacy" (today's layout).
//
// Walls checked here, per import (roadmap 1.2 WALLS + Part 4 R1/R3):
//   W1 foundation          -> foundation only (R3: no feature code)
//   W2 assessment-runner   -> foundation + assessment-runner
//   W3 candidate-features  -> foundation + assessment-runner + candidate-features
//   W4 b2c                 -> foundation + candidate-features + assessment-runner + b2c
//      college             -> foundation + candidate-features + assessment-runner + college
//   W5 module code         -> should not import legacy paths (src/app, src/api,
//                             src/lib, ...) - expected while moves are in progress
//   W6 from outside a module, import only its front doors: index.ts / index.tsx, server.ts (server-only door)
//      and doors/<topic>.ts(x) (small split doors, owner decision 2026-11-20 night, AB#3494)
// W1-W4 are written as "every zone EXCEPT the allowed ones", so importing a
// module in a misspelled zone (src/modules/candiate/x) is a wall finding too.
// Checked per FILE by scripts/boundaries/report.mjs (no import needed):
//   W7 a file under src/modules/<zone>/ whose zone is not one of the 5 above
//   W8 a file directly inside a zone folder (src/modules/<zone>/foo.ts) or
//      directly inside src/modules/ - it belongs inside a module folder
import tsParser from "@typescript-eslint/parser";
import boundaries from "eslint-plugin-boundaries";

export const ZONES = ["foundation", "candidate-features", "assessment-runner", "b2c", "college"];

// zone -> zones its code may import (legacy imports are W5, front doors are W6)
export const ALLOWED = {
  foundation: ["foundation"],
  "assessment-runner": ["foundation", "assessment-runner"],
  "candidate-features": ["foundation", "assessment-runner", "candidate-features"],
  b2c: ["foundation", "candidate-features", "assessment-runner", "b2c"],
  college: ["foundation", "candidate-features", "assessment-runner", "college"],
};

const WALL_IDS = {
  foundation: "W1",
  "assessment-runner": "W2",
  "candidate-features": "W3",
  b2c: "W4",
  college: "W4",
};

const MODULE_TYPES = ["module", "zone-root"];
const fromZone = (zone) => ({ element: { type: MODULE_TYPES, captured: { zone } } });
// micromatch negation: any zone NOT in the list, unknown/misspelled zones included.
// A one-item list must not be wrapped in braces: micromatch does not expand
// `{foundation}`, so `!{foundation}` meant "not the literal text {foundation}"
// and flagged every foundation -> foundation import as W1 (AB#3154).
const toZoneNotIn = (zones) => ({
  element: {
    type: MODULE_TYPES,
    captured: { zone: zones.length === 1 ? `!${zones[0]}` : `!{${zones.join(",")}}` },
  },
});

const wallPolicies = ZONES.map((zone) => ({
  from: fromZone(zone),
  disallow: { to: toZoneNotIn(ALLOWED[zone]) },
  message: `${WALL_IDS[zone]} ${zone} may import only ${ALLOWED[zone].join(" + ")} (found {{to.element.captured.zone}}/{{to.element.captured.module}})`,
}));

const boundariesConfig = [
  {
    ignores: ["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts"],
  },
  {
    files: ["src/**/*.{ts,tsx,js,jsx,mjs}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { boundaries },
    settings: {
      "import/resolver": {
        typescript: { project: "./tsconfig.json", alwaysTryTypes: true },
        node: true,
      },
      "boundaries/elements": [
        // a module: src/modules/<zone>/<module>/...
        { type: "module", pattern: "src/modules/*/*", capture: ["zone", "module"] },
        // a file directly inside a zone folder (W8, reported per file by report.mjs)
        { type: "zone-root", pattern: "src/modules/*", capture: ["zone"] },
        // today's layout: src/app, src/api, src/lib, src/hooks, ...
        { type: "legacy", pattern: "src/*", capture: ["area"] },
      ],
    },
    rules: {
      // severity 1 (warn): report only, never an error.
      // Order matters: the LAST matching policy wins.
      "boundaries/dependencies": [
        1,
        {
          default: "allow",
          policies: [
            {
              // W6: from outside a module, import only its index file.
              to: { element: { type: "module" } },
              disallow: { to: { element: { type: "module", fileInternalPath: "!index.{ts,tsx}" } } },
              message: "W6 import {{to.element.captured.zone}}/{{to.element.captured.module}} through its index.ts front door, not {{to.element.fileInternalPath}}",
            },
            {
              // ...split doors are front doors too (owner decision 2026-11-20 night (b)/(c), AB#3494): server.ts (server-only
              // door) and doors/<topic>.ts(x) (one level, small client-safe doors). The wall policies below still win.
              to: { element: { type: "module" } },
              allow: { to: { element: { type: "module", fileInternalPath: ["server.ts", "doors/*.{ts,tsx}"] } } },
            },
            {
              // ...but files inside the same module may import each other freely.
              dependency: { relationship: { to: "internal" } },
              allow: { to: { element: { type: "module" } } },
            },
            // W1-W4 after W6, so a wall breach through a deep path is reported as the wall breach.
            ...wallPolicies,
            {
              from: { element: { type: MODULE_TYPES } },
              disallow: { to: { element: { type: "legacy" } } },
              message: "W5 module code imports a legacy path (src/{{to.element.captured.area}}) - fine during moves, must reach 0 before rules go blocking",
            },
          ],
        },
      ],
    },
  },
];

export default boundariesConfig;
