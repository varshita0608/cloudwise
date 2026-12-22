// Checks a workload sent by a user and fills in defaults.
// Returns { workload } when it is fine, or { errors } listing every problem at once.
import { RATES, TEMPLATES } from "../config.js";

const LIMITS = { users: 10_000_000, traffic: 1_000_000, gb: 100_000_000 };

const isNumber = (n, max) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= max;

export function validateWorkload(body) {
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const errors = [];

  const users = input.users;
  if (!isNumber(users, LIMITS.users) || !Number.isInteger(users) || users < 1) {
    errors.push(`users must be a whole number from 1 to ${LIMITS.users}.`);
  }

  let traffic = input.traffic;
  if (traffic === undefined && input.template !== undefined) {
    const known = Object.hasOwn(TEMPLATES, input.template);
    if (known) traffic = TEMPLATES[input.template].traffic;
    else errors.push(`template must be one of: ${Object.keys(TEMPLATES).join(", ")}.`);
  } else if (!Array.isArray(traffic) || traffic.length !== 24) {
    const got = Array.isArray(traffic) ? ` You sent ${traffic.length}.` : "";
    errors.push(`traffic must be a list of exactly 24 numbers, one per hour.${got}`);
  } else {
    traffic.forEach((value, hour) => {
      if (!isNumber(value, LIMITS.traffic)) {
        errors.push(`traffic for hour ${hour} must be a number from 0 to ${LIMITS.traffic}.`);
      }
    });
  }

  for (const field of ["storageGb", "dataOutGb"]) {
    if (!isNumber(input[field], LIMITS.gb)) {
      errors.push(`${field} must be a number from 0 to ${LIMITS.gb}.`);
    }
  }

  for (const field of ["needsOsControl", "dataOnCampus", "sharedWithColleges"]) {
    if (input[field] !== undefined && typeof input[field] !== "boolean") {
      errors.push(`${field} must be true or false.`);
    }
  }

  const vmSize = input.vmSize ?? "auto";
  if (vmSize !== "auto" && !Object.hasOwn(RATES.vm, vmSize)) {
    errors.push(`vmSize must be auto, ${Object.keys(RATES.vm).join(", ")}.`);
  }

  if (errors.length) return { errors };
  return {
    workload: {
      users,
      traffic,
      storageGb: input.storageGb,
      dataOutGb: input.dataOutGb,
      needsOsControl: input.needsOsControl ?? false,
      dataOnCampus: input.dataOnCampus ?? false,
      sharedWithColleges: input.sharedWithColleges ?? false,
      vmSize,
    },
  };
}
