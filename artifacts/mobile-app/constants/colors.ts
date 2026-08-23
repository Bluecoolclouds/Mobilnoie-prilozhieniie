/**
 * Semantic design tokens for the mobile app.
 *
 * These tokens mirror the naming conventions used in web artifacts (index.css)
 * so that multi-artifact projects share a cohesive visual identity.
 *
 * Replace the placeholder values below with values that match the project's
 * brand. If a sibling web artifact exists, read its index.css and convert the
 * HSL values to hex so both artifacts use the same palette.
 *
 * To add dark mode, add a `dark` key with the same token names.
 * The useColors() hook will automatically pick it up.
 */

const colors = {
  light: {
    text: '#263338',
    tint: '#c7433d',
    background: '#f4f2ec',
    foreground: '#263338',
    card: '#f8f6f0',
    cardForeground: '#263338',
    primary: '#c7433d',
    primaryForeground: '#fffaf3',
    secondary: '#e8efea',
    secondaryForeground: '#526264',
    muted: '#ebe8e0',
    mutedForeground: '#829092',
    accent: '#f3e1dd',
    accentForeground: '#a33e37',
    destructive: '#c7433d',
    destructiveForeground: '#fffaf3',
    border: '#ddd9d0',
    input: '#d7d8d1',
    elevated: '#fffdf8',
    success: '#86a39e',
    overlay: 'rgba(38, 51, 56, 0.32)',
  },
  dark: {
    text: '#f7f5ef',
    tint: '#e36059',
    background: '#090a0a',
    foreground: '#f7f5ef',
    card: '#171919',
    cardForeground: '#f7f5ef',
    primary: '#c7433d',
    primaryForeground: '#fffaf3',
    secondary: '#242827',
    secondaryForeground: '#d9dedb',
    muted: '#151717',
    mutedForeground: '#9da6a3',
    accent: '#3a2524',
    accentForeground: '#f1b7b1',
    destructive: '#c7433d',
    destructiveForeground: '#fffaf3',
    border: '#2d3030',
    input: '#343636',
    elevated: '#202323',
    success: '#9db4aa',
    overlay: 'rgba(2, 3, 3, 0.74)',
  },
  radius: 18,
};

export default colors;
