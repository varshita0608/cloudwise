// Every expected number below was worked out by hand from the rate card.
import test from "node:test";
import assert from "node:assert/strict";
import { instancesNeeded } from "../lib/calc.js";
import { buildEstimate } from "../lib/estimate.js";
import { validateWorkload } from "../lib/validate.js";

const base = { users: 100, storageGb: 50, dataOutGb: 20, vmSize: "small" };
// 12 quiet hours at 70 req/s (1 small VM), then 12 busy hours at 280 req/s (4 small VMs)
const twoStep = [...Array(12).fill(70), ...Array(12).fill(280)];
const run = (extra) => buildEstimate(validateWorkload({ ...base, traffic: twoStep, ...extra }).workload);

test("instances: exact limit, just over, and the minimum of 1", () => {
  assert.equal(instancesNeeded(70, 100), 1);
  assert.equal(instancesNeeded(71, 100), 2);
  assert.equal(instancesNeeded(210, 100), 3);
  assert.equal(instancesNeeded(105, 150), 1);
  assert.equal(instancesNeeded(0, 100), 1);
});

test("monthly cost of all five options", () => {
  const { costs } = run();
  // On-demand: (12×1 + 12×4) = 60 VM-hours × ₹4 × 30 = 7200, storage 100, transfer 100
  assert.deepEqual([costs.onDemand.compute, costs.onDemand.storage, costs.onDemand.transfer, costs.onDemand.total], [7200, 100, 100, 7400]);
  // Reserved: 4 VMs × ₹2.40 × 720 = 6912
  assert.equal(costs.reserved.compute, 6912);
  // PaaS: 70/105 → 1, 280/105 → 3, so 48 hours × ₹6 × 30 = 8640
  assert.equal(costs.paas.compute, 8640);
  assert.equal(costs.saas.compute, 15000);
  // On-premise: 280/280 = 1 server, 240000/36 + 3000 = 9666.67, no cloud storage or transfer
  assert.equal(costs.onPremise.total, 9666.67);
});

test("scaling: waste, saving and the breach caused by the delay", () => {
  const { scaling } = run();
  assert.equal(scaling.fixedInstances, 4);
  assert.equal(scaling.wastePercent, 37.5); // 36 idle of 96
  assert.equal(scaling.savedPerMonth, 4320); // 36 × ₹4 × 30
  assert.deepEqual(scaling.breachHours, [12]);
  assert.equal(scaling.hours[12].serving, 1);
  assert.equal(scaling.hours[13].serving, 4);
});

test("steady traffic has no waste and no breach", () => {
  const { scaling } = run({ traffic: Array(24).fill(300) });
  assert.equal(scaling.wastePercent, 0);
  assert.deepEqual(scaling.breachHours, []);
});

test("mixed plan: 1 reserved for the base plus on-demand for the busy half", () => {
  const { mixedPlan } = run();
  // 1 × 2.4 × 720 = 1728, plus 36 × 4 × 30 = 4320
  assert.equal(mixedPlan.reserved, 1);
  assert.equal(mixedPlan.compute, 6048);
  assert.equal(mixedPlan.saved, 864); // all-reserved was the next best at 6912
});

test("break-even month", () => {
  // On-demand is 7400 a month; 240000 ÷ (7400 − 3000) = 54.5, past the 36-month life
  assert.equal(run().breakEven.cloud.onDemand.breakEvenMonth, null);
  // With 2000 GB out: 7200 + 100 + 10000 = 17300; 240000 ÷ 14300 = 16.8, so month 17
  assert.equal(run({ dataOutGb: 2000 }).breakEven.cloud.onDemand.breakEvenMonth, 17);
});

test("recommendation rules", () => {
  const pick = (extra) => {
    const { serviceModel, deploymentModel } = run(extra).recommendation;
    return [serviceModel.choice, deploymentModel.choice];
  };
  const spike = [...Array(23).fill(50), 1000];
  assert.deepEqual(pick({ needsOsControl: true }), ["IaaS", "Public cloud"]);
  assert.deepEqual(pick({ dataOnCampus: true }), ["PaaS", "Private cloud"]);
  assert.deepEqual(pick({ dataOnCampus: true, traffic: spike }), ["PaaS", "Hybrid cloud"]);
  assert.deepEqual(pick({ users: 10 }), ["SaaS", "Public cloud"]);
  assert.deepEqual(pick({ sharedWithColleges: true }), ["PaaS", "Community cloud"]);
});

test("bad input is rejected with clear messages", () => {
  assert.equal(validateWorkload(null).errors.length > 0, true);
  assert.match(validateWorkload({ ...base, traffic: [1, 2] }).errors[0], /exactly 24/);
  assert.match(validateWorkload({ ...base, traffic: twoStep, users: 0 }).errors[0], /users/);
  assert.match(validateWorkload({ ...base, template: "nope" }).errors[0], /template/);
  assert.ok(validateWorkload({ ...base, template: "college-erp" }).workload);
});
