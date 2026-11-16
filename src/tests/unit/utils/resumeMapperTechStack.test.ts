/**
 * The AI parser (careerbot-ai PRs #625 and #633) folds a project's technologies into the job it belongs to, as the
 * job's `tech_stack`. The mapper read only `technologies` for jobs and internships, so those technologies were lost
 * between the parse and the editor's Technologies field. Projects already fall back to `tech_stack`; jobs and
 * internships now do the same.
 */
import { describe, expect, it } from "vitest";
import { mapParserOutputToBuilderData } from "@/utils/resumeMappers";

const job = (extra: Record<string, unknown>) => ({
  experience: [{ company: "Acme", role: "Backend Engineer", start_date: "Jan 2022", end_date: "Mar 2023", ...extra }],
});
const internship = (extra: Record<string, unknown>) => ({
  internships: [{ company: "Acme", role: "Intern", start_date: "Jun 2022", end_date: "Aug 2022", ...extra }],
});

describe("job technologies from the parser", () => {
  it("reads tech_stack when the job has no technologies", () => {
    const mapped = mapParserOutputToBuilderData(job({ tech_stack: ["Python", "FastAPI", "MongoDB"] }));

    expect(mapped.workExperience?.[0].technologies).toEqual(["Python", "FastAPI", "MongoDB"]);
  });

  it("reads a comma-separated tech_stack and the camelCase spelling", () => {
    expect(mapParserOutputToBuilderData(job({ tech_stack: "Python, FastAPI" })).workExperience?.[0].technologies)
      .toEqual(["Python", "FastAPI"]);
    expect(mapParserOutputToBuilderData(job({ techStack: ["Redis"] })).workExperience?.[0].technologies)
      .toEqual(["Redis"]);
  });

  it("falls back to tech_stack when technologies is present but empty", () => {
    const mapped = mapParserOutputToBuilderData(job({ technologies: [], tech_stack: ["Docker"] }));

    expect(mapped.workExperience?.[0].technologies).toEqual(["Docker"]);
  });

  it("keeps technologies when both are present (the builder's own field wins)", () => {
    const mapped = mapParserOutputToBuilderData(job({ technologies: ["Go"], tech_stack: ["Python"] }));

    expect(mapped.workExperience?.[0].technologies).toEqual(["Go"]);
  });

  it("is empty when the job has neither", () => {
    expect(mapParserOutputToBuilderData(job({})).workExperience?.[0].technologies).toEqual([]);
  });
});

describe("internship technologies from the parser", () => {
  it("reads tech_stack when the internship has no technologies", () => {
    const mapped = mapParserOutputToBuilderData(internship({ tech_stack: ["React", "Node.js"] }));

    expect(mapped.internships?.[0].technologies).toEqual(["React", "Node.js"]);
  });

  it("keeps technologies when both are present", () => {
    const mapped = mapParserOutputToBuilderData(internship({ technologies: ["Go"], tech_stack: ["Python"] }));

    expect(mapped.internships?.[0].technologies).toEqual(["Go"]);
  });

  it("is empty when the internship has neither", () => {
    expect(mapParserOutputToBuilderData(internship({})).internships?.[0].technologies).toEqual([]);
  });
});

describe("project technologies are unchanged", () => {
  it("still read technologies first, then tech_stack", () => {
    const mapped = mapParserOutputToBuilderData({
      projects: [
        { title: "A", technologies: ["Go"], tech_stack: ["Python"] },
        { title: "B", tech_stack: ["Rust"] },
      ],
    });

    expect(mapped.projects?.map((p) => p.technologies)).toEqual([["Go"], ["Rust"]]);
  });
});
