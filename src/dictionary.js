// A dictionary gives names to the numeric ids of your game, so that quests can be written with names. It is only an aid of the
// editor: quest files always contain ids.

export const SECTIONS = [
  { key: "npcs", label: "NPC" },
  { key: "items", label: "Item" },
  { key: "monsters", label: "Monster" },
  { key: "places", label: "Place" },
];

// Which section names the subject of an objective. Types may be numbers or names, as in the quest file.
const SECTION_OF_TYPE = { 0: "monsters", 1: "items", 2: "items", 3: "places", 4: "npcs", KILL: "monsters", GATHER: "items", USE: "items", VISIT: "places", TALK: "npcs" };
export const sectionOfType = (type) => SECTION_OF_TYPE[type];

export const EMPTY_DICTIONARY = { npcs: {}, items: {}, monsters: {}, places: {} };

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Reads a dictionary file: { "npcs": { "10": "Baker" }, "items": {...}, "monsters": {...}, "places": {...} }.
// Every section is optional. Throws an Error that says what is wrong.
export function parseDictionary(text) {
  const data = JSON.parse(text.replace(/^﻿/, ""));
  if (!isObject(data)) throw new Error("The dictionary must be an object with the sections npcs, items, monsters and places.");
  const unknown = Object.keys(data).filter((k) => !SECTIONS.some((s) => s.key === k));
  if (unknown.length) throw new Error(`Unknown section "${unknown[0]}". The sections are npcs, items, monsters and places.`);

  const dictionary = { npcs: {}, items: {}, monsters: {}, places: {} };
  SECTIONS.forEach(({ key }) => {
    if (data[key] === undefined) return;
    if (!isObject(data[key])) throw new Error(`"${key}" must be an object of the form { "10": "Name" }.`);
    Object.entries(data[key]).forEach(([id, name]) => {
      if (!/^-?\d+$/.test(id)) throw new Error(`"${key}": the id "${id}" is not a whole number.`);
      if (typeof name !== "string" || !name.trim()) throw new Error(`"${key}": the name of ${id} must be text.`);
      const clash = Object.entries(dictionary[key]).find(([, other]) => sameName(other, name));
      if (clash) throw new Error(`"${key}": the name "${name.trim()}" is used for both ${clash[0]} and ${id}.`);
      dictionary[key][Number(id)] = name.trim();
    });
  });
  return dictionary;
}

export const sizeOf = (dictionary) => SECTIONS.reduce((sum, { key }) => sum + Object.keys(dictionary[key] || {}).length, 0);

export const hasSection = (dictionary, section) => Boolean(section) && Object.keys((dictionary || {})[section] || {}).length > 0;

export const nameOf = (dictionary, section, id) => (dictionary && section && dictionary[section] ? dictionary[section][id] : undefined);

// "Baker (10)", or just "10" when the id has no name.
export const describe = (dictionary, section, id) => {
  const name = nameOf(dictionary, section, id);
  return name ? `${name} (${id})` : String(id);
};

// Turns what the user typed into an id. A number is taken as it is; anything else must be a name of the section, written as "Baker" or
// "Baker (10)". Returns {id} or {error}.
export function resolve(dictionary, section, text) {
  const typed = String(text ?? "").trim();
  if (typed === "") return { error: "Nothing was entered." };
  if (/^-?\d+$/.test(typed)) return { id: Number(typed) };
  const entries = Object.entries((dictionary || {})[section] || {});
  const bare = typed.replace(/\s*\(-?\d+\)$/, "");
  const found = entries.find(([, name]) => sameName(name, typed)) || entries.find(([, name]) => sameName(name, bare));
  if (found) return { id: Number(found[0]) };
  return { error: entries.length ? `"${typed}" is not a name in the dictionary. Enter an id, or pick one of the suggestions.` : `"${typed}" is not a number.` };
}

// The names offered while typing: [{id, name}].
export const suggestions = (dictionary, section) =>
  Object.entries((dictionary || {})[section] || {}).map(([id, name]) => ({ id: Number(id), name }));

// A dictionary that fits public/sample-quests.json, offered as a download so that the format can be seen.
export const SAMPLE_DICTIONARY = {
  npcs: {
    101: "Elder Mira",
    102: "Baker Tom",
    103: "Captain Hale",
    104: "Scout Rhea",
    105: "Blacksmith Ode",
    106: "Hunter Finn",
    107: "Healer Lin",
    108: "Guard Dax",
    109: "Merchant Pell",
    110: "Innkeeper Sol",
    201: "Old Hermit",
    701: "Ferryman",
    1001: "Mayor Brandt",
  },
  items: {
    55: "Healing Potion",
    301: "Firewood",
    502: "Iron Ore",
    901: "Healing Herb",
  },
  monsters: {
    401: "Goblin",
    601: "Wolf",
    801: "Bandit",
  },
  places: {
    501: "North Watchtower",
    902: "Old Mill",
    1002: "Mountain Pass",
  },
};
