"use strict";

const controls = Array.from(document.querySelectorAll("input, select"));
const toggles = controls.filter(control => control.type === "checkbox");
const status = document.querySelector("[role='status']");
const timerMode = document.querySelector("#timerMode");
const countdownMinutes = document.querySelector("#countdownMinutes");
const reset = document.querySelector("#reset");
const doneMs = 1500;
const saved = new Map();
const current = new Map();
let writes = Promise.resolve();
let doneTimer = 0;

function showError(message) {
  status.textContent = message;
  status.hidden = false;
}

// Markup defaults (checked, value) are what a missing storage key means, here and after Reset.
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

function refreshReset() {
  if (doneTimer) return;
  delete reset.dataset.done;
  reset.textContent = "Reset";
  reset.disabled = toggles.every(toggle => toggle.checked === toggle.defaultChecked);
  reset.title = reset.disabled ? "All toggles are at their defaults" : "Reset all toggles to their defaults";
}

function finishDone() {
  clearTimeout(doneTimer);
  doneTimer = 0;
  refreshReset();
}

// Writes run in order, so a Reset cannot be overtaken by an earlier toggle change or the reverse.
function persist(write, values, message) {
  writes = writes.then(async () => {
    try {
      await write();
      for (const [control, value] of values) saved.set(control, value);
    } catch {
      for (const [control, value] of values) {
        if (current.get(control) !== value) continue;
        current.set(control, saved.get(control));
        displayPreference(control, saved.get(control));
      }
      finishDone();
      showError(message);
    }
  });
}

function resetToggles() {
  if (doneTimer) return;
  const values = toggles.map(toggle => {
    displayPreference(toggle, undefined);
    current.set(toggle, toggle.checked);
    return [toggle, toggle.checked];
  });
  status.hidden = true;
  reset.textContent = "Done";
  reset.dataset.done = "";
  doneTimer = setTimeout(finishDone, doneMs);
  // Removing the keys restores the defaults, exactly like a fresh install. Open problems react through storage.onChanged.
  persist(() => chrome.storage.local.remove(toggles.map(toggle => toggle.id)), values,
    "Could not reset the toggles. Try again.");
}

chrome.storage.local.get(controls.map(control => control.id)).then(settings => {
  for (const control of controls) {
    control.disabled = false;
    displayPreference(control, settings[control.id]);
    saved.set(control, readPreference(control));
    current.set(control, readPreference(control));
    const event = control === countdownMinutes ? "input" : "change";
    control.addEventListener(event, () => {
      if (!control.validity.valid) return;
      const value = readPreference(control);
      current.set(control, value);
      if (control === timerMode) displayPreference(control, value);
      status.hidden = true;
      refreshReset();
      persist(() => chrome.storage.local.set({ [control.id]: value }), [[control, value]],
        "Could not save this choice. Try again.");
    });
    if (control === countdownMinutes) control.addEventListener("blur", () => {
      if (control.validity.valid) return;
      displayPreference(control, current.get(control));
      showError("Choose between 1 and 600 minutes.");
    });
  }
  reset.addEventListener("click", resetToggles);
  refreshReset();
}, () => showError("Could not load preferences. Reopen the popup to try again."));
