// The goals page is gone; only the icon picker other pages use stays. Stored goal records are kept.
import { html, Icon } from '../ui.js';

export const IconPick = ({ icons, value, onPick }) => html`<div class="chips" role="group" aria-label="Icon">${icons.map(i => html`<button type="button" class="chip icon-pick" aria-label=${i.replaceAll('-', ' ')} aria-pressed=${i === value} onClick=${() => onPick(i)}><${Icon} n=${i} fill size=${20}/></button>`)}</div>`;
