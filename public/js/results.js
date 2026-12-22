// Draws the full answer for one workload. Used by the planner and by saved scenarios.
import { OPTION_NAMES, el, hourLabel, rupees, table } from "./common.js";
import { breakEvenChart, costChart, scalingChart } from "./charts.js";

const panel = (title, ...children) =>
  el("section", { className: "panel" }, el("h2", { textContent: title }), ...children);

const chartBox = (canvas, label, size = "") => {
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  return el("div", { className: `chart ${size}` }, canvas);
};

const figures = (pairs) =>
  el("dl", { className: "figures" }, ...pairs.map(([label, value]) =>
    el("div", {}, el("dt", { textContent: label }), el("dd", { textContent: value }))));

function answer({ recommendation, costs, cheapest }) {
  const { serviceModel, deploymentModel } = recommendation;
  const pdf = el("button", { type: "button", className: "no-print", textContent: "Save as PDF" });
  pdf.addEventListener("click", () => window.print());
  return el("section", { className: "panel answer" },
    el("div", { className: "answer-top" },
      el("h2", { textContent: `${serviceModel.choice} on a ${deploymentModel.choice.toLowerCase()}` }), pdf),
    el("dl", {},
      el("dt", { textContent: `Why ${serviceModel.choice}` }),
      el("dd", { textContent: `${serviceModel.reason} (Rule ${serviceModel.rule})` }),
      el("dt", { textContent: `Why ${deploymentModel.choice.toLowerCase()}` }),
      el("dd", { textContent: `${deploymentModel.reason} (Rule ${deploymentModel.rule})` }),
      el("dt", { textContent: "Lowest cost" }),
      el("dd", { textContent: `${OPTION_NAMES[cheapest]}, at ${rupees(costs[cheapest].total)} a month. The lowest cost is not always the best fit.` })));
}

function costPanel({ costs, cheapest }, canvas) {
  const keys = Object.keys(costs);
  const rows = keys.map((key) => {
    const c = costs[key];
    const name = el("span", {}, OPTION_NAMES[key],
      key === cheapest ? el("span", { className: "tag", textContent: "Lowest" }) : null,
      el("span", { className: "sub", textContent: c.details }));
    return [name, rupees(c.compute), rupees(c.storage), rupees(c.transfer), rupees(c.total)];
  });
  return panel("Monthly cost of each option",
    chartBox(canvas, "Stacked bars of monthly cost for the five options. The table below has the numbers.", "short"),
    table(["Option", "Compute", "Storage", "Data out", "Total"], rows, { numeric: [1, 2, 3, 4], best: keys.indexOf(cheapest) }),
    el("p", { className: "note", textContent: "For a 30-day month. On-premise uses the college's own disks and network, so it pays no cloud storage or data-out charges." }));
}

function scalingPanel({ scaling }, canvas) {
  const breaches = scaling.breachHours;
  const breachText = breaches.length
    ? `SLA breach at ${breaches.map(hourLabel).join(", ")}. Traffic rose in these hours, but the new instances were still starting.`
    : "No SLA breaches: traffic never rises faster than the running instances can handle.";
  const rows = scaling.hours.map((h) =>
    [hourLabel(h.hour), h.traffic, h.needed, h.serving, h.fixed, `${h.utilisation}%`, h.breach ? "Breach" : "OK"]);
  return panel("Scaling over 24 hours",
    figures([
      ["Wasted by fixed provisioning", `${scaling.wastePercent}%`],
      ["Saved by scaling, a month", rupees(scaling.savedPerMonth)],
      ["SLA breach hours a day", String(breaches.length)],
    ]),
    chartBox(canvas, "Instances serving and needed for each hour, against fixed provisioning for the peak."),
    el("p", { textContent: breachText }),
    el("p", { className: "note", textContent: `Uses ${scaling.vmSize} VMs. Fixed provisioning costs ${rupees(scaling.fixedCost)} a month in compute; scaling costs ${rupees(scaling.scaledCost)}.` }),
    el("details", { className: "no-print" }, el("summary", { textContent: "Show the hour-by-hour table" }),
      table(["Hour", "Req/s", "Needed", "Serving", "Fixed", "Load", "SLA"], rows, { numeric: [1, 2, 3, 4, 5] })));
}

function mixPanel({ mixedPlan: mix, scaling }) {
  const text = mix.saved > 0
    ? `Reserve ${mix.reserved} ${mix.vmSize} VM(s) for the base load and add on-demand VMs for the peaks. This saves ${rupees(mix.saved)} a month over the better single plan.`
    : `Mixing does not help here. ${mix.reserved === 0 ? "All on-demand" : "All reserved"} is already the cheapest.`;
  return panel("Cheapest mix of reserved and on-demand VMs",
    figures([
      ["Best mix", rupees(mix.compute)],
      ["All on-demand", rupees(mix.allOnDemand)],
      ["All reserved", rupees(mix.allReserved)],
    ]),
    el("p", { textContent: text }),
    el("p", { className: "note", textContent: `Compute cost a month. Every split from 0 to ${scaling.fixedInstances} reserved VMs was tried.` }));
}

function breakEvenPanel({ breakEven }, canvas) {
  const items = Object.entries(breakEven.cloud).map(([key, { breakEvenMonth }]) =>
    el("li", { textContent: breakEvenMonth === null
      ? `${OPTION_NAMES[key]} stays cheaper for the server's whole ${breakEven.months.length - 1}-month life.`
      : `On-premise becomes cheaper than ${OPTION_NAMES[key]} in month ${breakEvenMonth}.` }));
  return panel("When does buying servers pay off?",
    chartBox(canvas, "Total money spent month by month on on-premise and three cloud options."),
    el("ul", {}, ...items));
}

let charts = [];

export function renderResults(container, estimate) {
  charts.forEach((chart) => chart.destroy());
  const [cost, scaling, even] = [0, 1, 2].map(() => document.createElement("canvas"));
  container.replaceChildren(
    answer(estimate),
    costPanel(estimate, cost),
    scalingPanel(estimate, scaling),
    mixPanel(estimate),
    breakEvenPanel(estimate, even));
  charts = [
    costChart(cost, estimate.costs),
    scalingChart(scaling, estimate.scaling),
    breakEvenChart(even, estimate.breakEven),
  ];
}
