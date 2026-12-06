# QuestLib-Editor
An editor for QuestLib, online at https://rothens.github.io/QuestLib-Editor/

- Quests are kept in your browser while you work; **Save to JSON** writes the file for your game.
- The list at the top of the quest list shows everything QuestLib 2.0 would reject.
- Fields the editor does not know are kept as they are.
- "Must be turned in", "Repeatable" and the turn-in characters need QuestLib 2.0. They are only written to the file when used.
- Changes in the form are not lost silently: the editor shows "(unsaved changes)", asks before they are thrown away, and keeps **Save Quest** in view at the bottom.
- Everything can be used with the keyboard: the quest list, the graph nodes (Tab, then Enter), file loading, and a "Skip to the quest form" link. Fields are labelled and have a visible focus ring.
- Messages (errors, "Saved quest 3.") appear next to what they are about instead of in pop-up boxes.
- The layout stacks on narrow windows. The graph can be dragged and zoomed, and a long quest list can be searched.

## Names instead of ids

Quest files contain numeric ids. To work with names, import a **dictionary**: a small JSON file that names the ids of your game. **Sample Dictionary** downloads one that fits the sample quests.

```json
{
  "npcs":     { "101": "Elder Mira", "102": "Baker Tom" },
  "items":    { "301": "Firewood", "55": "Healing Potion" },
  "monsters": { "401": "Goblin" },
  "places":   { "501": "North Watchtower" }
}
```

- All four sections are optional, and so is the dictionary itself. Names must be unique within a section, ignoring case.
- Quest givers, turn-in characters and `npcs` go together, as do item rewards and `items`. An objective looks its subject up by its type: KILL in `monsters`, GATHER and USE in `items`, VISIT in `places`, TALK in `npcs`.
- Where an id is asked for you can type a name (suggestions appear), a name as shown such as `Baker Tom (102)`, or a plain number. Numbers that are not in the dictionary still work.
- Names are shown next to the ids. The saved quest file is not changed by this and contains only ids.
- The dictionary is kept in your browser, not in the quest file. **Clear** removes it.

## Development
```sh
npm ci
npm start          # local editor
npm run test:ci    # tests
npm run build
```
