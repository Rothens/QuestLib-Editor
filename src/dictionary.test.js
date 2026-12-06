import { SAMPLE_DICTIONARY, describe as describeId, nameOf, parseDictionary, resolve, sectionOfType, sizeOf } from "./dictionary";

const parse = (value) => parseDictionary(JSON.stringify(value));

test("a dictionary maps ids to names per section, and every section is optional", () => {
  const d = parse({ npcs: { 10: " Baker " } });
  expect(d.npcs).toEqual({ 10: "Baker" });
  expect(d.items).toEqual({});
  expect(sizeOf(d)).toBe(1);
  expect(nameOf(d, "npcs", 10)).toBe("Baker");
  expect(nameOf(d, "npcs", 11)).toBeUndefined();
  expect(describeId(d, "npcs", 10)).toBe("Baker (10)");
  expect(describeId(d, "npcs", 11)).toBe("11");
});

test("a byte order mark is tolerated", () => {
  expect(parseDictionary("﻿" + JSON.stringify({ items: { 1: "Gem" } })).items).toEqual({ 1: "Gem" });
});

test.each([
  ["not an object", []],
  ["an unknown section", { npc: {} }],
  ["a section that is not an object", { npcs: [] }],
  ["an id that is not a number", { npcs: { ten: "A" } }],
  ["an empty name", { npcs: { 1: " " } }],
  ["a name that is not text", { npcs: { 1: 5 } }],
  ["one name for two ids, whatever the case", { npcs: { 1: "Tom", 2: "tom " } }],
])("%s is rejected", (_, value) => {
  expect(() => parse(value)).toThrow();
});

test("the same name may exist in different sections", () => {
  expect(sizeOf(parse({ npcs: { 1: "Wolf" }, monsters: { 2: "Wolf" } }))).toBe(2);
});

describe("resolving what was typed", () => {
  const d = parse({ npcs: { 10: "Baker Tom" }, items: { 5: "Gem" } });

  test("numbers are ids, with or without a name", () => {
    expect(resolve(d, "npcs", "10")).toEqual({ id: 10 });
    expect(resolve(d, "npcs", " 99 ")).toEqual({ id: 99 });
  });

  test("names are found in their own section only", () => {
    expect(resolve(d, "npcs", "baker tom")).toEqual({ id: 10 });
    expect(resolve(d, "npcs", "Baker Tom (10)")).toEqual({ id: 10 });
    expect(resolve(d, "npcs", "Gem").error).toContain("not a name in the dictionary");
    expect(resolve(d, "items", "Gem")).toEqual({ id: 5 });
  });

  test("without a section a name is just not a number", () => {
    expect(resolve(d, "places", "Mill").error).toContain("not a number");
    expect(resolve(d, "npcs", "").error).toBeTruthy();
  });
});

test("objective types choose the section", () => {
  expect(["KILL", "GATHER", "USE", "VISIT", "TALK"].map(sectionOfType)).toEqual(["monsters", "items", "items", "places", "npcs"]);
  expect([0, 1, 2, 3, 4].map(sectionOfType)).toEqual(["monsters", "items", "items", "places", "npcs"]);
  expect(sectionOfType("DANCE")).toBeUndefined();
});

test("the sample dictionary is valid and names everything in the sample quests", () => {
  const d = parseDictionary(JSON.stringify(SAMPLE_DICTIONARY));
  const quests = require("../public/sample-quests.json");
  quests.forEach((q) => {
    (q.questgivers || []).forEach((id) => expect(nameOf(d, "npcs", id)).toBeTruthy());
    q.required.forEach((r) => expect(nameOf(d, sectionOfType(r.type), r.id)).toBeTruthy());
  });
});
