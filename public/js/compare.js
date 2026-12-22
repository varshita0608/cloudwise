// Puts any two saved scenarios side by side. The choice is kept in the URL so it can be shared.
import { OPTION_NAMES, api, dateLabel, el, hourLabel, rupees, showErrors, table } from "./common.js";

const form = document.getElementById("pick");
const message = document.getElementById("message");
const output = document.getElementById("comparison");
const list = document.getElementById("list");

function rowsFor(a, b) {
  const row = (label, read) => [label, read(a.estimate), read(b.estimate)];
  const yesNo = (value) => (value ? "Yes" : "No");
  return [
    row("Recommended service model", (e) => e.recommendation.serviceModel.choice),
    row("Recommended deployment", (e) => e.recommendation.deploymentModel.choice),
    row("Users", (e) => e.workload.users.toLocaleString("en-IN")),
    row("Peak traffic", (e) => `${Math.max(...e.workload.traffic)} req/s`),
    row("Storage", (e) => `${e.workload.storageGb} GB`),
    row("Data out", (e) => `${e.workload.dataOutGb} GB`),
    row("Needs OS control", (e) => yesNo(e.workload.needsOsControl)),
    row("Data stays on campus", (e) => yesNo(e.workload.dataOnCampus)),
    ...Object.entries(OPTION_NAMES).map(([key, name]) => row(`${name}, a month`, (e) => rupees(e.costs[key].total))),
    row("Cheapest option", (e) => `${OPTION_NAMES[e.cheapest]} (${rupees(e.costs[e.cheapest].total)})`),
    row("Wasted by fixed provisioning", (e) => `${e.scaling.wastePercent}%`),
    row("Saved by scaling, a month", (e) => rupees(e.scaling.savedPerMonth)),
    row("SLA breach hours", (e) => e.scaling.breachHours.map(hourLabel).join(", ") || "None"),
    row("Best reserved and on-demand mix", (e) => `${e.mixedPlan.reserved} reserved, ${rupees(e.mixedPlan.compute)} compute`),
  ];
}

async function compare() {
  const [idA, idB] = [form.elements.a.value, form.elements.b.value];
  history.replaceState(null, "", `/compare?a=${encodeURIComponent(idA)}&b=${encodeURIComponent(idB)}`);
  try {
    const [a, b] = await Promise.all([idA, idB].map((id) => api(`/api/scenarios/${encodeURIComponent(id)}`)));
    // Ignore a slow answer if the user has already picked something else.
    if (idA !== form.elements.a.value || idB !== form.elements.b.value) return;
    showErrors(message, null);
    const link = (s) => el("a", { href: `/scenario/${s.id}`, textContent: s.name });
    output.replaceChildren(el("div", { className: "panel" }, table(["", link(a), link(b)], rowsFor(a, b))));
  } catch (error) {
    output.replaceChildren();
    showErrors(message, error);
  }
}

try {
  const scenarios = await api("/api/scenarios");
  list.append(...scenarios.map((s) => el("li", {},
    el("a", { href: `/scenario/${s.id}`, textContent: s.name }),
    el("time", { textContent: dateLabel(s.created_at) }))));

  if (scenarios.length < 2) {
    form.hidden = true;
    showErrors(message, { messages: ["Save at least two scenarios from the Plan a workload page, then compare them here."] });
  } else {
    const wanted = new URLSearchParams(location.search);
    ["a", "b"].forEach((name, i) => {
      const select = form.elements[name];
      select.append(...scenarios.map((s) => el("option", { value: s.id, textContent: `${s.name} (${dateLabel(s.created_at)})` })));
      // A shared link may point at a scenario older than the 50 in the list.
      const id = wanted.get(name);
      if (id && !scenarios.some((s) => s.id === id)) select.append(el("option", { value: id, textContent: `Scenario ${id}` }));
      select.value = id || scenarios[i].id;
    });
    form.addEventListener("change", compare);
    await compare();
  }
} catch (error) {
  showErrors(message, error);
}
