import React, { useId, useState } from "react";
import { describe, hasSection, resolve, suggestions } from "./dictionary";

// An editable set of ids. With a dictionary that has a section for these ids, names can be typed, picked and shown instead.
export default function NumberList({ label, itemLabel, values, onChange, darkMode, dictionary, section }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const listId = useId();
  const named = hasSection(dictionary, section);

  const add = () => {
    if (draft.trim() === "") return;
    const result = resolve(dictionary, section, draft);
    if (result.error) {
      setError(result.error);
      return;
    }
    setError("");
    if (!values.includes(result.id)) onChange([...values, result.id]);
    setDraft("");
  };

  return (
    <div>
      <div className={`block text-sm font-medium ${darkMode ? "text-gray-300" : "text-gray-700"} mb-1`}>{label}</div>
      <div className="flex space-x-2 mb-2">
        <input
          type={named ? "text" : "number"}
          list={named ? listId : undefined}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          aria-label={label}
          className={`w-full p-2 border rounded ${
            darkMode ? "bg-gray-700 text-white border-gray-600" : "bg-white text-gray-900 border-gray-300"
          }`}
          placeholder={named ? `Enter a name or ${itemLabel}` : `Enter ${itemLabel}`}
        />
        {named && (
          <datalist id={listId}>
            {suggestions(dictionary, section).map(({ id, name }) => (
              <option key={id} value={name}>
                {id}
              </option>
            ))}
          </datalist>
        )}
        <button onClick={add} aria-label={`Add to ${label}`} className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600">
          Add
        </button>
      </div>
      {error && (
        <div role="alert" className={`text-sm mb-2 ${darkMode ? "text-red-400" : "text-red-600"}`}>
          {error}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {values.map((value) => (
          <div key={value} className={`${darkMode ? "bg-gray-700" : "bg-gray-200"} px-3 py-1 rounded flex items-center space-x-2`}>
            <span>{named && describe(dictionary, section, value) !== String(value) ? describe(dictionary, section, value) : `${itemLabel}: ${value}`}</span>
            <button
              onClick={() => onChange(values.filter((v) => v !== value))}
              aria-label={`Remove ${itemLabel} ${value}`}
              className={darkMode ? "text-red-400 hover:text-red-300" : "text-red-500 hover:text-red-700"}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
