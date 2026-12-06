import { render, screen, fireEvent, act, cleanup, within } from "@testing-library/react";
import App, { STORAGE_KEY, DICTIONARY_KEY } from "./App";
import { SAMPLE_DICTIONARY } from "./dictionary";

let exported;
const RealBlob = global.Blob;

beforeEach(() => {
  localStorage.clear();
  window.confirm = jest.fn(() => true);
  global.Blob = class {
    constructor(parts) {
      exported = parts.join("");
    }
  };
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => {};
  HTMLAnchorElement.prototype.click = () => {};
});
afterEach(() => {
  cleanup();
  global.Blob = RealBlob;
});

const quest = (id, extra = {}) => ({
  id,
  description: `Quest ${id}`,
  required: [{ id: 100 + id, type: 0, count: 1 }],
  prerequisites: [],
  ...extra,
});

// Messages appear next to what they are about, as role="alert". Reads one and dismisses it.
const takeAlert = () => {
  const alert = screen.getByRole("alert");
  const text = alert.textContent;
  const dismiss = within(alert).queryByLabelText("Dismiss message");
  if (dismiss) fireEvent.click(dismiss);
  return text;
};
const deleteButton = (view, id) => listItem(view, id).querySelector(`button[aria-label="Delete quest ${id}"]`);

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });

async function open(sample) {
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(sample) }));
  const view = render(<App />);
  await tick();
  return view;
}

const listItem = (view, id) =>
  Array.from(view.container.querySelectorAll("li.cursor-pointer")).find((li) => li.querySelector(".font-bold").textContent === `ID: ${id}`);
const field = (view, name) => view.container.querySelector(`[name="${name}"]`);
const type = (element, value) => fireEvent.change(element, { target: { value } });
const save = () => fireEvent.click(screen.getByText("Save Quest"));
const doExport = () => {
  fireEvent.click(screen.getByText("Save to JSON"));
  return JSON.parse(exported);
};
const requirePrerequisite = (view, id) => {
  const select = Array.from(view.container.querySelectorAll("select")).find((s) => s.textContent.startsWith("Select a quest"));
  type(select, String(id));
  fireEvent.click(select.parentElement.querySelector("button"));
};
const addRequirement = (view, subject) => {
  type(view.container.querySelector('input[placeholder="Subject ID"]'), String(subject));
  fireEvent.click(screen.getByText("+"));
};

async function load(view, content, name = "other.json") {
  const file = new RealBlob([content], { type: "application/json" });
  file.name = name;
  const input = view.container.querySelector('input[type="file"]');
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  fireEvent.change(input);
  await tick();
}

test("saving an unchanged quest leaves every field as it was", async () => {
  const original = quest(1, { quest_rewards: [5], xp_reward: 50, pre_dialog_lines: ["hi"], somethingElse: { a: 1 } });
  const v = await open([original]);
  fireEvent.click(listItem(v, 1));
  save();
  expect(doExport()[0]).toEqual(original);
});

test("changing an ID to a used one is refused", async () => {
  const v = await open([quest(1), quest(2)]);
  fireEvent.click(listItem(v, 1));
  type(field(v, "id"), "2");
  save();
  expect(takeAlert()).toContain("already used");
  expect(doExport()).toEqual([quest(1), quest(2)]);
});

test("a new quest cannot take over an existing ID", async () => {
  const v = await open([quest(1)]);
  type(field(v, "id"), "1");
  type(field(v, "description"), "Impostor");
  addRequirement(v, 7);
  save();
  expect(doExport()).toEqual([quest(1)]);
});

test("changing an ID renames the quest and the prerequisites pointing at it", async () => {
  const v = await open([quest(1), quest(2, { prerequisites: [1] })]);
  fireEvent.click(listItem(v, 1));
  type(field(v, "id"), "9");
  save();
  expect(doExport().map((q) => [q.id, q.prerequisites])).toEqual([[9, []], [2, [9]]]);
});

test("a graph node always opens the current version of the quest", async () => {
  const v = await open([quest(1), quest(2)]);
  fireEvent.click(listItem(v, 1));
  type(field(v, "description"), "Rewritten");
  save();
  act(() => {
    v.container.querySelector('g.node[data-id="1"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  expect(field(v, "description").value).toBe("Rewritten");
});

test("the graph follows prerequisite and text changes", async () => {
  const v = await open([quest(1), quest(2)]);
  fireEvent.click(listItem(v, 2));
  requirePrerequisite(v, 1);
  type(field(v, "description"), "Second");
  save();
  expect(v.container.querySelectorAll("svg g > line").length).toBe(1);
  expect(v.container.querySelector('g.node[data-id="2"]').textContent).toContain("Second");
});

test("a cycle cannot be created", async () => {
  const v = await open([quest(1, { prerequisites: [2] }), quest(2)]);
  fireEvent.click(listItem(v, 2));
  requirePrerequisite(v, 1);
  save();
  expect(takeAlert()).toContain("cycle");
  expect(doExport()[1].prerequisites).toEqual([]);
});

test("the same requirement cannot be added twice", async () => {
  const v = await open([quest(1)]);
  fireEvent.click(listItem(v, 1));
  addRequirement(v, 101);
  expect(takeAlert()).toContain("already requires");
  save();
  expect(doExport()[0].required.length).toBe(1);
});

test("a quest without a description and with named types is displayed and editable", async () => {
  const bare = { id: 1, required: [{ id: 1, type: "GATHER", count: 1 }] };
  const v = await open([bare]);
  fireEvent.click(listItem(v, 1));
  expect(screen.getByText("GATHER", { selector: "td" })).toBeTruthy();
  save();
  expect(doExport()[0]).toEqual(bare);
});

test("rewards, XP, turn-in and repeatable can be authored, and are omitted when unused", async () => {
  const v = await open([quest(1)]);
  fireEvent.click(listItem(v, 1));
  type(screen.getByLabelText("Item Rewards"), "55");
  fireEvent.click(screen.getByLabelText("Add to Item Rewards"));
  type(field(v, "xp_reward"), "200");
  fireEvent.click(screen.getByLabelText(/Must be turned in/));
  fireEvent.click(screen.getByLabelText(/Repeatable/));
  type(screen.getByLabelText(/^Turn In To/), "12");
  fireEvent.click(screen.getByLabelText(/^Add to Turn In To/));
  save();
  expect(doExport()[0]).toMatchObject({ quest_rewards: [55], xp_reward: 200, manual_turn_in: true, repeatable: true, turn_in_npcs: [12] });

  fireEvent.click(listItem(v, 1));
  fireEvent.click(screen.getByLabelText(/Must be turned in/));
  fireEvent.click(screen.getByLabelText(/Repeatable/));
  save();
  const q = doExport()[0];
  expect(["manual_turn_in", "repeatable", "turn_in_npcs"].filter((k) => k in q)).toEqual([]);
});

test("deleting asks first, and the open form forgets the deleted prerequisite", async () => {
  const v = await open([quest(1), quest(2, { prerequisites: [1] })]);
  window.confirm.mockReturnValueOnce(false);
  fireEvent.click(deleteButton(v, 1));
  expect(doExport().length).toBe(2);
  fireEvent.click(listItem(v, 2));
  fireEvent.click(deleteButton(v, 1));
  save();
  expect(doExport()).toEqual([quest(2)]);
});

test("work survives a reload and the sample does not replace it", async () => {
  const v = await open([quest(1)]);
  fireEvent.click(listItem(v, 1));
  type(field(v, "description"), "Mine");
  save();
  v.unmount();
  const again = await open([quest(7)]);
  expect(global.fetch).not.toHaveBeenCalled();
  expect(listItem(again, 1).textContent).toContain("Mine");
});

test("only looking at the sample stores nothing", async () => {
  await open([quest(1)]);
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
});

test("unreadable saved work falls back to the sample", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  localStorage.setItem(STORAGE_KEY, "{nonsense");
  const v = await open([quest(3)]);
  expect(listItem(v, 3)).toBeTruthy();
});

test("an unusable file is rejected and the current quests stay", async () => {
  const v = await open([quest(1)]);
  for (const bad of ["{}", "[1]", '[{"id":"x"}]', '[{"id":1},{"id":1}]', '[{"id":1,"required":5}]', "nope"]) {
    await load(v, bad);
    expect(takeAlert()).toContain("Failed to load the file");
  }
  expect(doExport()).toEqual([quest(1)]);
});

test("a loaded file with problems opens, lists them and warns before saving", async () => {
  const v = await open([quest(1)]);
  await load(v, JSON.stringify([quest(4, { prerequisites: [99], colour: "red" })]));
  const report = screen.getByRole("status").textContent;
  expect(report).toContain("does not exist");
  expect(report).toContain('unknown field "colour"');
  window.confirm.mockClear();
  doExport();
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("would reject"));
  expect(field(v, "id").value).toBe("5");
});

test("loading asks before replacing quests", async () => {
  const v = await open([quest(1)]);
  window.confirm.mockReturnValueOnce(false);
  await load(v, JSON.stringify([quest(4)]));
  expect(listItem(v, 1)).toBeTruthy();
  await load(v, JSON.stringify([quest(4)]));
  expect(listItem(v, 4)).toBeTruthy();
});

test("the shipped sample file has no problems", async () => {
  const v = await open(require("../public/sample-quests.json"));
  expect(v.queryByRole("status")).toBeNull();
});

describe("dictionary", () => {
  const dictionary = {
    npcs: { 10: "Baker Tom", 11: "Captain Hale" },
    items: { 301: "Firewood", 55: "Healing Potion" },
    monsters: { 401: "Goblin" },
    places: { 501: "Old Mill" },
  };

  async function loadDictionary(view, content) {
    const file = new RealBlob([typeof content === "string" ? content : JSON.stringify(content)], { type: "application/json" });
    file.name = "dictionary.json";
    const input = view.container.querySelectorAll('input[type="file"]')[1];
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    fireEvent.change(input);
    await tick();
  }
  const add = (label, text) => {
    type(screen.getByLabelText(label), text);
    fireEvent.click(screen.getByLabelText(`Add to ${label}`));
  };
  const chooseType = (view, name) => type(view.container.querySelector('select[name="type"]'), String(["KILL", "GATHER", "USE", "VISIT", "TALK"].indexOf(name)));

  test("names can be typed instead of ids, and the file still contains ids", async () => {
    const v = await open([quest(1)]);
    await loadDictionary(v, dictionary);
    expect(screen.getByText("Dictionary: 6 names")).toBeTruthy();
    fireEvent.click(listItem(v, 1));

    add("Quest Givers", "baker tom"); // any case
    add("Item Rewards", "Healing Potion (55)"); // the way it is shown
    add("Quest Givers", "11"); // plain ids still work
    expect(screen.getByText("Baker Tom (10)")).toBeTruthy();
    expect(screen.getByText("Healing Potion (55)")).toBeTruthy();

    chooseType(v, "GATHER");
    type(v.container.querySelector('input[placeholder^="Subject ID"]'), "Firewood");
    fireEvent.click(screen.getByText("+"));
    expect(screen.getByText("Firewood (301)")).toBeTruthy();
    save();
    expect(doExport()[0]).toMatchObject({ questgivers: [10, 11], quest_rewards: [55], required: [{ id: 101, type: 0, count: 1 }, { id: 301, type: 1, count: 1 }] });
  });

  test("an objective is looked up in the section of its type", async () => {
    const v = await open([quest(1)]);
    await loadDictionary(v, dictionary);
    fireEvent.click(listItem(v, 1));
    const subject = () => v.container.querySelector('input[placeholder^="Subject ID"]');

    chooseType(v, "KILL");
    type(subject(), "Firewood"); // an item, not a monster
    fireEvent.click(screen.getByText("+"));
    expect(takeAlert()).toContain("not a name in the dictionary");
    type(subject(), "Goblin");
    fireEvent.click(screen.getByText("+"));
    chooseType(v, "VISIT");
    type(subject(), "Old Mill");
    fireEvent.click(screen.getByText("+"));
    chooseType(v, "TALK");
    type(subject(), "Captain Hale");
    fireEvent.click(screen.getByText("+"));
    save();
    expect(doExport()[0].required.slice(1)).toEqual([
      { id: 401, type: 0, count: 1 },
      { id: 501, type: 3, count: 1 },
      { id: 11, type: 4, count: 1 },
    ]);
  });

  test("an unknown name is refused and explained", async () => {
    const v = await open([quest(1)]);
    await loadDictionary(v, dictionary);
    fireEvent.click(listItem(v, 1));
    add("Quest Givers", "Nobody");
    expect(screen.getByRole("alert").textContent).toContain('"Nobody" is not a name in the dictionary');
    save();
    expect(doExport()[0].questgivers).toBeUndefined();
  });

  test("a section the dictionary does not have keeps the plain number input", async () => {
    const v = await open([quest(1)]);
    await loadDictionary(v, { items: { 5: "Gem" } });
    fireEvent.click(listItem(v, 1));
    expect(screen.getByLabelText("Quest Givers").type).toBe("number");
    expect(screen.getByLabelText("Item Rewards").type).toBe("text");
  });

  test("a bad dictionary is rejected and the current one stays", async () => {
    const v = await open([quest(1)]);
    await loadDictionary(v, dictionary);
    for (const bad of ["nope", "[]", '{"npc":{}}', '{"npcs":{"x":"A"}}', '{"npcs":{"1":""}}', '{"npcs":{"1":"A","2":"a"}}', '{"npcs":[]}', "{}"]) {
      await loadDictionary(v, bad);
      expect(takeAlert()).toMatch(/Failed to load the dictionary|contains no names/);
    }
    expect(screen.getByText("Dictionary: 6 names")).toBeTruthy();
  });

  test("the dictionary survives a reload and can be cleared", async () => {
    const v = await open([quest(1)]);
    await loadDictionary(v, dictionary);
    v.unmount();
    const again = await open([quest(1)]);
    expect(screen.getByText("Dictionary: 6 names")).toBeTruthy();
    fireEvent.click(screen.getByText("Clear"));
    expect(screen.getByText("No dictionary (ids only)")).toBeTruthy();
    expect(localStorage.getItem(DICTIONARY_KEY)).toBeNull();
    again.unmount();
    await open([quest(1)]);
    expect(screen.getByText("No dictionary (ids only)")).toBeTruthy();
  });

  test("an unreadable saved dictionary is ignored", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    localStorage.setItem(DICTIONARY_KEY, "{nonsense");
    await open([quest(1)]);
    expect(screen.getByText("No dictionary (ids only)")).toBeTruthy();
  });

  test("the sample dictionary can be downloaded, and importing it works", async () => {
    const v = await open([quest(1)]);
    fireEvent.click(screen.getByText("Sample Dictionary"));
    const sample = JSON.parse(exported);
    expect(sample).toEqual(JSON.parse(JSON.stringify(SAMPLE_DICTIONARY)));
    await loadDictionary(v, exported);
    expect(screen.getByText(/^Dictionary: \d+ names$/)).toBeTruthy();
  });
});

describe("usability", () => {
  test("the form says what is missing", async () => {
    const v = await open([quest(1)]);
    type(field(v, "id"), "");
    save();
    const text = takeAlert();
    expect(text).toContain("Quest ID");
    expect(text).toContain("Description");
    expect(text).toContain("Requirement");
  });

  test("saving confirms, and the saved quest stays open", async () => {
    const v = await open([quest(1)]);
    fireEvent.click(listItem(v, 1));
    type(field(v, "description"), "Changed");
    expect(screen.getByText("(unsaved changes)")).toBeTruthy();
    save();
    expect(screen.getByText("Saved quest 1.")).toBeTruthy();
    expect(screen.getByText("Edit Quest #1")).toBeTruthy();
    expect(screen.queryByText("(unsaved changes)")).toBeNull();
    expect(field(v, "description").value).toBe("Changed");
  });

  test("unsaved changes are not thrown away without asking", async () => {
    const v = await open([quest(1), quest(2)]);
    fireEvent.click(listItem(v, 1));
    type(field(v, "description"), "Half typed");
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(listItem(v, 2));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("unsaved changes"));
    expect(field(v, "description").value).toBe("Half typed"); // still quest 1, still typed
    fireEvent.click(listItem(v, 2)); // the user agrees this time
    expect(field(v, "description").value).toBe("Quest 2");
    fireEvent.click(listItem(v, 1));
    expect(field(v, "description").value).toBe("Quest 1"); // nothing was saved
  });

  test("changes can be discarded in one step", async () => {
    const v = await open([quest(1)]);
    fireEvent.click(listItem(v, 1));
    type(field(v, "description"), "Oops");
    fireEvent.click(screen.getByText("Discard changes"));
    expect(field(v, "description").value).toBe("Quest 1");
    expect(screen.queryByText("Discard changes")).toBeNull();
  });

  test("Enter adds a requirement from the subject and count fields", async () => {
    const v = await open([quest(1)]);
    fireEvent.click(listItem(v, 1));
    const subject = v.container.querySelector('input[placeholder="Subject ID"]');
    type(subject, "777");
    fireEvent.keyDown(subject, { key: "Enter" });
    expect(v.container.querySelectorAll("table tbody tr").length).toBe(2);
  });

  test("a requirement without a subject is explained", async () => {
    const v = await open([quest(1)]);
    fireEvent.click(listItem(v, 1));
    fireEvent.click(screen.getByLabelText("Add requirement"));
    expect(takeAlert()).toContain("Enter the subject");
  });

  test("every control has a name a screen reader can announce", async () => {
    const v = await open([quest(1)]);
    ["Quest ID", "Description", "Ongoing Text", "Completed Text", "Prerequisites", "File name", "Subject of the requirement", "Type of the requirement", "Count of the requirement", "XP Reward", "Pre-Dialogue Lines"].forEach((name) =>
      expect(screen.getByLabelText(name)).toBeTruthy(),
    );
    expect(screen.getByLabelText("Switch to the dark theme")).toBeTruthy();
  });

  test("quests and graph nodes can be opened with the keyboard", async () => {
    const v = await open([quest(1), quest(2)]);
    const row = listItem(v, 2).querySelector("button:not([aria-label])");
    expect(row.tabIndex).toBe(0);
    fireEvent.click(row); // Enter or Space on a button is a click
    expect(screen.getByText("Edit Quest #2")).toBeTruthy();

    const node = v.container.querySelector('g.node[data-id="1"]');
    expect(node.getAttribute("tabindex")).toBe("0");
    expect(node.getAttribute("role")).toBe("button");
    act(() => {
      node.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(screen.getByText("Edit Quest #1")).toBeTruthy();
  });

  test("a long list can be searched", async () => {
    const many = [1, 2, 3, 4, 5, 6, 7].map((id) => quest(id, { description: id === 5 ? "Find the lantern" : `Quest ${id}` }));
    const v = await open(many);
    type(screen.getByLabelText("Search quests"), "lantern");
    expect(v.container.querySelectorAll("li.cursor-pointer").length).toBe(1);
    type(screen.getByLabelText("Search quests"), "zzz");
    expect(screen.getByText(/No quest matches/)).toBeTruthy();
    type(screen.getByLabelText("Search quests"), "3"); // an id
    expect(listItem(v, 3)).toBeTruthy();
  });

  test("clearing everything asks, and says how many quests go", async () => {
    const v = await open([quest(1), quest(2)]);
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByText("Clear all quests"));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("all 2 quest"));
    expect(listItem(v, 1)).toBeTruthy();
    fireEvent.click(screen.getByText("Clear all quests"));
    expect(screen.getByText(/No quests yet/)).toBeTruthy();
  });

  test("keyboard users can skip the quest list", async () => {
    const v = await open([quest(1)]);
    const link = screen.getByText("Skip to the quest form");
    expect(link.getAttribute("href")).toBe("#quest-form");
    expect(v.container.querySelector("#quest-form").tagName).toBe("MAIN");
  });

  test("an empty editor tells a new user what to do", async () => {
    await open([]);
    expect(screen.getByText(/Click "New Quest" to write one/)).toBeTruthy();
  });
});
