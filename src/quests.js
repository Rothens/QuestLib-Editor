// The quest file format and the editing rules, free of React. The checks mirror the strict loader of QuestLib 2.0.

export const REQUEST_TYPES = [
  { value: 0, label: "KILL" },
  { value: 1, label: "GATHER" },
  { value: 2, label: "USE" },
  { value: 3, label: "VISIT" },
  { value: 4, label: "TALK" },
];

const QUEST_FIELDS = [
  "id", "description", "ongoing", "onfinished", "questgivers", "prerequisites", "required",
  "pre_dialog_lines", "pre_dialogue_lines", "quest_rewards", "xp_reward",
  "manual_turn_in", "turn_in_npcs", "repeatable",
];
const OBJECTIVE_FIELDS = ["id", "type", "count"];
const TEXTS = ["description", "ongoing", "onfinished"];
const NUMBER_LISTS = ["questgivers", "prerequisites", "quest_rewards", "turn_in_npcs"];
const LINE_LISTS = ["pre_dialog_lines", "pre_dialogue_lines"];

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const missing = (v) => v === undefined || v === null;

// Files may give an objective type as a number or by name.
export const typeIndex = (type) => {
  const found = REQUEST_TYPES.find((t) => t.value === type || t.label === type);
  return found ? found.value : -1;
};

export const typeLabel = (type) => {
  const i = typeIndex(type);
  return i >= 0 ? REQUEST_TYPES[i].label : `unknown (${type})`;
};

export const sameObjective = (a, b) => a.id === b.id && typeIndex(a.type) === typeIndex(b.type);

export const nextId = (quests) => (quests.length === 0 ? 1 : Math.max(...quests.map((q) => q.id)) + 1);

// Reads a quest file. Throws if the editor cannot work with it at all; everything else is reported by findProblems.
export function parseQuestFile(text) {
  const data = JSON.parse(text.replace(/^﻿/, ""));
  if (!Array.isArray(data)) throw new Error("The file must contain a list of quests.");
  const ids = new Set();
  data.forEach((q, i) => {
    const where = `Quest #${i + 1} in the file`;
    if (!isObject(q)) throw new Error(`${where} is not an object.`);
    if (!Number.isInteger(q.id)) throw new Error(`${where} has no integer id.`);
    if (ids.has(q.id)) throw new Error(`Quest id ${q.id} is used twice.`);
    ids.add(q.id);
    TEXTS.forEach((f) => {
      if (!missing(q[f]) && typeof q[f] !== "string") throw new Error(`Quest ${q.id}: ${f} must be text.`);
    });
    [...NUMBER_LISTS, ...LINE_LISTS, "required"].forEach((f) => {
      if (!missing(q[f]) && !Array.isArray(q[f])) throw new Error(`Quest ${q.id}: ${f} must be a list.`);
    });
    if ((q.required || []).some((r) => !isObject(r))) throw new Error(`Quest ${q.id}: every requirement must be an object.`);
  });
  return data;
}

// Ids of the quests that can reach themselves through their prerequisites.
function inCycle(quests) {
  const byId = new Map(quests.map((q) => [q.id, q]));
  return new Set(
    quests
      .filter((start) => {
        const seen = new Set();
        const open = [...(start.prerequisites || [])];
        while (open.length) {
          const id = open.pop();
          if (id === start.id) return true;
          if (!seen.has(id) && byId.has(id)) {
            seen.add(id);
            open.push(...(byId.get(id).prerequisites || []));
          }
        }
        return false;
      })
      .map((q) => q.id),
  );
}

// Everything QuestLib 2.0 would reject, as [{questId, message}].
export function findProblems(quests) {
  const problems = [];
  const ids = new Set(quests.map((q) => q.id));
  const cyclic = inCycle(quests);
  quests.forEach((q) => {
    const add = (message) => problems.push({ questId: q.id, message });
    Object.keys(q).filter((k) => !QUEST_FIELDS.includes(k)).forEach((k) => add(`unknown field "${k}"`));
    if (LINE_LISTS.every((f) => has(q, f))) add("uses both pre_dialog_lines and pre_dialogue_lines");
    NUMBER_LISTS.forEach((f) => {
      if ((q[f] || []).some((v) => !Number.isInteger(v))) add(`${f} must contain whole numbers`);
    });
    LINE_LISTS.forEach((f) => {
      if ((q[f] || []).some((v) => typeof v !== "string")) add(`${f} must contain text`);
    });
    if (!missing(q.xp_reward) && !Number.isInteger(q.xp_reward)) add("xp_reward must be a whole number");
    ["manual_turn_in", "repeatable"].forEach((f) => {
      if (!missing(q[f]) && typeof q[f] !== "boolean") add(`${f} must be true or false`);
    });
    if ((q.turn_in_npcs || []).length && q.manual_turn_in !== true) add("turn_in_npcs needs manual_turn_in");

    const objectives = q.required || [];
    if (!objectives.length) add("has no requirements");
    objectives.forEach((r, i) => {
      Object.keys(r).filter((k) => !OBJECTIVE_FIELDS.includes(k)).forEach((k) => add(`requirement has unknown field "${k}"`));
      if (!Number.isInteger(r.id)) add("requirement subject id must be a whole number");
      if (typeIndex(r.type) < 0) add(`unknown requirement type ${JSON.stringify(r.type)}`);
      if (!Number.isInteger(r.count) || r.count < 1) add("requirement count must be at least 1");
      if (objectives.findIndex((o) => sameObjective(o, r)) < i) add(`requirement ${typeLabel(r.type)} ${r.id} is listed twice`);
    });

    const prerequisites = q.prerequisites || [];
    prerequisites.forEach((p, i) => {
      if (!ids.has(p)) add(`requires quest ${p}, which does not exist`);
      if (prerequisites.indexOf(p) < i) add(`prerequisite ${p} is listed twice`);
    });
    if (cyclic.has(q.id)) add("is part of a prerequisite cycle, so it can never unlock");
  });
  return problems;
}

export const emptyForm = (id) => ({
  id,
  description: "",
  ongoing: "",
  onfinished: "",
  questgivers: [],
  prerequisites: [],
  required: [],
  pre_dialogue_lines: [],
  quest_rewards: [],
  xp_reward: "",
  manual_turn_in: false,
  turn_in_npcs: [],
  repeatable: false,
});

const linesKey = (quest) => (has(quest, "pre_dialog_lines") ? "pre_dialog_lines" : "pre_dialogue_lines");

export const toForm = (quest) => ({
  id: quest.id,
  description: quest.description || "",
  ongoing: quest.ongoing || "",
  onfinished: quest.onfinished || "",
  questgivers: quest.questgivers || [],
  prerequisites: quest.prerequisites || [],
  required: quest.required || [],
  pre_dialogue_lines: quest[linesKey(quest)] || [],
  quest_rewards: quest.quest_rewards || [],
  xp_reward: missing(quest.xp_reward) ? "" : quest.xp_reward,
  manual_turn_in: quest.manual_turn_in === true,
  turn_in_npcs: quest.turn_in_npcs || [],
  repeatable: quest.repeatable === true,
});

// Builds the quest to store. Fields the form does not know are kept, and optional fields are not invented, so that saving an unchanged
// quest leaves it as it was.
export function fromForm(original, form) {
  const quest = { ...(original || {}), id: form.id };
  const put = (key, value, empty) => {
    if (!empty) quest[key] = value;
    else if (original && has(original, key)) quest[key] = value;
  };
  put("description", form.description, original && form.description === "");
  put("ongoing", form.ongoing, original && form.ongoing === "");
  put("onfinished", form.onfinished, original && form.onfinished === "");
  put("questgivers", form.questgivers, original && form.questgivers.length === 0);
  put("prerequisites", form.prerequisites, original && form.prerequisites.length === 0);
  quest.required = form.required;

  const key = linesKey(original || {});
  put(key, form.pre_dialogue_lines, form.pre_dialogue_lines.length === 0);
  if (key === "pre_dialog_lines") delete quest.pre_dialogue_lines;

  put("quest_rewards", form.quest_rewards, form.quest_rewards.length === 0);
  if (form.xp_reward === "") delete quest.xp_reward;
  else quest.xp_reward = Number(form.xp_reward);

  // Only written when switched on: older QuestLib versions reject unknown fields.
  if (form.manual_turn_in) quest.manual_turn_in = true;
  else delete quest.manual_turn_in;
  if (form.manual_turn_in && form.turn_in_npcs.length) quest.turn_in_npcs = form.turn_in_npcs;
  else delete quest.turn_in_npcs;
  if (form.repeatable) quest.repeatable = true;
  else delete quest.repeatable;
  return quest;
}

// Applies the form to the list. editingId is the quest being edited, or null for a new one. Returns {quests} or {error}.
export function saveForm(quests, form, editingId) {
  const original = quests.find((q) => q.id === editingId);
  const missing = [];
  if (!Number.isInteger(form.id)) missing.push("a Quest ID (a whole number)");
  if (!original && !form.description) missing.push("a Description");
  if (!form.required.length) missing.push("at least one Requirement");
  if (missing.length) return { error: `This quest still needs ${missing.join(", ")}.` };
  if (quests.some((q) => q !== original && q.id === form.id)) {
    return { error: `Quest ID ${form.id} is already used by another quest.` };
  }
  if (form.xp_reward !== "" && !Number.isInteger(Number(form.xp_reward))) {
    return { error: "The XP reward must be a whole number." };
  }
  const saved = fromForm(original, form);
  let result = original ? quests.map((q) => (q === original ? saved : q)) : [...quests, saved];
  if (original && original.id !== saved.id) {
    // renaming: everything that required the old id now requires the new one
    result = result.map((q) =>
      (q.prerequisites || []).includes(original.id)
        ? { ...q, prerequisites: q.prerequisites.map((p) => (p === original.id ? saved.id : p)) }
        : q,
    );
  }
  // Refuse to introduce problems; ones the file already had stay visible in the list but do not block unrelated edits.
  const before = new Set(findProblems(quests).filter((p) => original && p.questId === original.id).map((p) => p.message));
  const added = findProblems(result).filter((p) => p.questId === saved.id && !before.has(p.message));
  if (added.length) return { error: `Quest ${saved.id} ${added.map((p) => p.message).join("; ")}.` };
  return { quests: result };
}

export const removeQuest = (quests, id) =>
  quests
    .filter((q) => q.id !== id)
    .map((q) =>
      (q.prerequisites || []).includes(id) ? { ...q, prerequisites: q.prerequisites.filter((p) => p !== id) } : q,
    );
