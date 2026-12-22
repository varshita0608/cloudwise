// The decision rules. In each list the FIRST rule whose test passes wins.
// The "How we decide" page prints these same lists, so page and code cannot disagree.
import { BURSTY_PEAK_TO_AVERAGE } from "../config.js";

const rupees = (n) => "₹" + Math.round(n).toLocaleString("en-IN");

export const SERVICE_RULES = [
  {
    id: "S1",
    when: "You need control of the operating system",
    then: "IaaS",
    test: (w) => w.needsOsControl,
    reason: () =>
      "You need OS-level control, and only IaaS gives you the virtual machine itself. PaaS and SaaS hide the operating system.",
  },
  {
    id: "S2",
    when: "No OS control needed, but data must stay on campus",
    then: "PaaS",
    test: (w) => w.dataOnCampus,
    reason: () =>
      "Your data must stay on campus, which rules out SaaS because the vendor holds the data. You don't need OS control, so PaaS saves you patching and managing servers.",
  },
  {
    id: "S3",
    when: "No OS control, data may leave campus, and SaaS costs no more than PaaS",
    then: "SaaS",
    test: (w, f) => f.saasTotal <= f.paasTotal,
    reason: (w, f) =>
      `For ${w.users} users, SaaS costs ${rupees(f.saasTotal)} a month against ${rupees(f.paasTotal)} for PaaS, and there is nothing to build or run. This assumes a ready-made product fits your need.`,
  },
  {
    id: "S4",
    when: "Everything else",
    then: "PaaS",
    test: () => true,
    reason: (w, f) =>
      `You don't need OS control, and SaaS for ${w.users} users would cost ${rupees(f.saasTotal)} a month against ${rupees(f.paasTotal)} for PaaS. PaaS runs your own code and scales it one instance at a time.`,
  },
];

export const DEPLOYMENT_RULES = [
  {
    id: "D1",
    when: `Data must stay on campus and traffic is bursty (peak is ${BURSTY_PEAK_TO_AVERAGE}× the average or more)`,
    then: "Hybrid cloud",
    test: (w, f) => w.dataOnCampus && f.peakToAverage >= BURSTY_PEAK_TO_AVERAGE,
    reason: (w, f) =>
      `Data must stay on campus, but your peak is ${f.peakToAverage}× your average. Keep the data on campus and send the extra traffic to a public cloud, so you don't buy servers that sit idle.`,
  },
  {
    id: "D2",
    when: "Data must stay on campus and traffic is fairly even",
    then: "Private cloud",
    test: (w) => w.dataOnCampus,
    reason: (w, f) =>
      `Data must stay on campus, and your peak is only ${f.peakToAverage}× your average, so servers you own would stay busy.`,
  },
  {
    id: "D3",
    when: "Several colleges with the same rules will share the system",
    then: "Community cloud",
    test: (w) => w.sharedWithColleges,
    reason: () =>
      "Several colleges with the same needs will share this system, so they can share one cloud and split its cost.",
  },
  {
    id: "D4",
    when: "Everything else",
    then: "Public cloud",
    test: () => true,
    reason: () =>
      "Your data may leave campus and nobody else shares the system, so a public cloud gives pay-as-you-go pricing with no upfront cost.",
  },
];

const pick = (rules, workload, facts) => {
  const rule = rules.find((r) => r.test(workload, facts));
  return { choice: rule.then, rule: rule.id, reason: rule.reason(workload, facts) };
};

export function recommend(workload, costs) {
  const average = workload.traffic.reduce((a, b) => a + b, 0) / 24;
  const peak = Math.max(...workload.traffic);
  const facts = {
    peakToAverage: average > 0 ? Math.round((peak / average) * 100) / 100 : 1,
    saasTotal: costs.options.saas.total,
    paasTotal: costs.options.paas.total,
  };
  return {
    serviceModel: pick(SERVICE_RULES, workload, facts),
    deploymentModel: pick(DEPLOYMENT_RULES, workload, facts),
    peakToAverage: facts.peakToAverage,
  };
}

// Plain text version of the rules, safe to send as JSON.
export const describeRules = (rules) => rules.map(({ id, when, then }) => ({ id, when, then }));
