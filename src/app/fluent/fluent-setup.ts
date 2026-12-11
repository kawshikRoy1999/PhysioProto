/**
 * Fluent UI (Microsoft Fluent 2) bootstrap.
 * - Registers the Fluent UI Web Components used by the app (@fluentui/web-components v3, framework-agnostic).
 * - Generates a full Fluent light theme from the PhysioQinesis teal brand ramp (@fluentui/tokens) and
 *   applies it as CSS custom properties (--colorBrandBackground, --fontFamilyBase, …) on the document.
 * Everything is bundled locally; no network requests.
 */
import { setTheme } from '@fluentui/web-components/theme/set-theme.js';
import { createLightTheme, type BrandVariants } from '@fluentui/tokens';

import '@fluentui/web-components/avatar.js';
import '@fluentui/web-components/badge.js';
import '@fluentui/web-components/button.js';
import '@fluentui/web-components/anchor-button.js';
import '@fluentui/web-components/counter-badge.js';
import '@fluentui/web-components/dialog.js';
import '@fluentui/web-components/dialog-body.js';
import '@fluentui/web-components/divider.js';
import '@fluentui/web-components/drawer.js';
import '@fluentui/web-components/drawer-body.js';
import '@fluentui/web-components/dropdown.js';
import '@fluentui/web-components/field.js';
import '@fluentui/web-components/label.js';
import '@fluentui/web-components/link.js';
import '@fluentui/web-components/listbox.js';
import '@fluentui/web-components/message-bar.js';
import '@fluentui/web-components/option.js';
import '@fluentui/web-components/progress-bar.js';
import '@fluentui/web-components/radio.js';
import '@fluentui/web-components/radio-group.js';
import '@fluentui/web-components/spinner.js';
import '@fluentui/web-components/switch.js';
import '@fluentui/web-components/tab.js';
import '@fluentui/web-components/tablist.js';
import '@fluentui/web-components/text-input.js';
import '@fluentui/web-components/textarea.js';
import '@fluentui/web-components/toggle-button.js';
import '@fluentui/web-components/tooltip.js';

/** Teal brand ramp (80 = #087F83, the spec primary). */
export const BRAND: BrandVariants = {
  10: '#011415', 20: '#022326', 30: '#033235', 40: '#044146', 50: '#055156', 60: '#066167',
  70: '#076b6e', 80: '#087f83', 90: '#269195', 100: '#45a3a6', 110: '#64b4b7', 120: '#83c5c8',
  130: '#a2d6d8', 140: '#c1e6e7', 150: '#dff2f3', 160: '#eff9f9',
};

export function setupFluent(): void {
  const theme = createLightTheme(BRAND) as unknown as Record<string, string | number>;
  // Fluent's own type ramp and font stack (Segoe UI Variable on Windows), with Inter as the bundled fallback elsewhere.
  theme['fontFamilyBase'] = "'Inter Variable', 'Segoe UI', system-ui, -apple-system, sans-serif";
  theme['fontFamilyNumeric'] = theme['fontFamilyBase'];
  // Compact type ramp: one step denser than Fluent's default so 100% zoom on a 1366px laptop isn't oversized.
  Object.assign(theme, {
    fontSizeBase200: '11.5px', lineHeightBase200: '16px',
    fontSizeBase300: '13px', lineHeightBase300: '18px',
    fontSizeBase400: '15px', lineHeightBase400: '20px',
    fontSizeBase500: '18px', lineHeightBase500: '24px',
    fontSizeBase600: '22px', lineHeightBase600: '28px',
  });
  theme['colorNeutralBackground2'] = '#f7fafa';
  theme['colorNeutralBackground3'] = '#f4f7f8';
  setTheme(theme);
}
