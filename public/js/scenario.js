// A saved scenario, opened from its own link: /scenario/{id}
import { api, dateLabel } from "./common.js";
import { renderResults } from "./results.js";

const id = location.pathname.split("/").filter(Boolean).pop();
const title = document.getElementById("title");
const savedOn = document.getElementById("saved-on");

try {
  const scenario = await api(`/api/scenarios/${encodeURIComponent(id)}`);
  const { users, storageGb, dataOutGb } = scenario.estimate.workload;
  document.title = `${scenario.name} | CloudWise`;
  title.textContent = scenario.name;
  savedOn.textContent = `${users} users, ${storageGb} GB stored, ${dataOutGb} GB out a month. Saved ${dateLabel(scenario.created_at)}.`;
  renderResults(document.getElementById("results"), scenario.estimate);
} catch (error) {
  if (!error.messages) console.error(error);
  title.textContent = "This scenario could not be opened";
  savedOn.textContent = (error.messages ?? ["Please reload the page."]).join(" ");
}
