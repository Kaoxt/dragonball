// HTML starts fetching the page module and catalog in parallel with the account
// check. Only execute code that assigns card URLs once the chosen view is known.
const entry = document.querySelector('link[rel="modulepreload"][data-card-page]');
await window.DragonSession?.ready;
await import(entry.href);
