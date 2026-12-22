// The home page: the workload form, the result and the save box.
import { api, el, hourLabel, showErrors } from "./common.js";
import { trafficChart } from "./charts.js";
import { renderResults } from "./results.js";

const form = document.getElementById("workload");
const errors = document.getElementById("form-errors");
const template = document.getElementById("template");
const paste = document.getElementById("paste");
const saveForm = document.getElementById("save");
const saveStatus = document.getElementById("save-status");

const hourInputs = Array.from({ length: 24 }, (_, hour) => {
  const input = el("input", { type: "number", min: 0, step: "any", value: 0 });
  document.getElementById("hours").append(el("label", {}, hourLabel(hour), input));
  return input;
});
const chart = trafficChart(document.getElementById("traffic-chart"), Array(24).fill(0));

// An empty box becomes NaN, which the server rejects with a message, not a silent 0.
const toNumber = (input) => (input.value.trim() === "" ? NaN : Number(input.value));

function setTraffic(values) {
  hourInputs.forEach((input, i) => (input.value = values[i]));
  drawTraffic();
}

function drawTraffic() {
  chart.data.datasets[0].data = hourInputs.map((input) => Number(input.value));
  chart.update();
}

function readWorkload() {
  const field = form.elements;
  return {
    users: toNumber(field.users),
    traffic: hourInputs.map(toNumber),
    storageGb: toNumber(field.storageGb),
    dataOutGb: toNumber(field.dataOutGb),
    needsOsControl: field.needsOsControl.checked,
    dataOnCampus: field.dataOnCampus.checked,
    sharedWithColleges: field.sharedWithColleges.checked,
    vmSize: field.vmSize.value,
  };
}

let lastWorkload; // what the results on screen were worked out from, so that is what gets saved

async function estimate() {
  const button = form.querySelector("button.primary");
  button.disabled = true;
  try {
    const result = await api("/api/estimate", readWorkload());
    showErrors(errors, null);
    renderResults(document.getElementById("results"), result);
    lastWorkload = result.workload;
    saveStatus.replaceChildren();
    saveForm.hidden = false;
  } catch (error) {
    showErrors(errors, error);
  } finally {
    button.disabled = false;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  estimate();
});

document.getElementById("hours").addEventListener("input", () => {
  template.value = "custom";
  drawTraffic();
});

paste.addEventListener("input", () => {
  const values = paste.value.split(/[\s,;]+/).filter(Boolean).map(Number);
  const valid = values.length === 24 && values.every((n) => Number.isFinite(n) && n >= 0);
  paste.setCustomValidity(valid || !paste.value ? "" : `Enter exactly 24 numbers. You have ${values.length}.`);
  if (valid) {
    template.value = "custom";
    setTraffic(values);
  }
});
paste.addEventListener("change", () => paste.reportValidity());

saveForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = saveForm.querySelector("button");
  button.disabled = true;
  saveStatus.textContent = "Saving…";
  try {
    const saved = await api("/api/scenarios", { name: saveForm.elements.name.value, workload: lastWorkload });
    const link = el("a", { href: saved.url, textContent: location.origin + saved.url });
    saveStatus.replaceChildren("Saved. Share this link: ", link);
  } catch (error) {
    saveStatus.textContent = (error.messages ?? ["Could not save."]).join(" ");
  } finally {
    button.disabled = false;
  }
});

try {
  const { templates } = await api("/api/config");
  template.append(
    ...Object.entries(templates).map(([id, t]) => el("option", { value: id, textContent: t.label })),
    el("option", { value: "custom", textContent: "My own values" }));
  template.addEventListener("change", () => {
    if (templates[template.value]) setTraffic(templates[template.value].traffic);
    else document.querySelector("details").open = true;
  });
  setTraffic(templates[template.value].traffic);
  await estimate();
} catch (error) {
  showErrors(errors, error);
}
