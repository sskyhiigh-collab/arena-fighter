export const DEV = /[?&]dev\b/.test(location.search);
export const HIDDEN_CHARS = ['gigabowser', 'littlemac', 'megaman', 'peach'];
if (DEV) for (const e of document.querySelectorAll('[data-dev]')) e.hidden = false;
