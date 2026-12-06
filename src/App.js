import React, { useState, useEffect, useRef, useMemo } from "react";
import QuestGraph from "./QuestGraph";
import NumberList from "./NumberList";
import {
  EMPTY_DICTIONARY,
  SAMPLE_DICTIONARY,
  describe,
  hasSection,
  parseDictionary,
  resolve,
  sectionOfType,
  sizeOf,
  suggestions,
} from "./dictionary";
import {
  REQUEST_TYPES,
  emptyForm,
  findProblems,
  nextId,
  parseQuestFile,
  removeQuest,
  sameObjective,
  saveForm,
  toForm,
  typeLabel,
} from "./quests";

export const STORAGE_KEY = "questEditorWork";
export const DICTIONARY_KEY = "questEditorDictionary";
const NEW_REQUIREMENT = { id: "", type: 0, count: 1 };

const storedWork = () => {
  try {
    const work = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return work && { filename: String(work.filename), quests: parseQuestFile(JSON.stringify(work.quests)) };
  } catch (error) {
    console.error("Ignoring unreadable saved work:", error);
    return null;
  }
};

const storedDictionary = () => {
  try {
    const saved = localStorage.getItem(DICTIONARY_KEY);
    return saved ? parseDictionary(saved) : EMPTY_DICTIONARY;
  } catch (error) {
    console.error("Ignoring unreadable saved dictionary:", error);
    return EMPTY_DICTIONARY;
  }
};

const download = (filename, text) => {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const number = (value) => (Number.isNaN(parseInt(value, 10)) ? "" : parseInt(value, 10));

const TONES = {
  primary: "bg-blue-700 hover:bg-blue-800 text-white",
  success: "bg-green-700 hover:bg-green-800 text-white",
  danger: "bg-red-700 hover:bg-red-800 text-white",
  warning: "bg-yellow-400 hover:bg-yellow-300 text-gray-900",
  neutral: "bg-gray-600 hover:bg-gray-700 text-white",
};

function Button({ tone = "primary", small = false, className = "", ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={`${TONES[tone]} ${small ? "px-3 py-1 text-sm" : "px-4 py-2"} rounded font-medium disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    />
  );
}

// A message that stays next to what it is about. Errors are announced at once, other messages politely.
function Notice({ notice, onDismiss, className = "" }) {
  if (!notice) return null;
  const error = notice.kind === "error";
  return (
    <div
      role={error ? "alert" : undefined}
      aria-live={error ? undefined : "polite"}
      className={`flex items-start justify-between gap-2 rounded px-3 py-2 text-sm ${
        error ? "bg-red-100 text-red-900" : "bg-green-100 text-green-900"
      } ${className}`}
    >
      <span>{notice.text}</span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss message" className="min-w-[24px] min-h-[24px] font-bold">
        ✕
      </button>
    </div>
  );
}

const QuestEditor = () => {
  const [restored] = useState(storedWork);
  const [quests, setQuests] = useState(restored ? restored.quests : []);
  const [ready, setReady] = useState(Boolean(restored)); // false until there is something worth keeping
  const [selectedQuestId, setSelectedQuestId] = useState(null); // the quest being edited, null for a new one
  const [darkMode, setDarkMode] = useState(false);
  const [questFormData, setQuestFormData] = useState(() => emptyForm(nextId(quests)));
  const [dirty, setDirty] = useState(false); // the form holds changes that are not in the quest list yet
  const [newRequirement, setNewRequirement] = useState(NEW_REQUIREMENT);
  const [newPrerequisite, setNewPrerequisite] = useState("");
  const [newDialogueLine, setNewDialogueLine] = useState("");
  const [filename, setFilename] = useState(restored ? restored.filename : "quests.json");
  const [dictionary, setDictionary] = useState(storedDictionary);
  const [query, setQuery] = useState("");
  const [formNotice, setFormNotice] = useState(null);
  const [pageNotice, setPageNotice] = useState(null);
  const subjectSection = sectionOfType(newRequirement.type);
  const subjectListId = "subject-suggestions";
  const touched = useRef(false); // set once the user has done something the sample must not overwrite
  const listRef = useRef(null);
  const questFile = useRef(null);
  const dictionaryFile = useRef(null);
  const problems = useMemo(() => findProblems(quests), [quests]);

  // Messages that only confirm something go away on their own.
  useEffect(() => {
    if (!formNotice || formNotice.kind === "error") return undefined;
    const timer = setTimeout(() => setFormNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [formNotice]);
  useEffect(() => {
    if (!pageNotice || pageNotice.kind === "error") return undefined;
    const timer = setTimeout(() => setPageNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [pageNotice]);

  // Leaving the page with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const showForm = (form, editingId) => {
    setSelectedQuestId(editingId);
    setQuestFormData(form);
    setDirty(false);
    setNewRequirement(NEW_REQUIREMENT);
    setNewPrerequisite("");
    setNewDialogueLine("");
    setFormNotice(null);
  };

  const resetForm = (list = quests) => showForm(emptyForm(nextId(list)), null);

  // Everything that would throw away what is typed into the form asks first.
  const discardOk = () => !dirty || window.confirm("Discard the unsaved changes in the form?");

  const selectQuest = (questId) => {
    if (!discardOk()) return;
    touched.current = true;
    const quest = quests.find((q) => q.id === questId);
    if (quest) showForm(toForm(quest), quest.id);
    else resetForm();
  };

  const startNewQuest = () => {
    if (!discardOk()) return;
    touched.current = true;
    resetForm();
  };

  const setField = (name, value) => {
    touched.current = true;
    setDirty(true);
    setQuestFormData((form) => ({ ...form, [name]: value }));
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setField(name, name === "id" ? number(value) : value);
  };

  const handleRequirementChange = (e) => {
    const { name, value } = e.target;
    setNewRequirement({ ...newRequirement, [name]: name === "id" ? value : number(value) }); // the subject may be a name
  };

  const addRequirement = () => {
    if (String(newRequirement.id).trim() === "") {
      setFormNotice({ kind: "error", text: "Enter the subject of the requirement first: an id, or a name from the dictionary." });
      return;
    }
    if (!(newRequirement.count > 0)) {
      setFormNotice({ kind: "error", text: "The count must be 1 or more." });
      return;
    }
    const subject = resolve(dictionary, subjectSection, newRequirement.id);
    if (subject.error) {
      setFormNotice({ kind: "error", text: subject.error });
      return;
    }
    const requirement = { ...newRequirement, id: subject.id };
    if (questFormData.required.some((r) => sameObjective(r, requirement))) {
      setFormNotice({ kind: "error", text: `This quest already requires ${typeLabel(requirement.type)} ${requirement.id}.` });
      return;
    }
    setFormNotice(null);
    setField("required", [...questFormData.required, requirement]);
    setNewRequirement(NEW_REQUIREMENT);
  };

  const onEnter = (action) => (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      action();
    }
  };

  const removeRequirement = (index) => {
    setField("required", questFormData.required.filter((_, i) => i !== index));
  };

  const addPrerequisite = () => {
    const id = number(newPrerequisite);
    if (id !== "" && !questFormData.prerequisites.includes(id)) {
      setField("prerequisites", [...questFormData.prerequisites, id]);
      setNewPrerequisite("");
    }
  };

  const removePrerequisite = (prereqId) => {
    setField("prerequisites", questFormData.prerequisites.filter((id) => id !== prereqId));
  };

  const addDialogueLine = () => {
    if (newDialogueLine.trim()) {
      setField("pre_dialogue_lines", [...questFormData.pre_dialogue_lines, newDialogueLine.trim()]);
      setNewDialogueLine("");
    }
  };

  const removeDialogueLine = (index) => {
    setField("pre_dialogue_lines", questFormData.pre_dialogue_lines.filter((_, i) => i !== index));
  };

  const swapDialogueLines = (a, b) => {
    const lines = [...questFormData.pre_dialogue_lines];
    [lines[a], lines[b]] = [lines[b], lines[a]];
    setField("pre_dialogue_lines", lines);
  };

  const moveDialogueLineUp = (index) => {
    if (index > 0) swapDialogueLines(index - 1, index);
  };

  const moveDialogueLineDown = (index) => {
    if (index < questFormData.pre_dialogue_lines.length - 1) swapDialogueLines(index, index + 1);
  };

  const saveQuest = () => {
    const result = saveForm(quests, questFormData, selectedQuestId);
    if (result.error) {
      setFormNotice({ kind: "error", text: result.error });
      return;
    }
    touched.current = true;
    setQuests(result.quests);
    setReady(true);
    const saved = result.quests.find((q) => q.id === questFormData.id);
    showForm(toForm(saved), saved.id); // the saved quest stays open, so that what was saved can be seen
    setFormNotice({ kind: "info", text: `Saved quest ${saved.id}.` });
  };

  const deleteQuest = (id) => {
    if (!window.confirm(`Delete quest ${id}? Quests that require it lose that prerequisite.`)) return;
    touched.current = true;
    const remaining = removeQuest(quests, id);
    setQuests(remaining);
    setReady(true);
    if (selectedQuestId === id) resetForm(remaining);
    else setQuestFormData((form) => ({ ...form, prerequisites: form.prerequisites.filter((p) => p !== id) }));
  };

  const replaceQuests = (list) => {
    touched.current = true;
    setQuests(list);
    setReady(true);
    resetForm(list);
  };

  const clearEverything = () => {
    if (!discardOk()) return;
    if (window.confirm(`Delete all ${quests.length} quest(s) from the editor? This cannot be undone.`)) {
      replaceQuests([]);
    }
  };

  const saveToJson = () => {
    if (problems.length && !window.confirm(`QuestLib 2.0 would reject this file (${problems.length} problem(s)). Save anyway?`)) return;
    const json = JSON.stringify(quests, null, 2);
    download(filename, json);
    setPageNotice({ kind: "info", text: `Saved ${quests.length} quest(s) to ${filename}.` });
  };

  const importDictionary = (e) => {
    const input = e.target;
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    const reader = new FileReader();
    reader.onload = (event) => {
      let loaded;
      try {
        loaded = parseDictionary(event.target.result);
      } catch (error) {
        setPageNotice({ kind: "error", text: "Failed to load the dictionary: " + error.message });
        return;
      }
      if (sizeOf(loaded) === 0) {
        setPageNotice({ kind: "error", text: "The dictionary contains no names." });
        return;
      }
      setDictionary(loaded);
      setPageNotice({ kind: "info", text: `Dictionary loaded: ${sizeOf(loaded)} names.` });
      try {
        localStorage.setItem(DICTIONARY_KEY, JSON.stringify(loaded));
      } catch (error) {
        console.error("Could not keep the dictionary in the browser:", error);
      }
    };
    reader.readAsText(file);
  };

  const clearDictionary = () => {
    setDictionary(EMPTY_DICTIONARY);
    localStorage.removeItem(DICTIONARY_KEY);
  };

  const downloadSampleDictionary = () => download("sample-dictionary.json", JSON.stringify(SAMPLE_DICTIONARY, null, 2));

  const loadFromJson = (e) => {
    const input = e.target;
    const file = input.files[0];
    if (!file) return;
    input.value = ""; // so that choosing the same file again loads it again

    const reader = new FileReader();
    reader.onload = (event) => {
      let loaded;
      try {
        loaded = parseQuestFile(event.target.result);
      } catch (error) {
        setPageNotice({ kind: "error", text: "Failed to load the file: " + error.message });
        return;
      }
      if (!discardOk()) return;
      if (quests.length && !window.confirm(`Replace the ${quests.length} quest(s) in the editor with ${file.name}?`)) return;
      setFilename(file.name);
      replaceQuests(loaded);
      setPageNotice({ kind: "info", text: `Loaded ${loaded.length} quest(s) from ${file.name}.` });
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    if (restored) return;
    fetch("sample-quests.json")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to load sample quests");
        }
        return response.json();
      })
      .then((data) => {
        if (touched.current) return;
        setQuests(data);
        setFilename("sample-quests.json");
        setQuestFormData(emptyForm(nextId(data)));
      })
      .catch((error) => {
        console.error("Error loading sample quests:", error);
      });
  }, [restored]);

  // Keep the work in the browser, so that a reload loses nothing that was saved into the list.
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ filename, quests }));
    } catch (error) {
      console.error("Could not keep the work in the browser:", error);
    }
  }, [ready, filename, quests]);

  // The quest that was just saved or opened is brought into view in the list.
  useEffect(() => {
    listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [selectedQuestId, quests]);

  const toggleDarkMode = () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    localStorage.setItem("questEditorDarkMode", newMode ? "true" : "false");
  };

  useEffect(() => {
    const storedDarkMode = localStorage.getItem("questEditorDarkMode");
    if (storedDarkMode) {
      setDarkMode(storedDarkMode === "true");
    } else {
      setDarkMode(Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches));
    }
  }, []);

  const input = `w-full p-2 border rounded ${darkMode ? "bg-gray-700 text-white border-gray-600" : "bg-white text-gray-900 border-gray-300"}`;
  const labelClass = `block text-sm font-medium ${darkMode ? "text-gray-300" : "text-gray-700"} mb-1`;
  const hintClass = `text-xs mb-1 ${darkMode ? "text-gray-400" : "text-gray-600"}`;
  const mutedClass = darkMode ? "text-gray-400" : "text-gray-600";
  const removeClass = `min-w-[32px] min-h-[32px] rounded ${darkMode ? "text-red-300 hover:text-red-200" : "text-red-700 hover:text-red-900"}`;
  const cell = `border ${darkMode ? "border-gray-600" : "border-gray-300"} p-2`;

  const needle = query.trim().toLowerCase();
  const visibleQuests = needle
    ? quests.filter((q) => String(q.id) === needle || (q.description || "").toLowerCase().includes(needle))
    : quests;
  const usesMoreOptions =
    questFormData.pre_dialogue_lines.length > 0 ||
    questFormData.quest_rewards.length > 0 ||
    questFormData.xp_reward !== "" ||
    questFormData.manual_turn_in ||
    questFormData.repeatable;

  return (
    <div
      className={`flex flex-col h-screen ${
        darkMode ? "bg-gray-900 text-white" : "bg-white text-gray-900"
      }`}
    >
      <a
        href="#quest-form"
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-2 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-gray-900"
      >
        Skip to the quest form
      </a>
      <header
        className={`${
          darkMode ? "bg-gray-900" : "bg-gray-800"
        } text-white p-4 flex justify-between items-center`}
      >
        <h1 className="text-2xl font-bold">Quest Editor</h1>
        <button
          onClick={toggleDarkMode}
          aria-label={darkMode ? "Switch to the light theme" : "Switch to the dark theme"}
          className="p-2 rounded-full"
        >
          {darkMode ? (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
              />
            </svg>
          ) : (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
              />
            </svg>
          )}
        </button>
      </header>

      {pageNotice && (
        <div className="px-4 pt-2">
          <Notice notice={pageNotice} onDismiss={() => setPageNotice(null)} />
        </div>
      )}

      <div className="flex flex-col lg:flex-row flex-1 overflow-y-auto lg:overflow-hidden">
        {/* Left panel - Quest list */}
        <aside
          aria-label="Quests and files"
          className={`w-full lg:w-1/4 ${darkMode ? "bg-gray-800" : "bg-gray-100"} p-4 lg:overflow-auto`}
        >
          <div className="flex justify-between gap-2 mb-4">
            <Button tone="success" onClick={startNewQuest}>
              New Quest
            </Button>
            <Button onClick={() => questFile.current?.click()}>Load JSON</Button>
            <input ref={questFile} type="file" accept=".json" className="hidden" onChange={loadFromJson} aria-label="Quest file to load" />
          </div>

          <Button tone="warning" className="w-full mb-4" onClick={saveToJson}>
            Save to JSON
          </Button>

          <label htmlFor="filename" className={labelClass}>
            File name
          </label>
          <input id="filename" type="text" value={filename} onChange={(e) => setFilename(e.target.value)} className={`${input} mb-4`} />

          <div className={`mb-4 p-2 rounded text-sm ${darkMode ? "bg-gray-700" : "bg-gray-200"}`}>
            <div className="font-medium">
              {sizeOf(dictionary) ? `Dictionary: ${sizeOf(dictionary)} names` : "No dictionary (ids only)"}
            </div>
            <p className={`text-xs mt-1 mb-2 ${darkMode ? "text-gray-200" : "text-gray-700"}`}>
              A dictionary names the ids of your game (NPCs, items, monsters, places), so that you can type names instead of numbers. It is optional and never
              written into the quest file.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button small onClick={() => dictionaryFile.current?.click()}>
                Import Dictionary
              </Button>
              <input ref={dictionaryFile} type="file" accept=".json" className="hidden" onChange={importDictionary} aria-label="Dictionary file to import" />
              <Button small tone="neutral" onClick={downloadSampleDictionary}>
                Sample Dictionary
              </Button>
              {sizeOf(dictionary) > 0 && (
                <Button small tone="danger" onClick={clearDictionary}>
                  Clear
                </Button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between mb-2">
            <h2 className={`font-bold text-lg ${darkMode ? "text-gray-200" : "text-gray-800"}`}>Quest List</h2>
            {quests.length > 0 && (
              <Button small tone="danger" onClick={clearEverything}>
                Clear all quests
              </Button>
            )}
          </div>

          {quests.length > 5 && (
            <div className="mb-3">
              <label htmlFor="quest-search" className={labelClass}>
                Search quests
              </label>
              <input
                id="quest-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="An id, or part of a description"
                className={input}
              />
            </div>
          )}

          {problems.length > 0 && (
            <div role="status" className="mb-3 p-2 rounded text-sm bg-yellow-100 text-yellow-900">
              <div className="font-bold">QuestLib 2.0 would reject this file:</div>
              <ul>
                {problems.map((problem, i) => (
                  <li key={i}>
                    <button className="underline text-left" onClick={() => selectQuest(problem.questId)}>
                      Quest {problem.questId}
                    </button>{" "}
                    {problem.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {quests.length === 0 ? (
            <p className={mutedClass}>No quests yet. Click &quot;New Quest&quot; to write one, or &quot;Load JSON&quot; to open a file.</p>
          ) : visibleQuests.length === 0 ? (
            <p className={mutedClass}>No quest matches &quot;{query}&quot;.</p>
          ) : (
            <ul className="space-y-2" ref={listRef}>
              {visibleQuests.map((quest) => (
                <li
                  key={quest.id}
                  className={`p-2 rounded cursor-pointer flex justify-between items-center ${
                    selectedQuestId === quest.id
                      ? darkMode
                        ? "bg-blue-800"
                        : "bg-blue-200"
                      : darkMode
                        ? "bg-gray-700 hover:bg-gray-600"
                        : "bg-white hover:bg-blue-100"
                  }`}
                  onClick={() => selectQuest(quest.id)}
                >
                  <button
                    type="button"
                    aria-current={selectedQuestId === quest.id ? "true" : undefined}
                    className="text-left flex-1 min-w-0"
                  >
                    <div className="font-bold">ID: {quest.id}</div>
                    <div className="text-sm truncate" title={quest.description}>
                      {(quest.description || "").substring(0, 30)}
                      {(quest.description || "").length > 30 ? "..." : ""}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteQuest(quest.id);
                    }}
                    aria-label={`Delete quest ${quest.id}`}
                    className={removeClass}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* Middle panel - Form */}
        <main id="quest-form" tabIndex={-1} className={`w-full lg:w-1/2 focus:outline-none overflow-x-hidden lg:overflow-y-auto ${darkMode ? "bg-gray-900" : "bg-white"}`}>
          <div className="p-4">
            <h2 className="font-bold text-xl mb-4">
              {selectedQuestId !== null ? `Edit Quest #${selectedQuestId}` : "Create New Quest"}
              {dirty && <span className={`ml-2 text-sm font-normal ${darkMode ? "text-yellow-300" : "text-yellow-800"}`}>(unsaved changes)</span>}
            </h2>

            <div className="space-y-4">
              <div>
                <label htmlFor="quest-id" className={labelClass}>
                  Quest ID
                </label>
                <p className={hintClass}>A unique whole number. Other quests refer to this one by it.</p>
                <input id="quest-id" type="number" name="id" value={questFormData.id} onChange={handleInputChange} className={input} min="1" required />
              </div>

              <div>
                <label htmlFor="quest-description" className={labelClass}>
                  Description
                </label>
                <p className={hintClass}>The quest&apos;s title or short summary.</p>
                <textarea id="quest-description" name="description" value={questFormData.description} onChange={handleInputChange} className={input} rows="3" required />
              </div>

              <div>
                <label htmlFor="quest-ongoing" className={labelClass}>
                  Ongoing Text
                </label>
                <p className={hintClass}>What the quest giver says while the quest is in progress.</p>
                <textarea id="quest-ongoing" name="ongoing" value={questFormData.ongoing} onChange={handleInputChange} className={input} rows="2" />
              </div>

              <div>
                <label htmlFor="quest-onfinished" className={labelClass}>
                  Completed Text
                </label>
                <p className={hintClass}>What is said when the quest is done.</p>
                <textarea id="quest-onfinished" name="onfinished" value={questFormData.onfinished} onChange={handleInputChange} className={input} rows="2" />
              </div>

              <NumberList
                label="Quest Givers"
                itemLabel="NPC ID"
                hint="The NPCs that offer this quest."
                dictionary={dictionary}
                section="npcs"
                values={questFormData.questgivers}
                onChange={(values) => setField("questgivers", values)}
                darkMode={darkMode}
                key={`givers-${selectedQuestId}`}
              />

              <div>
                <label htmlFor="prerequisite" className={labelClass}>
                  Prerequisites
                </label>
                <p className={hintClass}>Quests that must be completed first.</p>
                <div className="flex space-x-2 mb-2">
                  <select id="prerequisite" value={newPrerequisite} onChange={(e) => setNewPrerequisite(e.target.value)} className={input}>
                    <option value="">Select a quest</option>
                    {quests
                      .filter((q) => q.id !== questFormData.id && q.id !== selectedQuestId)
                      .map((q) => (
                        <option key={q.id} value={q.id}>
                          ID: {q.id} - {(q.description || "").substring(0, 20)}
                          {(q.description || "").length > 20 ? "..." : ""}
                        </option>
                      ))}
                  </select>
                  <Button onClick={addPrerequisite} aria-label="Add prerequisite">
                    Add
                  </Button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {questFormData.prerequisites?.map((prereqId) => {
                    const prereqQuest = quests.find((q) => q.id === prereqId);
                    return (
                      <div key={prereqId} className={`${darkMode ? "bg-gray-700" : "bg-gray-200"} px-3 py-1 rounded flex items-center space-x-2`}>
                        <span title={prereqQuest?.description || "Unknown quest"}>Quest #{prereqId}</span>
                        <button onClick={() => removePrerequisite(prereqId)} aria-label={`Remove prerequisite ${prereqId}`} className={removeClass}>
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className={labelClass}>Requirements</div>
                <p className={hintClass}>
                  What the player has to do. The subject is the id your game uses for the monster, item, place or NPC
                  {hasSection(dictionary, subjectSection) ? "; names from the dictionary work too." : "."}
                </p>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  <input
                    type={hasSection(dictionary, subjectSection) ? "text" : "number"}
                    list={hasSection(dictionary, subjectSection) ? subjectListId : undefined}
                    name="id"
                    aria-label="Subject of the requirement"
                    value={newRequirement.id}
                    onChange={handleRequirementChange}
                    onKeyDown={onEnter(addRequirement)}
                    className={`${input} min-w-0`}
                    placeholder={hasSection(dictionary, subjectSection) ? "Subject ID or name" : "Subject ID"}
                    min="1"
                  />
                  {hasSection(dictionary, subjectSection) && (
                    <datalist id={subjectListId}>
                      {suggestions(dictionary, subjectSection).map(({ id, name }) => (
                        <option key={id} value={name}>
                          {id}
                        </option>
                      ))}
                    </datalist>
                  )}

                  <select name="type" aria-label="Type of the requirement" value={newRequirement.type} onChange={handleRequirementChange} className={`${input} min-w-0`}>
                    {REQUEST_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>

                  <div className="flex space-x-2 min-w-0">
                    <input
                      type="number"
                      name="count"
                      aria-label="Count of the requirement"
                      value={newRequirement.count}
                      onChange={handleRequirementChange}
                      onKeyDown={onEnter(addRequirement)}
                      className={`${input} min-w-0 flex-1`}
                      placeholder="Count"
                      min="1"
                    />
                    <Button onClick={addRequirement} aria-label="Add requirement">
                      +
                    </Button>
                  </div>
                </div>

                {questFormData.required.length === 0 ? (
                  <p className={mutedClass}>No requirements added yet.</p>
                ) : (
                  <table className={`w-full border-collapse ${darkMode ? "text-gray-200" : "text-gray-800"}`}>
                    <thead>
                      <tr className={darkMode ? "bg-gray-700" : "bg-gray-200"}>
                        <th className={`${cell} text-left`}>Subject ID</th>
                        <th className={`${cell} text-left`}>Type</th>
                        <th className={`${cell} text-left`}>Count</th>
                        <th className={`${cell} text-left`}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {questFormData.required.map((req, index) => (
                        <tr key={index} className={darkMode ? "hover:bg-gray-800" : "hover:bg-gray-100"}>
                          <td className={cell}>{describe(dictionary, sectionOfType(req.type), req.id)}</td>
                          <td className={cell}>{typeLabel(req.type)}</td>
                          <td className={cell}>{req.count}</td>
                          <td className={cell}>
                            <button
                              onClick={() => removeRequirement(index)}
                              aria-label={`Remove requirement ${typeLabel(req.type)} ${req.id}`}
                              className={`${removeClass} px-2`}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <details key={`more-${selectedQuestId}`} open={usesMoreOptions} className={`rounded border ${darkMode ? "border-gray-700" : "border-gray-300"} p-3`}>
                <summary className="cursor-pointer font-medium">Dialogue, rewards and behaviour (optional)</summary>
                <div className="space-y-4 mt-3">
                  <div>
                    <label htmlFor="dialogue-line" className={labelClass}>
                      Pre-Dialogue Lines
                    </label>
                    <p className={hintClass}>Lines spoken before the quest is accepted, in order.</p>
                    <div className="flex space-x-2 mb-2">
                      <input
                        id="dialogue-line"
                        type="text"
                        value={newDialogueLine}
                        onChange={(e) => setNewDialogueLine(e.target.value)}
                        onKeyDown={onEnter(addDialogueLine)}
                        className={input}
                        placeholder="Enter dialogue line"
                      />
                      <Button onClick={addDialogueLine} aria-label="Add dialogue line">
                        Add
                      </Button>
                    </div>

                    {questFormData.pre_dialogue_lines.length === 0 ? (
                      <p className={`text-sm ${mutedClass}`}>No dialogue lines added yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {questFormData.pre_dialogue_lines.map((line, index) => (
                          <div key={index} className={`${darkMode ? "bg-gray-700" : "bg-gray-200"} p-2 rounded flex items-center justify-between`}>
                            <span className="flex-1 text-sm">
                              {index + 1}. {line}
                            </span>
                            <div className="flex space-x-1 ml-2">
                              <button
                                onClick={() => moveDialogueLineUp(index)}
                                disabled={index === 0}
                                className={`min-w-[32px] min-h-[32px] rounded ${index === 0 ? "opacity-50 cursor-not-allowed" : "hover:bg-gray-500"}`}
                                title="Move up"
                                aria-label={`Move line ${index + 1} up`}
                              >
                                ↑
                              </button>
                              <button
                                onClick={() => moveDialogueLineDown(index)}
                                disabled={index === questFormData.pre_dialogue_lines.length - 1}
                                className={`min-w-[32px] min-h-[32px] rounded ${
                                  index === questFormData.pre_dialogue_lines.length - 1 ? "opacity-50 cursor-not-allowed" : "hover:bg-gray-500"
                                }`}
                                title="Move down"
                                aria-label={`Move line ${index + 1} down`}
                              >
                                ↓
                              </button>
                              <button onClick={() => removeDialogueLine(index)} aria-label={`Remove line ${index + 1}`} className={removeClass}>
                                ✕
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <NumberList
                    label="Item Rewards"
                    itemLabel="Item ID"
                    hint="Items the player gets. Your game hands them out; QuestLib only stores the ids."
                    dictionary={dictionary}
                    section="items"
                    values={questFormData.quest_rewards}
                    onChange={(values) => setField("quest_rewards", values)}
                    darkMode={darkMode}
                    key={`rewards-${selectedQuestId}`}
                  />

                  <div>
                    <label htmlFor="xp-reward" className={labelClass}>
                      XP Reward
                    </label>
                    <input id="xp-reward" type="number" name="xp_reward" value={questFormData.xp_reward} onChange={handleInputChange} className={input} placeholder="None" />
                  </div>

                  <div className="space-y-2 text-sm">
                    <label className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        className="h-6 w-6"
                        checked={questFormData.manual_turn_in}
                        onChange={(e) => setField("manual_turn_in", e.target.checked)}
                      />
                      <span>Must be turned in (needs QuestLib 2.0)</span>
                    </label>
                    <label className="flex items-center space-x-2">
                      <input type="checkbox" className="h-6 w-6" checked={questFormData.repeatable} onChange={(e) => setField("repeatable", e.target.checked)} />
                      <span>Repeatable (needs QuestLib 2.0)</span>
                    </label>
                  </div>

                  {questFormData.manual_turn_in && (
                    <NumberList
                      label="Turn In To (leave empty for the quest givers)"
                      itemLabel="NPC ID"
                      dictionary={dictionary}
                      section="npcs"
                      values={questFormData.turn_in_npcs}
                      onChange={(values) => setField("turn_in_npcs", values)}
                      darkMode={darkMode}
                      key={`turnin-${selectedQuestId}`}
                    />
                  )}
                </div>
              </details>
            </div>
          </div>

          {/* The save bar stays in view, however long the form is. */}
          <div className={`sticky bottom-0 border-t p-3 space-y-2 ${darkMode ? "bg-gray-900 border-gray-700" : "bg-white border-gray-300"}`}>
            <Notice notice={formNotice} onDismiss={() => setFormNotice(null)} />
            <div className="flex gap-2">
              <Button tone="success" className="flex-1" onClick={saveQuest}>
                Save Quest
              </Button>
              {dirty && (
                <Button
                  tone="neutral"
                  onClick={() => {
                    const quest = quests.find((q) => q.id === selectedQuestId);
                    showForm(quest ? toForm(quest) : emptyForm(nextId(quests)), quest ? quest.id : null);
                  }}
                >
                  Discard changes
                </Button>
              )}
            </div>
          </div>
        </main>

        {/* Right panel - Graph visualization */}
        <aside
          aria-label="Dependency graph"
          className={`w-full lg:w-1/4 p-4 lg:overflow-auto flex flex-col min-h-[560px] lg:min-h-0 ${darkMode ? "bg-gray-800" : "bg-white"}`}
        >
          <h2 className={`font-bold text-lg mb-2 ${darkMode ? "text-gray-200" : "text-gray-800"}`}>Quest Dependency Graph</h2>
          <div className={`flex-1 border rounded p-2 ${darkMode ? "bg-gray-900 border-gray-700" : "bg-white border-gray-300"} overflow-hidden`}>
            <QuestGraph quests={quests} selectedId={selectedQuestId} darkMode={darkMode} onSelect={selectQuest} />
          </div>
          <div className={`mt-2 text-sm ${mutedClass}`}>
            <p>Click a node, or Tab to it and press Enter, to edit that quest.</p>
            <p>Drag nodes to rearrange them, drag the background to move, scroll to zoom.</p>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default QuestEditor;
