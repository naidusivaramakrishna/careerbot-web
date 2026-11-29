/**
 * What a section with nothing in it yet says when it is opened in the editor, and what its button is called. A section
 * that has data shows that instead.
 */
import { ENTRY_SECTIONS } from "./entrySections";

export interface EmptySectionText {
  message: string;
  addLabel: string;
}

const MESSAGES: Record<string, string> = {
  "Personal Info": "No personal details added yet. Add your personal details so employers can reach you.",
  "Professional Summary": "No summary added yet. Add a summary to introduce yourself to employers.",
  "Skills": "No skills added yet. Add your skills to show what you can do.",
  "Declaration": "No declaration added yet. Add a declaration to confirm your details.",
  "Education": "No education added yet. Add your education to show your qualifications.",
  "Work Experience": "No work experience added yet. Add your work experience to show what you have done.",
  "Internships": "No internships added yet. Add your internships to show your practical experience.",
  "Projects": "No projects added yet. Add your projects to show your hands-on work.",
  "Certifications": "No certifications added yet. Add your certifications to showcase your achievements.",
  "Achievements": "No achievements added yet. Add your achievements to show what sets you apart.",
  "Awards": "No awards added yet. Add your awards to show the recognition you have received.",
  "Volunteering": "No volunteering added yet. Add your volunteering to show your community work.",
  "Publications": "No publications added yet. Add your publications to show your published work.",
  "Patents": "No patents added yet. Add your patents to show your inventions.",
  "References": "No references added yet. Add people who can speak about your work.",
  "Hobbies": "No hobbies added yet. Add your hobbies to show your personality.",
  "Interests": "No interests added yet. Add your interests to show what you care about.",
  "Languages": "No languages added yet. Add the languages you know.",
  "Service Record": "No service record added yet. Add your service record to show your service history.",
  "Vessels Operated": "No vessels added yet. Add the vessels you have operated.",
  "Ports Experience": "No port experience added yet. Add the ports you have worked at.",
  "Sea Service Record": "No sea service record added yet. Add your sea service to show your time at sea.",
  "Maritime Certifications": "No maritime certifications added yet. Add your maritime certifications to show your qualifications.",
  "Research Grants": "No research grants added yet. Add your research grants to show your funded work.",
  "Editorial Activities": "No editorial activities added yet. Add your editorial work.",
  "Conference Presentations": "No conference presentations added yet. Add the talks you have given.",
  "Licenses and Credentials": "No licenses added yet. Add your licenses to show your credentials.",
  "Certificates and Clearances": "No certificates added yet. Add your certificates and clearances to show your credentials.",
  "Bar Admissions and Licenses": "No bar admissions added yet. Add your bar admissions and licenses.",
};

const BUTTONS: Record<string, string> = {
  "Personal Info": "Add Personal Details",
  "Professional Summary": "Add Summary",
  "Skills": "Add Skills",
  "Declaration": "Add Declaration",
};

/** `title` is the section's name as the list shows it (a user's own section has no text of its own). */
export function emptySectionText(section: string, title: string): EmptySectionText {
  // A fresher template calls the summary "Objective"
  if (section === "Professional Summary" && title === "Objective") {
    return { message: "No objective added yet. Add an objective to introduce yourself to employers.", addLabel: "Add Objective" };
  }
  return {
    message: MESSAGES[section] ?? `Nothing added to ${title} yet. Add your details to this section.`,
    addLabel: ENTRY_SECTIONS[section]?.addLabel ?? BUTTONS[section] ?? "Add Details",
  };
}
