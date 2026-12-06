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

const QuestEditor = () => {
  const [restored] = useState(storedWork);
  const [quests, setQuests] = useState(restored ? restored.quests : []);
  const [ready, setReady] = useState(Boolean(restored)); // false until there is something worth keeping
  const [selectedQuestId, setSelectedQuestId] = useState(null); // the quest being edited, null for a new one
  const [darkMode, setDarkMode] = useState(false);
  const [questFormData, setQuestFormData] = useState(() => emptyForm(nextId(quests)));
  const [newRequirement, setNewRequirement] = useState(NEW_REQUIREMENT);
  const [newPrerequisite, setNewPrerequisite] = useState("");
  const [newDialogueLine, setNewDialogueLine] = useState("");
  const [filename, setFilename] = useState(restored ? restored.filename : "quests.json");
  const [dictionary, setDictionary] = useState(storedDictionary);
  const subjectSection = sectionOfType(newRequirement.type);
  const subjectListId = "subject-suggestions";
  const touched = useRef(false); // set once the user has done something the sample must not overwrite
  const problems = useMemo(() => findProblems(quests), [quests]);

  const showForm = (form, editingId) => {
    setSelectedQuestId(editingId);
    setQuestFormData(form);
    setNewRequirement(NEW_REQUIREMENT);
    setNewPrerequisite("");
    setNewDialogueLine("");
  };

  const resetForm = (list = quests) => showForm(emptyForm(nextId(list)), null);

  const selectQuest = (questId) => {
    touched.current = true;
    const quest = quests.find((q) => q.id === questId);
    if (quest) showForm(toForm(quest), quest.id);
    else resetForm();
  };

  const setField = (name, value) => {
    touched.current = true;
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
    if (String(newRequirement.id).trim() === "" || !(newRequirement.count > 0)) return;
    const subject = resolve(dictionary, subjectSection, newRequirement.id);
    if (subject.error) {
      alert(subject.error);
      return;
    }
    const requirement = { ...newRequirement, id: subject.id };
    if (questFormData.required.some((r) => sameObjective(r, requirement))) {
      alert(`This quest already requires ${typeLabel(requirement.type)} ${requirement.id}.`);
      return;
    }
    setField("required", [...questFormData.required, requirement]);
    setNewRequirement(NEW_REQUIREMENT);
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
      alert(result.error);
      return;
    }
    touched.current = true;
    setQuests(result.quests);
    setReady(true);
    resetForm(result.quests);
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
    if (window.confirm("Are you sure you want to clear all quests? This cannot be undone.")) {
      replaceQuests([]);
    }
  };

  const saveToJson = () => {
    if (problems.length && !window.confirm(`QuestLib 2.0 would reject this file (${problems.length} problem(s)). Save anyway?`)) return;
    const json = JSON.stringify(quests, null, 2);
    download(filename, json);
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
        alert("Failed to load the dictionary: " + error.message);
        return;
      }
      if (sizeOf(loaded) === 0) {
        alert("The dictionary contains no names.");
        return;
      }
      setDictionary(loaded);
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
        alert("Failed to load the file: " + error.message);
        return;
      }
      if (quests.length && !window.confirm(`Replace the ${quests.length} quest(s) in the editor with ${file.name}?`)) return;
      setFilename(file.name);
      replaceQuests(loaded);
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

  return (
    <div
      className={`flex flex-col h-screen ${
        darkMode ? "bg-gray-900 text-white" : "bg-white text-gray-900"
      }`}
    >
      <div
        className={`${
          darkMode ? "bg-gray-900" : "bg-gray-800"
        } text-white p-4 flex justify-between items-center`}
      >
        <h1 className="text-2xl font-bold">Quest Editor</h1>
        <button
          onClick={toggleDarkMode}
          className="p-2 rounded-full focus:outline-none"
        >
          {darkMode ? (
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
              />
            </svg>
          ) : (
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
              />
            </svg>
          )}
        </button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Left panel - Quest list */}
        <div
          className={`w-1/4 ${
            darkMode ? "bg-gray-800" : "bg-gray-100"
          } p-4 overflow-auto`}
        >
          <div className="flex justify-between mb-4">
            <button
              onClick={() => {
                touched.current = true;
                resetForm();
              }}
              className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600"
            >
              New Quest
            </button>
            <label className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 cursor-pointer">
              Load JSON
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={loadFromJson}
              />
            </label>
          </div>

          <button
            onClick={saveToJson}
            className="w-full bg-yellow-500 text-white px-4 py-2 rounded hover:bg-yellow-600 mb-4"
          >
            Save to JSON
          </button>

          <div className={`mb-4 p-2 rounded text-sm ${darkMode ? "bg-gray-700" : "bg-gray-200"}`}>
            <div className="font-medium mb-1">
              {sizeOf(dictionary) ? `Dictionary: ${sizeOf(dictionary)} names` : "No dictionary (ids only)"}
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="bg-blue-500 text-white px-3 py-1 rounded hover:bg-blue-600 cursor-pointer">
                Import Dictionary
                <input type="file" accept=".json" className="hidden" onChange={importDictionary} />
              </label>
              <button onClick={downloadSampleDictionary} className="bg-gray-500 text-white px-3 py-1 rounded hover:bg-gray-600">
                Sample Dictionary
              </button>
              {sizeOf(dictionary) > 0 && (
                <button onClick={clearDictionary} className="bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600">
                  Clear
                </button>
              )}
            </div>
          </div>

          <input
            type="text"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            className={`w-full p-2 mb-4 border rounded ${
              darkMode
                ? "bg-gray-700 text-white border-gray-600"
                : "bg-white text-gray-900 border-gray-300"
            }`}
            placeholder="Filename"
          />

          <h2
            className={`font-bold text-lg mb-2 ${
              darkMode ? "text-gray-200" : "text-gray-800"
            }`}
          >
            Quest List
          </h2>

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
            <p className={`${darkMode ? "text-gray-400" : "text-gray-500"}`}>
              No quests created yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {quests.map((quest) => (
                <li
                  key={quest.id}
                  className={`p-2 rounded cursor-pointer flex justify-between ${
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
                  <div>
                    <div className="font-bold">ID: {quest.id}</div>
                    <div className="text-sm truncate" title={quest.description}>
                      {(quest.description || "").substring(0, 30)}
                      {(quest.description || "").length > 30 ? "..." : ""}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteQuest(quest.id);
                    }}
                    className="text-red-500 hover:text-red-700"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Middle panel - Form */}
        <div
          className={`w-1/2 p-4 overflow-auto ${
            darkMode ? "bg-gray-900" : "bg-white"
          }`}
        >
          <h2 className="font-bold text-xl mb-4">
            {selectedQuestId !== null
              ? `Edit Quest #${selectedQuestId}`
              : "Create New Quest"}
          </h2>

          <div className="space-y-4">
            <div>
              <label
                className={`block text-sm font-medium ${
                  darkMode ? "text-gray-300" : "text-gray-700"
                } mb-1`}
              >
                Quest ID
              </label>
              <input
                type="number"
                name="id"
                value={questFormData.id}
                onChange={handleInputChange}
                className={`w-full p-2 border rounded ${
                  darkMode
                    ? "bg-gray-700 text-white border-gray-600"
                    : "bg-white text-gray-900 border-gray-300"
                }`}
                min="1"
                required
              />
            </div>

            <div>
              <label
                className={`block text-sm font-medium ${
                  darkMode ? "text-gray-300" : "text-gray-700"
                } mb-1`}
              >
                Description
              </label>
              <textarea
                name="description"
                value={questFormData.description}
                onChange={handleInputChange}
                className={`w-full p-2 border rounded ${
                  darkMode
                    ? "bg-gray-700 text-white border-gray-600"
                    : "bg-white text-gray-900 border-gray-300"
                }`}
                rows="3"
                required
              />
            </div>

            <div>
              <label
                className={`block text-sm font-medium ${
                  darkMode ? "text-gray-300" : "text-gray-700"
                } mb-1`}
              >
                Ongoing Text
              </label>
              <textarea
                name="ongoing"
                value={questFormData.ongoing}
                onChange={handleInputChange}
                className={`w-full p-2 border rounded ${
                  darkMode
                    ? "bg-gray-700 text-white border-gray-600"
                    : "bg-white text-gray-900 border-gray-300"
                }`}
                rows="2"
              />
            </div>

            <div>
              <label
                className={`block text-sm font-medium ${
                  darkMode ? "text-gray-300" : "text-gray-700"
                } mb-1`}
              >
                Completed Text
              </label>
              <textarea
                name="onfinished"
                value={questFormData.onfinished}
                onChange={handleInputChange}
                className={`w-full p-2 border rounded ${
                  darkMode
                    ? "bg-gray-700 text-white border-gray-600"
                    : "bg-white text-gray-900 border-gray-300"
                }`}
                rows="2"
              />
            </div>

            <div>
              <label
                className={`block text-sm font-medium ${
                  darkMode ? "text-gray-300" : "text-gray-700"
                } mb-1`}
              >
                Pre-Dialogue Lines
              </label>
              <div className="flex space-x-2 mb-2">
                <input
                  type="text"
                  value={newDialogueLine}
                  onChange={(e) => setNewDialogueLine(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addDialogueLine();
                    }
                  }}
                  className={`w-full p-2 border rounded ${
                    darkMode
                      ? "bg-gray-700 text-white border-gray-600"
                      : "bg-white text-gray-900 border-gray-300"
                  }`}
                  placeholder="Enter dialogue line"
                />
                <button
                  onClick={addDialogueLine}
                  className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600"
                >
                  Add
                </button>
              </div>

              {questFormData.pre_dialogue_lines.length === 0 ? (
                <p
                  className={`text-sm ${darkMode ? "text-gray-400" : "text-gray-500"}`}
                >
                  No dialogue lines added yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {questFormData.pre_dialogue_lines.map((line, index) => (
                    <div
                      key={index}
                      className={`${
                        darkMode ? "bg-gray-700" : "bg-gray-200"
                      } p-2 rounded flex items-center justify-between`}
                    >
                      <span className="flex-1 text-sm">
                        {index + 1}. {line}
                      </span>
                      <div className="flex space-x-1 ml-2">
                        <button
                          onClick={() => moveDialogueLineUp(index)}
                          disabled={index === 0}
                          className={`px-2 py-1 rounded ${
                            index === 0
                              ? "opacity-50 cursor-not-allowed"
                              : "hover:bg-gray-600"
                          }`}
                          title="Move up"
                        >
                          ↑
                        </button>
                        <button
                          onClick={() => moveDialogueLineDown(index)}
                          disabled={
                            index ===
                            questFormData.pre_dialogue_lines.length - 1
                          }
                          className={`px-2 py-1 rounded ${
                            index ===
                            questFormData.pre_dialogue_lines.length - 1
                              ? "opacity-50 cursor-not-allowed"
                              : "hover:bg-gray-600"
                          }`}
                          title="Move down"
                        >
                          ↓
                        </button>
                        <button
                          onClick={() => removeDialogueLine(index)}
                          className={`px-2 py-1 rounded ${
                            darkMode
                              ? "text-red-400 hover:text-red-300"
                              : "text-red-500 hover:text-red-700"
                          }`}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quest givers section */}
            <NumberList
              label="Quest Givers"
              itemLabel="NPC ID"
              dictionary={dictionary}
              section="npcs"
              values={questFormData.questgivers}
              onChange={(values) => setField("questgivers", values)}
              darkMode={darkMode}
              key={`givers-${selectedQuestId}`}
            />

            {/* Prerequisites section */}
            <div>
              <label
                className={`block text-sm font-medium ${
                  darkMode ? "text-gray-300" : "text-gray-700"
                } mb-1`}
              >
                Prerequisites
              </label>
              <div className="flex space-x-2 mb-2">
                <select
                  value={newPrerequisite}
                  onChange={(e) => setNewPrerequisite(e.target.value)}
                  className={`w-full p-2 border rounded ${
                    darkMode
                      ? "bg-gray-700 text-white border-gray-600"
                      : "bg-white text-gray-900 border-gray-300"
                  }`}
                >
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
                <button
                  onClick={addPrerequisite}
                  className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600"
                >
                  Add
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {questFormData.prerequisites?.map((prereqId) => {
                  const prereqQuest = quests.find((q) => q.id === prereqId);
                  return (
                    <div
                      key={prereqId}
                      className={`${
                        darkMode ? "bg-gray-700" : "bg-gray-200"
                      } px-3 py-1 rounded flex items-center space-x-2`}
                    >
                      <span title={prereqQuest?.description || "Unknown quest"}>
                        Quest #{prereqId}
                      </span>
                      <button
                        onClick={() => removePrerequisite(prereqId)}
                        className={`${
                          darkMode
                            ? "text-red-400 hover:text-red-300"
                            : "text-red-500 hover:text-red-700"
                        }`}
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Requirements section */}
            <div>
              <label
                className={`block text-sm font-medium ${
                  darkMode ? "text-gray-300" : "text-gray-700"
                } mb-1`}
              >
                Requirements
              </label>
              <div className="grid grid-cols-3 gap-2 mb-2">
                <input
                  type={hasSection(dictionary, subjectSection) ? "text" : "number"}
                  list={hasSection(dictionary, subjectSection) ? subjectListId : undefined}
                  name="id"
                  value={newRequirement.id}
                  onChange={handleRequirementChange}
                  className={`p-2 border rounded ${
                    darkMode
                      ? "bg-gray-700 text-white border-gray-600"
                      : "bg-white text-gray-900 border-gray-300"
                  }`}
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

                <select
                  name="type"
                  value={newRequirement.type}
                  onChange={handleRequirementChange}
                  className={`p-2 border rounded ${
                    darkMode
                      ? "bg-gray-700 text-white border-gray-600"
                      : "bg-white text-gray-900 border-gray-300"
                  }`}
                >
                  {REQUEST_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>

                <div className="flex space-x-2">
                  <input
                    type="number"
                    name="count"
                    value={newRequirement.count}
                    onChange={handleRequirementChange}
                    className={`p-2 border rounded flex-1 ${
                      darkMode
                        ? "bg-gray-700 text-white border-gray-600"
                        : "bg-white text-gray-900 border-gray-300"
                    }`}
                    placeholder="Count"
                    min="1"
                  />
                  <button
                    onClick={addRequirement}
                    className="bg-blue-500 text-white px-4 py-1 rounded hover:bg-blue-600"
                  >
                    +
                  </button>
                </div>
              </div>

              {questFormData.required.length === 0 ? (
                <p
                  className={`${darkMode ? "text-gray-400" : "text-gray-500"}`}
                >
                  No requirements added yet.
                </p>
              ) : (
                <table
                  className={`w-full border-collapse ${
                    darkMode ? "text-gray-200" : "text-gray-800"
                  }`}
                >
                  <thead>
                    <tr
                      className={`${darkMode ? "bg-gray-700" : "bg-gray-200"}`}
                    >
                      <th
                        className={`border ${
                          darkMode ? "border-gray-600" : "border-gray-300"
                        } p-2 text-left`}
                      >
                        Subject ID
                      </th>
                      <th
                        className={`border ${
                          darkMode ? "border-gray-600" : "border-gray-300"
                        } p-2 text-left`}
                      >
                        Type
                      </th>
                      <th
                        className={`border ${
                          darkMode ? "border-gray-600" : "border-gray-300"
                        } p-2 text-left`}
                      >
                        Count
                      </th>
                      <th
                        className={`border ${
                          darkMode ? "border-gray-600" : "border-gray-300"
                        } p-2 text-left`}
                      >
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {questFormData.required.map((req, index) => (
                      <tr
                        key={index}
                        className={`${
                          darkMode ? "hover:bg-gray-800" : "hover:bg-gray-100"
                        }`}
                      >
                        <td
                          className={`border ${
                            darkMode ? "border-gray-600" : "border-gray-300"
                          } p-2`}
                        >
                          {describe(dictionary, sectionOfType(req.type), req.id)}
                        </td>
                        <td
                          className={`border ${
                            darkMode ? "border-gray-600" : "border-gray-300"
                          } p-2`}
                        >
                          {typeLabel(req.type)}
                        </td>
                        <td
                          className={`border ${
                            darkMode ? "border-gray-600" : "border-gray-300"
                          } p-2`}
                        >
                          {req.count}
                        </td>
                        <td
                          className={`border ${
                            darkMode ? "border-gray-600" : "border-gray-300"
                          } p-2`}
                        >
                          <button
                            onClick={() => removeRequirement(index)}
                            className={`${
                              darkMode
                                ? "text-red-400 hover:text-red-300"
                                : "text-red-500 hover:text-red-700"
                            }`}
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

            {/* Rewards and behaviour */}
            <NumberList
              label="Item Rewards"
              itemLabel="Item ID"
              dictionary={dictionary}
              section="items"
              values={questFormData.quest_rewards}
              onChange={(values) => setField("quest_rewards", values)}
              darkMode={darkMode}
              key={`rewards-${selectedQuestId}`}
            />

            <label className="block text-sm font-medium">
              XP Reward
              <input
                type="number"
                name="xp_reward"
                value={questFormData.xp_reward}
                onChange={handleInputChange}
                className={`w-full p-2 mt-1 border rounded ${
                  darkMode ? "bg-gray-700 text-white border-gray-600" : "bg-white text-gray-900 border-gray-300"
                }`}
                placeholder="None"
              />
            </label>

            <div className="space-y-1 text-sm">
              <label className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={questFormData.manual_turn_in}
                  onChange={(e) => setField("manual_turn_in", e.target.checked)}
                />
                <span>Must be turned in (needs QuestLib 2.0)</span>
              </label>
              <label className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={questFormData.repeatable}
                  onChange={(e) => setField("repeatable", e.target.checked)}
                />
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

            <button
              onClick={saveQuest}
              className="w-full bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600"
            >
              Save Quest
            </button>
          </div>
        </div>

        {/* Right panel - Graph visualization */}
        <div
          className={`w-1/4 p-4 overflow-auto flex flex-col ${
            darkMode ? "bg-gray-800" : "bg-white"
          }`}
        >
          <h2
            className={`font-bold text-lg mb-2 ${
              darkMode ? "text-gray-200" : "text-gray-800"
            }`}
          >
            Quest Dependency Graph
          </h2>
          <button
            onClick={clearEverything}
            className="mb-4 bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600"
          >
            New Graph
          </button>
          <div
            className={`flex-1 border rounded p-2 ${
              darkMode
                ? "bg-gray-900 border-gray-700"
                : "bg-white border-gray-300"
            } overflow-hidden`}
          >
            <QuestGraph
              quests={quests}
              selectedId={selectedQuestId}
              darkMode={darkMode}
              onSelect={selectQuest}
            />
          </div>
          <div
            className={`mt-2 text-sm ${
              darkMode ? "text-gray-400" : "text-gray-600"
            }`}
          >
            <p>Click on a node to edit that quest.</p>
            <p>Drag nodes to rearrange the graph.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuestEditor;
