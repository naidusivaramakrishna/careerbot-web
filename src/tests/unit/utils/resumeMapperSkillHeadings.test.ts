/**
 * Skill groups when the parser supplies the heading the candidate wrote (`category_display`).
 *
 * careerbot-ai PRs #591, #625 and #633 read skills grids and take a category from the resume's own heading more
 * often, so more skills now carry a `category_display`. A skill with a heading and a skill with only the category
 * slug must still land in one group, and a skill listed under two headings must appear under both.
 */
import { describe, expect, it } from "vitest";
import { mapParserOutputToBuilderData } from "@/modules/candidate-features/resume-core/resumeMappers";

type Group = { name: string; skills: string[] };
const groupsOf = (technical_skills: unknown[]): Array<[string, string[]]> => {
  const mapped = mapParserOutputToBuilderData({ technical_skills });
  const custom = (mapped.categorizedSkills as { custom_categories?: Group[] } | undefined)?.custom_categories ?? [];
  return custom.map((group) => [group.name, group.skills]);
};

describe("skill groups with author headings", () => {
  it("puts a skill that has a heading and one that has only the slug into the same group", () => {
    expect(groupsOf([
      { skill: "HTML", category: "web_technologies", category_display: ["Web Technologies"] },
      { skill: "CSS", category: "web_technologies" },
    ])).toEqual([["Web Technologies", ["HTML", "CSS"]]]);
  });

  it("lists a skill under every heading it was written under", () => {
    expect(groupsOf([
      { skill: "Python", category: "programming_language", category_display: ["Languages", "Backend"] },
      { skill: "SQL", category: "databases", category_display: ["Databases"] },
    ])).toEqual([
      ["Languages", ["Python"]],
      ["Backend", ["Python"]],
      ["Databases", ["SQL"]],
    ]);
  });

  it("falls back to the slug when there is no heading", () => {
    expect(groupsOf([{ skill: "Docker", category: "devops_tools" }])).toEqual([["Devops Tools", ["Docker"]]]);
  });
});
