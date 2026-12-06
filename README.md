# QuestLib-Editor
An editor for QuestLib, online at https://rothens.github.io/QuestLib-Editor/

- Quests are kept in your browser while you work; **Save to JSON** writes the file for your game.
- The list at the top of the quest list shows everything QuestLib 2.0 would reject.
- Fields the editor does not know are kept as they are.
- "Must be turned in", "Repeatable" and the turn-in characters need QuestLib 2.0. They are only written to the file when used.

## Development
```sh
npm ci
npm start          # local editor
npm run test:ci    # tests
npm run build
```
