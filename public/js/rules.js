// "How we decide": prints the rules, formulas and prices sent by the API.
import { api, el, rupees, table } from "./common.js";

const fill = (id, ...nodes) => document.getElementById(id).append(...nodes);
const bullets = (items) => el("ul", {}, ...items.map((text) => el("li", { textContent: text })));
const ruleTable = (rules) => table(["Rule", "When", "We recommend"], rules.map((r) => [r.id, r.when, r.then]));

try {
  const { rates, params, serviceRules, deploymentRules } = await api("/api/config");
  const percent = (n) => `${Math.round(n * 100)}%`;
  const hours = 24 * params.daysPerMonth;
  const { onPremise } = rates;

  fill("service", ruleTable(serviceRules));
  fill("deployment", ruleTable(deploymentRules));
  fill("costs", bullets([
    `Instances needed in an hour = requests per second ÷ (instance capacity × ${percent(params.targetUtilisation)}), rounded up, and never below ${params.minInstances}.`,
    `On-demand IaaS and PaaS: add up the instances needed in each of the 24 hours, then multiply by the hourly price and ${params.daysPerMonth} days.`,
    `Reserved IaaS: enough VMs for the busiest hour, at ${percent(rates.reservedDiscount)} off, charged for all ${hours} hours.`,
    `SaaS: users × ${rupees(rates.saas.pricePerUser)}.`,
    `On-premise: enough servers for the busiest hour. Each costs ${rupees(onPremise.serverPrice)} ÷ ${onPremise.lifeMonths} months, plus ${rupees(onPremise.upkeepPerMonth)} upkeep a month.`,
    "Every cloud option also pays for storage and data out. On-premise does not, because it uses the college's own disks and network. This is our assumption, as the rate card does not say.",
  ]));
  fill("scaling", bullets([
    `A new instance serves traffic ${params.scaleUpDelayHours} hour(s) after it is started, but is charged from the moment it starts.`,
    "Extra instances are switched off as soon as traffic falls.",
    "An hour is an SLA breach when fewer instances are serving than are needed.",
    "The same day repeats all month, so the hour before 00:00 is 23:00.",
    "Waste = idle instance-hours under fixed provisioning ÷ all fixed instance-hours.",
  ]));
  fill("rates", table(["Option", "Price", "Capacity"], [
    ...Object.values(rates.vm).map((vm) => [`IaaS VM ${vm.label}`, `${rupees(vm.pricePerHour)} an hour`, `${vm.capacity} req/s`]),
    ["Reserved IaaS, any size", `${percent(rates.reservedDiscount)} off, for all ${hours} hours`, "Same as on-demand"],
    ["PaaS app instance", `${rupees(rates.paas.pricePerHour)} an hour`, `${rates.paas.capacity} req/s`],
    ["SaaS subscription", `${rupees(rates.saas.pricePerUser)} a user a month`, "Unlimited"],
    ["On-premise server", `${rupees(onPremise.serverPrice)} once, plus ${rupees(onPremise.upkeepPerMonth)} a month`, `${onPremise.capacity} req/s`],
    ["Storage", `${rupees(rates.storagePerGb)} a GB a month`, "Not applicable"],
    ["Data transfer out", `${rupees(rates.transferPerGb)} a GB`, "Not applicable"],
  ]));
} catch (error) {
  fill("service", el("p", { className: "errors", textContent: (error.messages ?? ["Please reload the page."]).join(" ") }));
}
