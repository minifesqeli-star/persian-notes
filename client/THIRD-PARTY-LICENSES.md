# Third-party licences — SAMPA Note

## Solar Icons — 480 Design

This application's icon system uses the **Solar Icon Set** by **480 Design**.

- Source: <https://github.com/480-Design/Solar-Icon-Set-React>
- Catalogue: <https://solar-icons.dev>
- Icon artwork licence: **Creative Commons Attribution 4.0 International (CC BY 4.0)**
- React package: `@solar-icons/react` (MIT)

All interface icons are consumed through `src/components/icons/index.tsx`, which
imports `Solar Line Duotone` as the application default and `Solar Bold` for the
selected navigation destination and the saved-note status mark only.

### Attribution

Icons designed by **480 Design** (Solar Icon Set), licensed under CC BY 4.0 —
<https://creativecommons.org/licenses/by/4.0/>.

### Notes on the migration

Every interface glyph that used to be an emoji character or a hand-picked symbol
is now a Solar icon. Emojis that are *content* — text the user typed, note bodies,
exported documents (Word/HTML task-list characters) and the math symbol palette —
are deliberately untouched: they belong to the document, not to the interface.
