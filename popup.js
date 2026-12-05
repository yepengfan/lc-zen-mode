"use strict";

const switches = Array.from(document.querySelectorAll("input[role='switch']"));
const status = document.querySelector("[role='status']");

function showError(message) {
  status.textContent = message;
  status.hidden = false;
}

chrome.storage.local.get(switches.map(control => control.id)).then(settings => {
  for (const control of switches) {
    let saved = settings[control.id] === true;
    let pending = Promise.resolve();
    control.checked = saved;
    control.disabled = false;
    control.addEventListener("change", () => {
      const checked = control.checked;
      status.hidden = true;
      pending = pending.then(async () => {
        try {
          await chrome.storage.local.set({ [control.id]: checked });
          saved = checked;
        } catch {
          if (control.checked === checked) control.checked = saved;
          showError("Could not save this choice. Try again.");
        }
      });
    });
  }
}, () => showError("Could not load visibility choices. Reopen the popup to try again."));
