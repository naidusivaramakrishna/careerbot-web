import React, { useEffect, useRef, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import ConfirmDialog from "../_components/editor/ConfirmDialog";
import SkillForm from "../_components/editor/SkillForm";
import { ADD_BUTTON } from "../_components/editor/BulletList";
import type { ItemAction } from "../_components/editor/ItemActions";
import { useResume, type CustomCategory, type ResumeData } from "../_context/ResumeContext";
import { findSkillCategory, getSkillsForDomain, skillCategoryApiName, type SkillDomain } from "@/modules/candidate-features/resume-core/doors/domainSkills";
import { templateSkillCategoryLabel } from "../../templates/skillsFilterByDomain";
import { getSkillsEditorDomain } from "../../templates/_utils/activeTemplateDomain";
import { guessSkillCategory, NEW_CATEGORY, type CategoryOption } from "../_utils/skillCategoryGuess";
import { builtInCategoryKey } from "../_utils/skillCategoryName";
import { skillKey, type ContentItem } from "../_utils/sectionContent";
import { setContentHidden } from "../_lib/hiddenContentStorage";
import { useSkillActions, type SkillTarget } from "./useSkillActions";
import { inCategoryOrder, savedOrder } from "../_utils/skillCategoryOrder";
import { updateResume } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { updateEnhancedResume } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import type { SaveLine } from "./useSaveLine";

interface Group {
  /** The category's key, or the id of one the user named. */
  id: string;
  label: string;
  target: SkillTarget;
  skills: string[];
}

interface Options {
  enhanced: boolean;
  /** For the unchecked skills of this resume. */
  owner: string | null;
  contextResumeId: string | null | undefined;
  /** Shared by every list of the editor. */
  line: SaveLine;
  /** The section whose list is open, and the one whose form is open. */
  openList: string | null;
  openForm: string | null;
}

const NOT_CATEGORIES = new Set(["custom_categories", "hidden_predefined_categories", "skill_id_map"]);

/** The categories that hold skills, as the resume keeps them. */
function skillGroupsOf(data: ResumeData): Group[] {
  const categorized = (data.categorizedSkills ?? {}) as unknown as Record<string, unknown>;
  const groups: Group[] = [];
  for (const [key, value] of Object.entries(categorized)) {
    if (NOT_CATEGORIES.has(key) || !Array.isArray(value) || !value.length) continue;
    groups.push({
      id: key,
      label: templateSkillCategoryLabel(key) || findSkillCategory(key)?.label || key,
      target: { key },
      skills: value.filter((skill): skill is string => typeof skill === "string"),
    });
  }
  for (const custom of (categorized.custom_categories ?? []) as CustomCategory[]) {
    if (custom?.name && custom.skills?.length) {
      groups.push({ id: custom.id, label: custom.name, target: { name: custom.name }, skills: custom.skills });
    }
  }
  return groups;
}

type Choice = CategoryOption & { target: SkillTarget };

/** "Cloud & DevOps" and "Cloud devops" are one category. */
const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Where a skill goes when the user names a new category: a category already offered under that name, or one of the
 * built-in ones it means, so that no second line appears for it; otherwise a new one of the user's own.
 */
function newChoice(name: string, choices: Choice[]): Choice {
  const key = builtInCategoryKey(name);
  const known = choices.find((choice) => plain(choice.label) === plain(name) || choice.id === key);
  if (known) return known;
  return key ? { id: key, label: name, target: { key } } : { id: `custom_backend_${name}`, label: name, target: { name } };
}

/**
 * The categories a new skill can go to, as the Skills form offers them: the template's own (not the ones the user
 * removed), any other that holds skills, and the user's own. An enhanced resume's form shows only the latter, unless it
 * has none yet.
 */
function choicesOf(data: ResumeData, groups: Group[], domain: string, enhanced: boolean): Choice[] {
  const removed = new Set(((data.categorizedSkills as unknown as Record<string, unknown> | undefined)?.hidden_predefined_categories ?? []) as string[]);
  const own = groups.filter((group) => "name" in group.target);
  // A category the resume already keeps under a name of its own ("Cloud devops") stands for the template's one: a new
  // skill joins that line instead of starting a second
  const named = new Set(own.map((group) => plain(group.label)));
  const builtIn: Choice[] = getSkillsForDomain(domain as SkillDomain)
    .filter((category) => !removed.has(category.key) && !named.has(plain(category.label)) && !named.has(plain(category.key)))
    .map((category) => ({ id: category.key, label: category.label, suggestions: category.suggestions, target: { key: category.key } }));
  const others: Choice[] = groups.filter((group) => !builtIn.some((choice) => choice.id === group.id))
    .map((group) => ({ id: group.id, label: group.label, suggestions: findSkillCategory(group.id)?.suggestions, target: group.target }));
  if (enhanced && own.length) return others.filter((choice) => "name" in choice.target);
  return [...builtIn, ...others];
}

/** Every skill the categories hold. */
const categorizedOf = (categorized: Record<string, unknown>): string[] => [
  ...Object.entries(categorized).flatMap(([key, value]) => (!NOT_CATEGORIES.has(key) && Array.isArray(value) ? value as string[] : [])),
  ...((categorized.custom_categories ?? []) as CustomCategory[]).flatMap((custom) => custom.skills ?? []),
];

/**
 * `data` with one category's skills changed, and the flat list of all skills kept in step. A skill only the flat list
 * holds (a resume whose skills came without categories) stays in it: the list shows it after the categories.
 */
function withSkills(data: ResumeData, group: Pick<Group, "id" | "target">, change: (skills: string[]) => string[]): ResumeData {
  const categorized = { ...(data.categorizedSkills ?? {}) } as unknown as Record<string, unknown>;
  const held = new Set(categorizedOf(categorized).filter((skill) => typeof skill === "string").map(skillKey));
  const uncategorized = (Array.isArray(data.skills) ? data.skills as unknown[] : [])
    .filter((skill): skill is string => typeof skill === "string" && !held.has(skillKey(skill)));
  const customs = (categorized.custom_categories ?? []) as CustomCategory[];
  if ("key" in group.target) {
    categorized[group.target.key] = change((categorized[group.target.key] as string[]) ?? []);
  } else {
    const { name } = group.target;
    const same = (custom: CustomCategory) => custom.id === group.id || custom.name === name;
    categorized.custom_categories = customs.some(same)
      ? customs.map((custom) => (same(custom) ? { ...custom, skills: change(custom.skills) } : custom))
      : [...customs, { id: group.id, name, skills: change([]) }];
  }
  const all = categorizedOf(categorized);
  const now = new Set(all.filter((skill) => typeof skill === "string").map(skillKey));
  const kept = uncategorized.filter((skill) => !now.has(skillKey(skill)));
  return { ...data, categorizedSkills: categorized as unknown as ResumeData["categorizedSkills"], skills: [...all, ...kept] };
}

/**
 * The skills as the editor lists them: each with Edit and Delete, and "Add Skill" under them. Both open a small form in
 * place of the list: Edit renames that skill; Add Skill takes one and puts it in the category its name belongs to,
 * which the user can change, also to a new category of their own.
 */
export function useSkillList({ enhanced, owner, contextResumeId, line, openList, openForm }: Options) {
  const { resumeData, setResumeData, bumpResumeSavedVersion } = useResume();
  const actions = useSkillActions(enhanced);
  // The skill in the form: `edited` is the one being renamed (null: a new one). `chosen`: the category the user
  // picked for a new one (until then the one its name belongs to is used); `named`: the name typed for a new category.
  const [typing, setTyping] = useState<{ edited: string | null; name: string; chosen: string | null; named: string } | null>(null);
  // The form belongs to the open Skills list
  useEffect(() => { if (openList !== "Skills" || openForm) setTyping(null); }, [openList, openForm]);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const groups = skillGroupsOf(resumeData);
  // A save answers after its turn: by then another resume may be open (its data replaces this one). Its change goes only
  // into the resume it was made on.
  const madeOn = resumeData.resume_id;
  const ofOwner = (data: ResumeData, change: () => ResumeData) => (data.resume_id === madeOn ? change() : data);
  const choices = choicesOf(resumeData, groups, getSkillsEditorDomain(owner), enhanced);
  const category = typing ? typing.chosen ?? guessSkillCategory(typing.name, choices) : "";

  const submit = () => {
    if (!typing || busy) return;
    const name = typing.name.replace(/\s+/g, " ").trim();
    const { edited } = typing;
    if (!name) return;
    if (name === edited) { setTyping(null); return; }
    if (groups.some((item) => item.skills.some((own) => skillKey(own) === skillKey(name) && own !== edited))) {
      toast.info("This skill is already on your resume.");
      return;
    }
    const named = typing.named.replace(/\s+/g, " ").trim();
    let choice: Choice | undefined;
    if (edited === null) choice = category === NEW_CATEGORY ? (named ? newChoice(named, choices) : undefined) : choices.find((item) => item.id === category);
    if (edited === null && !choice) return;
    setBusy(true);
    void line.run(async (_superseded, stillOpen) => {
      try {
        if (choice) {
          const { id, target } = choice;
          await actions.add(target, name, stillOpen);
          setResumeData((data) => ofOwner(data, () => withSkills(data, { id, target }, (skills) => (skills.includes(name) ? skills : [...skills, name]))));
        } else {
          // Every category that holds it, in its place
          for (const group of groups.filter((item) => item.skills.includes(edited!))) {
            await actions.rename(group.target, edited!, name, stillOpen);
            setResumeData((data) => ofOwner(data, () => withSkills(data, group, (skills) => skills.map((skill) => (skill === edited ? name : skill)))));
          }
          setContentHidden(owner, contextResumeId, skillKey(edited!), false);
        }
        // A skill typed again is printed, whatever was unchecked under its name before
        setContentHidden(owner, contextResumeId, skillKey(name), false);
        setTyping(null);
      } catch {
        // The refusal was shown; the typed name stays for another try
      } finally {
        setBusy(false);
      }
    });
  };

  /** Removes the skill from every category that holds it (the list shows it once). */
  const remove = (key: string) => {
    setConfirm(null);
    const found = groups.flatMap((group) => group.skills.filter((own) => skillKey(own) === key).map((own) => ({ group, own })));
    if (!found.length || busy) return;
    setBusy(true);
    void line.run(async (_superseded, stillOpen) => {
      try {
        for (const { group, own } of found) {
          await actions.remove(group.target, own, stillOpen);
          setResumeData((data) => ofOwner(data, () => withSkills(data, group, (skills) => skills.filter((skill) => skill !== own))));
        }
        setContentHidden(owner, contextResumeId, key, false);
      } catch {
        // The refusal was shown; what was not removed stays listed
      } finally {
        setBusy(false);
      }
    });
  };

  /** Opens the small form for a new skill. */
  const add = () => setTyping({ edited: null, name: "", chosen: null, named: "" });

  const asked = confirm ? groups.flatMap((group) => group.skills).find((skill) => skillKey(skill) === confirm) : undefined;

  /** The categories as the editor lists them: in the user's order. */
  const ordered = inCategoryOrder(groups, (group) => [group.id, group.label], resumeData.skillCategoryOrder);

  /**
   * The rows on screen, in the places a drag counts them: a category whose skills are all listed in an earlier row, or
   * are all blank (the list leaves those out), has none of its own.
   */
  const shownSkills = new Set<string>();
  const rows = ordered.flatMap((group) => {
    const keys = group.skills.filter((skill) => skill.trim()).map(skillKey)
      .filter((key) => !shownSkills.has(key) && Boolean(shownSkills.add(key)));
    return keys.length ? [{ group, id: group.id, label: group.label, keys }] : [];
  });

  // For the order's saves: the moves made, the ones not answered yet, and the order the server last accepted
  // (per resume: one opened while another's moves wait keeps its own)
  const moves = useRef(new Map<string | undefined, { made: number; pending: number; accepted: string[] | undefined }>());

  /** A category row dragged from one place to another: shown at once, then saved; put back if the save fails. */
  const move = (from: number, to: number) => {
    const moved = rows[from]?.group;
    const target = rows[to]?.group;
    if (!moved || !target || moved === target) return;
    const next = ordered.filter((group) => group !== moved);
    next.splice(next.indexOf(target) + (to > from ? 1 : 0), 0, moved);
    const order = savedOrder(next.map((group) => ("key" in group.target
      ? [group.target.key, skillCategoryApiName(group.target.key), group.label]
      : [group.target.name, group.label])));
    const state = moves.current.get(madeOn) ?? { made: 0, pending: 0, accepted: undefined };
    moves.current.set(madeOn, state);
    if (!state.pending) state.accepted = resumeData.skillCategoryOrder;
    const turn = ++state.made;
    state.pending += 1;
    setResumeData((data) => ({ ...data, skillCategoryOrder: order }));
    void line.run(async (superseded, stillOpen) => {
      try {
        if (enhanced) await updateEnhancedResume(resumeData.resume_id!, { enhanced_sections: {}, skill_category_order: order }, { superseded });
        // An ordinary save: an autosave would turn a completed resume back into a draft
        else await updateResume(resumeData.resume_id!, { skillCategoryOrder: order });
        state.accepted = order;
        if (stillOpen()) bumpResumeSavedVersion();
      } catch {
        // A later move is on its way and carries the whole order
        if (turn !== state.made) return;
        // Another resume was opened since, and this one again: what it shows was read after that and may hold a newer
        // order (the resume's id alone cannot tell the two openings apart), which this older one must not replace
        if (stillOpen()) {
          const accepted = state.accepted;
          setResumeData((data) => ofOwner(data, () => ({ ...data, skillCategoryOrder: accepted })));
        }
        toast.error("The new category order could not be saved.");
      } finally {
        state.pending -= 1;
      }
    });
  };

  return {
    /** The category rows in order, each with the keys of the skills it shows (a skill shows once, in its first row). */
    rows: rows.map(({ id, label, keys }) => ({ id, label, keys })),
    move,
    /** The buttons of one skill; `openSection` opens the Skills form, for a skill no category holds. */
    actionsFor: (item: ContentItem, openSection: () => void): { actions: ItemAction[] } => {
      const own = groups.flatMap((group) => group.skills).find((skill) => skillKey(skill) === item.key);
      return {
        actions: [
          {
            label: `Edit ${item.label}`,
            icon: <Pencil size={14} aria-hidden="true" />,
            onClick: () => (own ? setTyping({ edited: own, name: own, chosen: null, named: "" }) : openSection()),
          },
          // A skill no category holds cannot be named to the server: it is removed in the form
          ...(own ? [{ label: `Delete ${item.label}`, icon: <Trash2 size={14} aria-hidden="true" />, onClick: () => setConfirm(item.key), danger: true }] : []),
        ],
      };
    },
    /** The form shown in place of the list; null while none is open. */
    form: typing ? (
      <SkillForm
        name={typing.name}
        onName={(name) => setTyping({ ...typing, name })}
        categories={typing.edited === null ? choices : undefined}
        category={category}
        onCategory={(chosen) => setTyping({ ...typing, chosen })}
        newCategory={typing.named}
        onNewCategory={(named) => setTyping({ ...typing, named })}
        busy={busy}
        onCancel={() => setTyping(null)}
        onSave={submit}
      />
    ) : null,
    /** Opens the small form for a new skill (the empty Skills section's Add button too). */
    add,
    addButton: (
      <button type="button" className={`${ADD_BUTTON} mt-3 w-full py-2`} onClick={add}>
        <Plus size={14} aria-hidden="true" />Add Skill
      </button>
    ),
    dialog: confirm && asked ? (
      <ConfirmDialog
        title="Delete skill?"
        message={`This removes "${asked}" from your resume.`}
        confirmLabel="Delete"
        onCancel={() => setConfirm(null)}
        onConfirm={() => remove(confirm)}
      />
    ) : null,
  };
}
