// Cost and scaling maths. Pure functions: numbers in, numbers out.
// Nothing here touches the network, the database or shared memory.
import { RATES, PARAMS, PAYS_STORAGE_AND_TRANSFER } from "../config.js";

const HOURS_PER_MONTH = 24 * PARAMS.daysPerMonth; // 720

const sum = (list) => list.reduce((total, n) => total + n, 0);
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Instances needed = ceiling(req/s ÷ (capacity × target utilisation)), never below the minimum.
export function instancesNeeded(requestsPerSecond, capacity) {
  const usable = capacity * PARAMS.targetUtilisation;
  // The tiny subtraction stops floating-point error turning an exact 3 into 4.
  const needed = Math.ceil(requestsPerSecond / usable - 1e-9);
  return Math.max(PARAMS.minInstances, needed);
}

// Adds storage and data-out to a compute cost and totals the three.
function monthlyCost(option, compute, workload, details) {
  const pays = PAYS_STORAGE_AND_TRANSFER[option];
  const storage = pays ? workload.storageGb * RATES.storagePerGb : 0;
  const transfer = pays ? workload.dataOutGb * RATES.transferPerGb : 0;
  return {
    compute: round2(compute),
    storage: round2(storage),
    transfer: round2(transfer),
    total: round2(compute + storage + transfer),
    details,
  };
}

// On-demand cost of one VM size: pay only for the instances running each hour.
function onDemandCompute(traffic, vm) {
  const instanceHoursPerDay = sum(traffic.map((r) => instancesNeeded(r, vm.capacity)));
  return instanceHoursPerDay * vm.pricePerHour * PARAMS.daysPerMonth;
}

// "auto" picks the VM size with the lowest on-demand bill. A tie goes to the smaller VM.
export function chooseVmSize(workload) {
  if (workload.vmSize !== "auto") return workload.vmSize;
  return Object.keys(RATES.vm).reduce((best, size) =>
    onDemandCompute(workload.traffic, RATES.vm[size]) <
    onDemandCompute(workload.traffic, RATES.vm[best]) ? size : best
  );
}

export function compareCosts(workload) {
  const { traffic, users } = workload;
  const peakTraffic = Math.max(...traffic);
  const vmSize = chooseVmSize(workload);
  const vm = RATES.vm[vmSize];

  const peakVms = instancesNeeded(peakTraffic, vm.capacity);
  const vmHours = sum(traffic.map((r) => instancesNeeded(r, vm.capacity)));
  const paasHours = sum(traffic.map((r) => instancesNeeded(r, RATES.paas.capacity)));
  const servers = instancesNeeded(peakTraffic, RATES.onPremise.capacity);

  const reservedPrice = vm.pricePerHour * (1 - RATES.reservedDiscount);
  const serverPerMonth =
    RATES.onPremise.serverPrice / RATES.onPremise.lifeMonths + RATES.onPremise.upkeepPerMonth;

  return {
    vmSize,
    options: {
      onDemand: monthlyCost("onDemand", onDemandCompute(traffic, vm), workload,
        `${vmHours} ${vmSize} VM-hours a day × ₹${vm.pricePerHour} × ${PARAMS.daysPerMonth} days`),
      reserved: monthlyCost("reserved", peakVms * reservedPrice * HOURS_PER_MONTH, workload,
        `${peakVms} ${vmSize} VM(s) for the peak × ₹${round2(reservedPrice)} × ${HOURS_PER_MONTH} hours`),
      paas: monthlyCost("paas", paasHours * RATES.paas.pricePerHour * PARAMS.daysPerMonth, workload,
        `${paasHours} instance-hours a day × ₹${RATES.paas.pricePerHour} × ${PARAMS.daysPerMonth} days`),
      saas: monthlyCost("saas", users * RATES.saas.pricePerUser, workload,
        `${users} users × ₹${RATES.saas.pricePerUser}`),
      onPremise: monthlyCost("onPremise", servers * serverPerMonth, workload,
        `${servers} server(s) × (₹${RATES.onPremise.serverPrice} ÷ ${RATES.onPremise.lifeMonths} + ₹${RATES.onPremise.upkeepPerMonth})`),
    },
  };
}

// Runs one repeating day hour by hour.
// A new instance starts in the hour it is needed but serves traffic only after the delay.
// Extra instances are switched off at once when traffic falls.
export function simulateScaling(workload, vmSize) {
  const vm = RATES.vm[vmSize];
  const needed = workload.traffic.map((r) => instancesNeeded(r, vm.capacity));
  const fixed = Math.max(...needed);

  const hours = needed.map((need, hour) => {
    // Instances started within the delay window are still booting, so the number
    // ready now is the lowest need seen from (hour - delay) up to this hour.
    // The day repeats, so the hour before 00:00 is 23:00.
    let serving = need;
    for (let back = 1; back <= PARAMS.scaleUpDelayHours; back++) {
      serving = Math.min(serving, needed[(hour - back + 24) % 24]);
    }
    const traffic = workload.traffic[hour];
    return {
      hour,
      traffic,
      needed: need,
      serving,
      fixed,
      utilisation: round2((traffic / (serving * vm.capacity)) * 100),
      breach: serving < need,
    };
  });

  const scaledHours = sum(needed);
  const fixedHours = fixed * 24;
  const perMonth = vm.pricePerHour * PARAMS.daysPerMonth;
  return {
    vmSize,
    hours,
    fixedInstances: fixed,
    wastePercent: round2(((fixedHours - scaledHours) / fixedHours) * 100),
    fixedCost: round2(fixedHours * perMonth),
    scaledCost: round2(scaledHours * perMonth),
    savedPerMonth: round2((fixedHours - scaledHours) * perMonth),
    breachHours: hours.filter((h) => h.breach).map((h) => h.hour),
  };
}

// Bonus 1: total money spent by the end of each month, and when on-premise becomes cheaper.
export function breakEven(costs) {
  const { serverPrice, lifeMonths, upkeepPerMonth } = RATES.onPremise;
  const servers = Math.round(
    costs.options.onPremise.compute / (serverPrice / lifeMonths + upkeepPerMonth)
  );
  const months = Array.from({ length: lifeMonths + 1 }, (_, m) => m);
  const onPremise = months.map((m) => servers * (serverPrice + upkeepPerMonth * m));

  const cloud = {};
  for (const option of ["onDemand", "reserved", "paas"]) {
    const spent = months.map((m) => round2(costs.options[option].total * m));
    const month = months.find((m) => onPremise[m] < spent[m]);
    cloud[option] = { spent, breakEvenMonth: month ?? null };
  }
  return { months, onPremise, cloud };
}

// Bonus 2: try every number of reserved VMs from 0 to the peak and keep the cheapest.
// Reserved VMs carry the base load; on-demand VMs cover whatever is left each hour.
export function cheapestMix(workload, vmSize) {
  const vm = RATES.vm[vmSize];
  const needed = workload.traffic.map((r) => instancesNeeded(r, vm.capacity));
  const reservedPrice = vm.pricePerHour * (1 - RATES.reservedDiscount);

  const mixes = [];
  for (let reserved = 0; reserved <= Math.max(...needed); reserved++) {
    const extraHours = sum(needed.map((need) => Math.max(0, need - reserved)));
    const reservedCost = reserved * reservedPrice * HOURS_PER_MONTH;
    const onDemandCost = extraHours * vm.pricePerHour * PARAMS.daysPerMonth;
    mixes.push({
      reserved,
      reservedCost: round2(reservedCost),
      onDemandCost: round2(onDemandCost),
      compute: round2(reservedCost + onDemandCost),
    });
  }
  const best = mixes.reduce((a, b) => (b.compute < a.compute ? b : a));
  const allOnDemand = mixes[0].compute;
  const allReserved = mixes[mixes.length - 1].compute;
  return {
    vmSize,
    ...best,
    allOnDemand,
    allReserved,
    saved: round2(Math.min(allOnDemand, allReserved) - best.compute),
  };
}
