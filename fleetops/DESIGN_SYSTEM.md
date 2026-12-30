# FleetOps design system

Retain the existing light FleetOps admin theme and DM Sans Variable typography. Use the semantic surface, ink, muted, danger, line and blue tokens in src/style.css. Use the shared 8 px and 16 px spacing, card radius, elevation and body size. Existing CSS breakpoints keep the rail on wide displays, collapse navigation at 960 px and use a two-column workspace tab grid at 600 px.

Use components/ui.tsx for fields, selects, search, metrics, status pills, dialogs, paginated tables and export actions. Keep labels visible. Pair icon-only controls with accessible names. Keep the skip link first in the keyboard sequence and a clear focus ring. Give overflow regions a keyboard stop. Respect reduced motion. Use confirmation steps for risky commands.

Report options change sort order and visible columns in memory. At least one column stays visible. Exports retain the authorized full report and original order. No new theme, animation framework or competing component kit was added.
