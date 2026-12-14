# Mobile and responsive audit

**Audit method:** source inspection and the existing Playwright test plan. No browser screenshot, physical handset, or automated browser run is available from this worktree yet; this is not a claim of a device-verified pass.

## Existing public shell

- The desktop shell retains the draggable-window experience at larger widths and uses full-screen/mobile sheet behavior, touch action sheets, a dedicated mobile Apps launcher, safe-area-aware chrome, and a compact/overflowing dock at smaller widths.
- The dock regression script checks 320, 375, 390, 430, 768, 1024, 1440, and 1920 CSS-pixel widths and checks that the dock and its inner content remain in bounds. The existing app-window regression covers 320-pixel layouts and emulated touch navigation.
- CMS page content uses one-column base layouts with wider grids at `sm`/`md` breakpoints. Page blocks preserve the document's array order.
- Contact stacks its information and form on narrow screens and switches to two columns at `md`. Contact inputs use 16px text on small screens to reduce iOS focus zoom.

## Owner control center

- At `lg` and above, navigation is a left sidebar; below that, a labeled section select replaces the sidebar.
- Editor fields start one column and move to two/three columns at larger breakpoints. Media details remain one column until `xl`; image selection grids grow from two to three/four columns as space permits.
- Inputs use a 16px base size and most interactive controls have a 40–44px minimum height. The header's sign-out button retains an accessible name even when its text label is hidden on narrow screens.
- The content area uses `min-w-0`/scroll containers to let long content wrap within the viewport. The top action/status row scrolls horizontally rather than shrinking action buttons to unusable widths.
- A disabled fieldset prevents editor controls from changing while a save, publish, or restore request is in flight. Unsaved content is also protected by a before-unload prompt and explicit restore/sign-out confirmations.
- Media upload is selectable through a button/file picker on touch devices; drag-and-drop is an additional desktop affordance, not the only upload path.

## Items to inspect visually before release

1. At 320px, inspect the admin top action row and error banner with a long message; ensure the Save/Preview/Publish controls remain reachable by horizontal scroll.
2. At 320px, inspect pages with long headings, long project titles, and many content blocks; verify no horizontal overflow.
3. In the Media Library at 320–390px, check both wide/portrait image crops, selection state, metadata labels, delete warning, and keyboard/screen-reader order.
4. On iOS Safari, check safe-area insets, browser keyboard behavior for page/slugs and contact URL fields, and the one-hour signed image URL timeout behavior.
5. On Android Chrome, check multi-file image selection, upload progress, pointer/touch editing, and keyboard dismissal after save.
6. Test the owner preview top badge at 320px and a landscape phone height.
7. Check zoom at 200% and system font scaling. The layouts are CSS-responsive; no device-specific accessibility certification has been performed.

Run the browser checklist in `docs/testing-guide.md` after installing Playwright Chromium. Physical device and assistive-technology testing remains an operator/release task.
