// Puts the pieces together: one workload in, the full answer out.
import { breakEven, cheapestMix, compareCosts, simulateScaling } from "./calc.js";
import { recommend } from "./recommend.js";

export function buildEstimate(workload) {
  const costs = compareCosts(workload);
  const cheapest = Object.keys(costs.options).reduce((a, b) =>
    costs.options[b].total < costs.options[a].total ? b : a
  );
  return {
    workload,
    recommendation: recommend(workload, costs),
    vmSize: costs.vmSize,
    costs: costs.options,
    cheapest,
    scaling: simulateScaling(workload, costs.vmSize),
    mixedPlan: cheapestMix(workload, costs.vmSize),
    breakEven: breakEven(costs),
  };
}
