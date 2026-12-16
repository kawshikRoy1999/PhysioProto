/**
 * App-wide styles that must reach inside Fluent web components' shadow DOM.
 *
 * Page CSS (styles.css) cannot style elements inside a component's shadow root, so these sheets are
 * adopted into the shadow roots of the listed Fluent elements. Colours come from custom properties
 * (--sb-*, Fluent tokens, --color-*), which inherit through the shadow boundary, so the look is still
 * set in one place.
 *
 * 1. Scrollbars: the same slim pill as the page (drawer/dialog panels, textarea, listbox).
 * 2. Fields: one even 1px outline on all four sides. Fluent's default adds a darker bottom stroke and a
 *    2px brand underline on focus; here focus is a brand border with a soft brand ring instead.
 */
const SCROLLBAR_CSS = `
::-webkit-scrollbar { width: var(--sb-size, 10px); height: var(--sb-size, 10px); background: transparent; }
::-webkit-scrollbar-track, ::-webkit-scrollbar-track-piece, ::-webkit-scrollbar-corner { background: transparent; }
::-webkit-scrollbar-thumb { background-color: var(--sb-thumb); border: 3px solid transparent; border-radius: 999px; background-clip: content-box; min-height: 32px; }
::-webkit-scrollbar-thumb:hover, ::-webkit-scrollbar-thumb:active { background-color: var(--sb-thumb-hover); }
::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
@supports not selector(::-webkit-scrollbar) { * { scrollbar-width: thin; scrollbar-color: var(--sb-ff); } }
`;

/* Text input / textarea draw their box on .root; the dropdown draws it on .control. The text input's own
   <input> also carries class="control", so every rule is scoped by host type to hit only the outer box.
   Adopted after Fluent's sheets, so equal-specificity rules win; !important beats Fluent's state rules. */
const FIELD_CSS = `
/* Text input / textarea: Fluent draws a real 1px border on .root. */
:host(:is(fluent-text-input, fluent-textarea)) .root {
  border: var(--strokeWidthThin, 1px) solid var(--colorNeutralStroke1) !important;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}
:host(:is(fluent-text-input, fluent-textarea)) .root::after { display: none !important; }
:host(:is(fluent-text-input, fluent-textarea)) :is(.root, :focus-visible) { outline: none !important; }
:host(:is(fluent-text-input, fluent-textarea):hover) .root { border-color: var(--colorNeutralStroke1Hover) !important; }
:host(:is(fluent-text-input, fluent-textarea):focus-within) .root { border-color: var(--color-brand, #f26522) !important; box-shadow: 0 0 0 3px rgb(242 101 34 / 0.16); }
:host(:is(.pq-invalid, [aria-invalid="true"])) .root { border-color: var(--colorPaletteRedBorder2, #b42318) !important; }
:host(:is(.pq-invalid, [aria-invalid="true"]):focus-within) .root { box-shadow: 0 0 0 3px rgb(180 35 24 / 0.14); }
:host(:is([disabled], :disabled)) .root { border-color: var(--colorNeutralStrokeDisabled) !important; box-shadow: none; }
/* The inner native input/textarea is borderless; the outer box carries the look. */
:host(:is(fluent-text-input, fluent-textarea)) :is(input, textarea).control { border: 0 !important; outline: none !important; box-shadow: none !important; background: transparent; }

/* Dropdown: Fluent draws its 1px outline as an inset shadow on .control (no border), so keep that single
   line — adding a border on top doubled it — and drop the darker bottom stroke and brand underline. */
:host(fluent-dropdown) .control {
  min-width: 0 !important; /* the field follows its column, also below Fluent's 160px */
  border: 0 !important;
  box-shadow: inset 0 0 0 1px var(--colorNeutralStroke1) !important;
  transition: box-shadow 120ms ease;
}
:host(fluent-dropdown) .control::before, :host(fluent-dropdown) .control::after { display: none !important; }
:host(fluent-dropdown:not([disabled])) .control, :host(fluent-dropdown:not([disabled])) ::slotted(button) { cursor: pointer; }
:host(fluent-dropdown) :is(.control, .control:focus-visible, :focus-visible) { outline: none !important; }
:host(fluent-dropdown) .control:hover { box-shadow: inset 0 0 0 1px var(--colorNeutralStroke1Hover) !important; }
:host(fluent-dropdown:is(:state(open), :focus-within)) .control { box-shadow: inset 0 0 0 1px var(--color-brand, #f26522), 0 0 0 3px rgb(242 101 34 / 0.16) !important; }
:host(fluent-dropdown:is(.pq-invalid, [aria-invalid="true"])) .control { box-shadow: inset 0 0 0 1px var(--colorPaletteRedBorder2, #b42318) !important; }
:host(fluent-dropdown:is(.pq-invalid, [aria-invalid="true"]):focus-within) .control { box-shadow: inset 0 0 0 1px var(--colorPaletteRedBorder2, #b42318), 0 0 0 3px rgb(180 35 24 / 0.14) !important; }
:host(fluent-dropdown:is([disabled], :disabled)) .control { box-shadow: inset 0 0 0 1px var(--colorNeutralStrokeDisabled) !important; }
`;

/* Drawer widths: Fluent pins sizes in px (large = 940px), which overflows small screens and ignores our sizing.
   Medium 560 / large 900, never wider than the viewport. */
const DRAWER_CSS = `
:host([size="medium"]) dialog, :host(:not([size])) dialog { width: min(560px, 100vw) !important; max-width: 100vw !important; }
:host([size="large"]) dialog { width: min(900px, 100vw) !important; max-width: 100vw !important; }
`;

const SHEETS: { css: string; hosts: string[] }[] = [
  { css: DRAWER_CSS, hosts: ['fluent-drawer'] },
  { css: SCROLLBAR_CSS, hosts: ['fluent-drawer', 'fluent-drawer-body', 'fluent-dialog', 'fluent-dialog-body', 'fluent-textarea', 'fluent-listbox'] },
  { css: FIELD_CSS, hosts: ['fluent-text-input', 'fluent-textarea', 'fluent-dropdown'] },
];

export function installFluentShadowStyles(): void {
  if (typeof document === 'undefined' || !('adoptedStyleSheets' in Document.prototype)) return;
  const entries = SHEETS.map(({ css, hosts }) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    return { sheet, selector: hosts.join(',') };
  });
  const allTags = [...new Set(SHEETS.flatMap(s => s.hosts))];
  const anyHost = allTags.join(',');

  const apply = (el: Element) => {
    const root = el.shadowRoot;
    if (!root) return;
    const add = entries.filter(e => el.matches(e.selector) && !root.adoptedStyleSheets.includes(e.sheet)).map(e => e.sheet);
    if (add.length) root.adoptedStyleSheets = [...root.adoptedStyleSheets, ...add];
  };
  // Fluent (FAST) assigns its own adoptedStyleSheets while connecting, replacing anything added earlier,
  // so apply now and again once the element has finished rendering. apply() is idempotent.
  const adopt = (el: Element) => {
    apply(el);
    requestAnimationFrame(() => apply(el));
    setTimeout(() => apply(el), 250);
  };
  const scan = (node: ParentNode) => {
    if (node instanceof Element && node.matches(anyHost)) adopt(node);
    node.querySelectorAll(anyHost).forEach(adopt);
  };

  // Elements may be added before their custom-element class upgrades them; re-scan once each is defined.
  allTags.forEach(tag => customElements.whenDefined(tag).then(() => scan(document)));
  new MutationObserver(records => {
    for (const r of records) r.addedNodes.forEach(n => { if (n instanceof Element) scan(n); });
  }).observe(document.documentElement, { childList: true, subtree: true });
}
