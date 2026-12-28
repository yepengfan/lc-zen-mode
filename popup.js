"use strict";

const toggles = Array.from(document.querySelectorAll("[role='switch']"));
const timerMode = document.querySelector("#timerMode");
const modes = Array.from(timerMode.querySelectorAll("input"));
const countdownMinutes = document.querySelector("#countdownMinutes");
const autoStartTimer = document.querySelector("#autoStartTimer");
const timer = document.querySelector("#timer");
const status = document.querySelector("#status");
const announcement = document.querySelector("#announcement");
const reset = document.querySelector("#reset");
// Each control's id is its storage key. The two timer mode radios save as one control.
const controls = [...toggles, timerMode, countdownMinutes];
const doneMs = 1500;
const saved = new Map();
const current = new Map();
let writes = Promise.resolve();
let doneTimer = 0;

// Markup defaults (checked, value) are what a missing storage key means, here and after Reset.
function displayPreference(control, value) {
  if (control === timerMode) {
    const mode = value === "countdown" ? "countdown" : "stopwatch";
    modes.find(radio => radio.value === mode).checked = true;
  } else if (control === countdownMinutes) {
    control.value = value ?? control.defaultValue;
    if (!control.validity.valid) control.value = control.defaultValue;
    control.removeAttribute("aria-invalid");
  } else {
    control.checked = typeof value === "boolean" ? value : control.defaultChecked;
  }
}

function readPreference(control) {
  if (control === timerMode) return modes.find(radio => radio.checked).value;
  return control === countdownMinutes ? control.valueAsNumber : control.checked;
}

function refresh() {
  // Mode and minutes do nothing while the timer is started by hand.
  timer.hidden = !autoStartTimer.checked;
  countdownMinutes.parentElement.hidden = readPreference(timerMode) !== "countdown";
  if (doneTimer) return;
  const atDefaults = toggles.every(toggle => toggle.checked === toggle.defaultChecked);
  reset.textContent = "Reset";
  // aria-disabled, unlike disabled, leaves keyboard focus on the button after a reset.
  reset.setAttribute("aria-disabled", atDefaults);
  reset.title = atDefaults ? "All switches are at their defaults" : "Restore every switch. Timer mode and minutes stay.";
}

function finishDone() {
  clearTimeout(doneTimer);
  doneTimer = 0;
  announcement.textContent = "";
  refresh();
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
      status.textContent = message;
    }
  });
}

function resetToggles() {
  if (doneTimer || reset.getAttribute("aria-disabled") === "true") return;
  const values = toggles.map(toggle => {
    displayPreference(toggle, undefined);
    current.set(toggle, toggle.checked);
    return [toggle, toggle.checked];
  });
  status.textContent = "";
  reset.textContent = "Done";
  announcement.textContent = "All switches restored to their defaults.";
  doneTimer = setTimeout(finishDone, doneMs);
  refresh();
  // Removing the keys restores the defaults, exactly like a fresh install. Open problems react through storage.onChanged.
  persist(() => chrome.storage.local.remove(toggles.map(toggle => toggle.id)), values,
    "Could not reset the switches. Try again.");
}

function changePreference(control) {
  if (control === countdownMinutes) {
    control.setAttribute("aria-invalid", !control.validity.valid);
    if (!control.validity.valid) return;
  }
  const value = readPreference(control);
  current.set(control, value);
  status.textContent = "";
  refresh();
  persist(() => chrome.storage.local.set({ [control.id]: value }), [[control, value]],
    "Could not save this choice. Try again.");
}

chrome.storage.local.get(controls.map(control => control.id)).then(settings => {
  for (const input of [...toggles, ...modes, countdownMinutes]) input.disabled = false;
  for (const control of controls) {
    displayPreference(control, settings[control.id]);
    saved.set(control, readPreference(control));
    current.set(control, readPreference(control));
    control.addEventListener(control === countdownMinutes ? "input" : "change", () => changePreference(control));
  }
  countdownMinutes.addEventListener("blur", () => {
    if (countdownMinutes.validity.valid) return;
    displayPreference(countdownMinutes, current.get(countdownMinutes));
    status.textContent = `Enter 1 to 600 minutes. Kept at ${countdownMinutes.value}.`;
  });
  reset.addEventListener("click", resetToggles);
  refresh();
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.setAttribute("data-ready", "")));
}, () => {
  status.textContent = "Could not load your choices. Reopen the popup to try again.";
});
