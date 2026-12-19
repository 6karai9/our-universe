---
name: extend-sections
description: >-
  Use when adding, redesigning, or extending UI sections (Memories Gallery,
  Our Timeline, Love Letter, Special Moments) or navigation items in Our Universe.
---

# Extending UI Sections

Follow this workflow to add or update sections without loading or modifying 3D canvas code.

## Steps

1. **Register Section ID (if adding a new section)**
   - Add the new union member to `ActiveSection` in [src/types/memory.ts](../../../src/types/memory.ts).
   - Add the menu/dock entry in `NAV_ITEMS` inside [src/components/ui/Navigation.tsx](../../../src/components/ui/Navigation.tsx).

2. **Create or Edit the Section Module**
   - Keep each section self-contained (<150 lines) inside `src/components/ui/sections/<Name>Section.tsx`.
   - Reuse `useUniverseStore` selectors (`memories`, `setActiveSection`, `setSelectedMemory`) cleanly — never subscribe to whole store state.
   - Wire it inside [src/components/ui/SectionDrawer.tsx](../../../src/components/ui/SectionDrawer.tsx).

3. **Style in Domain CSS**
   - Add styles strictly to [src/styles/sections.css](../../../src/styles/sections.css) using CSS variables from `base.css` (`--midnight`, `--navy`, `--violet`, `--lavender`, `--pink`, `--pearl`, `--champagne`).
   - Verify mobile rules under `@media (max-width: 640px)`.

4. **Validate**
   - Run `npm.cmd run typecheck` in workspace root to confirm zero TypeScript errors.
