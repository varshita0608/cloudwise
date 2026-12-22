// The REST API. Vercel runs this file as a serverless function; dev.js runs it locally.
// It is stateless: any copy of it can answer any request.
import express from "express";
import { STUDENT, RATES, PARAMS, TEMPLATES } from "../config.js";
import { buildEstimate } from "../lib/estimate.js";
import { validateWorkload } from "../lib/validate.js";
import { SERVICE_RULES, DEPLOYMENT_RULES, describeRules } from "../lib/recommend.js";
import { saveScenario, getScenario, listScenarios } from "../lib/db.js";

const app = express();
app.use(express.json({ limit: "50kb" }));

app.get("/health", (req, res) => {
  res.set("Cache-Control", "no-store").json({
    roll_no: STUDENT.rollNo,
    problem: STUDENT.problem,
    // Vercel sets this to the commit it was built from.
    commit: (process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7),
  });
});

// Everything the pages need to draw the form and the rules page.
app.get("/api/config", (req, res) => {
  res.json({
    rates: RATES,
    params: PARAMS,
    templates: TEMPLATES,
    serviceRules: describeRules(SERVICE_RULES),
    deploymentRules: describeRules(DEPLOYMENT_RULES),
  });
});

app.post("/api/estimate", (req, res) => {
  const { workload, errors } = validateWorkload(req.body);
  if (errors) return res.status(400).json({ errors });
  res.json(buildEstimate(workload));
});

app.get("/api/scenarios", async (req, res) => {
  res.json(await listScenarios());
});

app.post("/api/scenarios", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const { workload, errors = [] } = validateWorkload(req.body?.workload);
  if (name.length < 1 || name.length > 80) errors.unshift("name must be 1 to 80 characters.");
  if (errors.length) return res.status(400).json({ errors });

  const saved = await saveScenario(name, workload);
  res.status(201).json({ ...saved, url: `/scenario/${saved.id}` });
});

app.get("/api/scenarios/:id", async (req, res) => {
  const scenario = await getScenario(req.params.id);
  if (!scenario) return res.status(404).json({ errors: ["No scenario has this ID. Check the link."] });
  // Only the workload is stored. The result is worked out again from the current rate card.
  const { id, name, created_at, workload } = scenario;
  res.json({ id, name, created_at, estimate: buildEstimate(workload) });
});

app.use((req, res) => res.status(404).json({ errors: [`No such endpoint: ${req.method} ${req.path}`] }));

app.use((error, req, res, next) => {
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ errors: ["The request body is not valid JSON."] });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ errors: ["The request body is too large."] });
  }
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ errors: ["The request could not be understood."] });
  }
  console.error(error);
  res.status(500).json({ errors: ["The database could not be reached. Please try again in a moment."] });
});

export default app;
