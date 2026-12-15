/**
 * Fluent UI (Microsoft Fluent 2) bootstrap.
 * - Registers the Fluent UI Web Components used by the app (@fluentui/web-components v3, framework-agnostic).
 * - Generates a full Fluent light theme from the PhysioQinesis logo orange ramp (@fluentui/tokens) and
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

/** Orange ramp around #F26522, the primary colour of physioqinesis.com (step 80). */
export const BRAND: BrandVariants = {
  10: '#1f0a02', 20: '#331104', 30: '#571f04', 40: '#772b06', 50: '#953607', 60: '#b8430a',
  70: '#d95416', 80: '#f26522', 90: '#f47a40', 100: '#f68e5c', 110: '#f7a279', 120: '#f9b696',
  130: '#fac9b2', 140: '#fcdccd', 150: '#fdece3', 160: '#fef5f0',
};

export function setupFluent(): void {
  const theme = createLightTheme(BRAND) as unknown as Record<string, string | number>;
  // Fluent's own type ramp and font stack (Segoe UI Variable on Windows), replaced by Poppins, the text font of physioqinesis.com (bundled locally).
  theme['fontFamilyBase'] = "'Poppins', 'Segoe UI', system-ui, -apple-system, sans-serif";
  theme['fontFamilyNumeric'] = theme['fontFamilyBase'];
  // Compact type ramp: one step denser than Fluent's default so 100% zoom on a 1366px laptop isn't oversized.
  Object.assign(theme, {
    fontSizeBase200: '11.5px', lineHeightBase200: '16px',
    fontSizeBase300: '13px', lineHeightBase300: '18px',
    fontSizeBase400: '15px', lineHeightBase400: '20px',
    fontSizeBase500: '18px', lineHeightBase500: '24px',
    fontSizeBase600: '22px', lineHeightBase600: '28px',
  });
  theme['colorNeutralBackground2'] = '#fafafa';
  theme['colorNeutralBackground3'] = '#f6f6f6';
  // Orange text needs the darker step to stay readable on white (5.4:1); fills keep the site's exact orange.
  for (const t of ['colorBrandForeground1', 'colorBrandForeground2', 'colorCompoundBrandForeground1', 'colorBrandForegroundLink']) theme[t] = BRAND[60];
  for (const t of ['colorCompoundBrandForeground1Hover', 'colorCompoundBrandForeground1Pressed', 'colorBrandForegroundLinkHover', 'colorBrandForegroundLinkPressed']) theme[t] = BRAND[50];
  theme['colorBrandBackgroundPressed'] = BRAND[60];
  setTheme(theme);
}
