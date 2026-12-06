"use strict";

const controls = Array.from(document.querySelectorAll("input, select"));
const status = document.querySelector("[role='status']");
const timerMode = document.querySelector("#timerMode");
const countdownMinutes = document.querySelector("#countdownMinutes");

function showError(message) {
  status.textContent = message;
  status.hidden = false;
}

function displayPreference(control, value) {
  if (control.type === "checkbox") control.checked = typeof value === "boolean" ? value : control.defaultChecked;
  else if (control === timerMode) {
    control.value = value === "countdown" ? "countdown" : "stopwatch";
    countdownMinutes.parentElement.hidden = control.value !== "countdown";
  } else {
    control.value = value ?? control.defaultValue;
    if (!control.validity.valid) control.value = control.defaultValue;
  }
}

function readPreference(control) {
  if (control.type === "checkbox") return control.checked;
  return control === countdownMinutes ? control.valueAsNumber : control.value;
}

chrome.storage.local.get(controls.map(control => control.id)).then(settings => {
  for (const control of controls) {
    let pending = Promise.resolve();
    control.disabled = false;
    displayPreference(control, settings[control.id]);
    let saved = readPreference(control);
    let current = saved;
    const event = control === countdownMinutes ? "input" : "change";
    control.addEventListener(event, () => {
      if (!control.validity.valid) return;
      const value = readPreference(control);
      current = value;
      if (control === timerMode) displayPreference(control, value);
      status.hidden = true;
      pending = pending.then(async () => {
        try {
          await chrome.storage.local.set({ [control.id]: value });
          saved = value;
        } catch {
          if (current === value) {
            current = saved;
            displayPreference(control, saved);
          }
          showError("Could not save this choice. Try again.");
        }
      });
    });
    if (control === countdownMinutes) control.addEventListener("blur", () => {
      if (control.validity.valid) return;
      displayPreference(control, current);
      showError("Choose between 1 and 600 minutes.");
    });
  }
}, () => showError("Could not load preferences. Reopen the popup to try again."));
