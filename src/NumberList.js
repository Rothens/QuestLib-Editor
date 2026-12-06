import React, { useState } from "react";

// An editable set of ids.
export default function NumberList({ label, itemLabel, values, onChange, darkMode }) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const value = parseInt(draft, 10);
    if (!Number.isNaN(value) && !values.includes(value)) {
      onChange([...values, value]);
      setDraft("");
    }
  };

  return (
    <div>
      <div className={`block text-sm font-medium ${darkMode ? "text-gray-300" : "text-gray-700"} mb-1`}>{label}</div>
      <div className="flex space-x-2 mb-2">
        <input
          type="number"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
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
          placeholder={`Enter ${itemLabel}`}
        />
        <button onClick={add} aria-label={`Add to ${label}`} className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600">
          Add
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {values.map((value) => (
          <div key={value} className={`${darkMode ? "bg-gray-700" : "bg-gray-200"} px-3 py-1 rounded flex items-center space-x-2`}>
            <span>
              {itemLabel}: {value}
            </span>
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
