# CloudWise

## 1. Project overview

- **Project:** CloudWise
- **Name:** Varshita Singh
- **Roll number:** 2500320101300
- **Problem chosen:** Problem 2, CloudWise
- **Summary:** Recommends a cloud model, compares monthly costs and simulates 24 hours of scaling.

## 2. System parameters

All of these are set in [`config.js`](config.js). Change a value there and the API, pages and charts follow.

| Parameter | Value |
|---|---|
| Target utilisation | 70% per instance |
| Minimum instances | 1, at every hour |
| Scale-up delay | 1 hour |
| Month | 30 days, 720 hours |

| ABES Cloud option | Price | Capacity |
|---|---|---|
| IaaS VM Small / Medium / Large | ₹4 / ₹8 / ₹16 per hour | 100 / 200 / 400 req/s |
| Reserved IaaS | 40% off, charged for all 720 hours | Same as on-demand |
| PaaS app instance | ₹6 per hour | 150 req/s |
| SaaS subscription | ₹150 per user per month | Unlimited |
| On-premise server | ₹2,40,000 over 36 months, plus ₹3,000 a month | 400 req/s |
| Storage | ₹2 per GB-month | |
| Data transfer out | ₹5 per GB | |

`instances = ceiling(requests per second ÷ (capacity × 0.7))`, never below 1.

### Assumptions where the brief leaves a choice

- On-premise pays no cloud storage or data-out charge, because it uses the college's own disks and network. SaaS does pay them. Both are switches in `config.js`.
- Reserved VMs and on-premise servers are sized for the busiest hour.
- "Cheapest" VM size means the lowest on-demand bill. If sizes tie, the smaller one is used.
- A new instance is charged from the hour it starts, but serves traffic from the next hour. An hour is an SLA breach when fewer instances are serving than are needed.
- The same day repeats all month, so the hour before 00:00 is 23:00.

## 3. Technical architecture

![Architecture diagram](docs/architecture.png)

| Layer | Technology | Runs on | Service model | Why |
|---|---|---|---|---|
| Frontend | HTML, CSS, JavaScript, Chart.js | Vercel CDN | PaaS | We upload files; Vercel runs the servers and HTTPS |
| Backend | Node.js, Express | Vercel serverless functions | PaaS (serverless) | We supply code only; copies are added and removed automatically |
| Database | Postgres | Neon | PaaS (managed database) | Neon handles the server, patching and storage; we only write SQL |
| Object storage | Not needed | | | The app stores no files |

- **CloudWise itself is SaaS** to its users: they open a link and use it, with nothing to install.
- **Deployment model: public cloud.** Vercel and Neon share their infrastructure among many customers.
- **Stateless:** no request depends on server memory or disk. Scenarios are stored in Neon, so a restart or redeploy loses nothing.
- **Only the workload is stored** for each scenario. Results are worked out again from the current rate card when it is opened.

| File | Job |
|---|---|
| `config.js` | Rate card, parameters and traffic templates |
| `lib/calc.js` | Costs, scaling simulation, break-even and mixed plan |
| `lib/recommend.js` | Decision rules, also shown on "How we decide" |
| `lib/validate.js` | Input checks and error messages |
| `lib/estimate.js` | Joins the pieces into one answer |
| `lib/db.js` | Saves and reads scenarios |
| `api/index.js` | REST API |
| `public/` | Pages, styles and charts |
| `test/calc.test.js` | Tests against hand-worked numbers |

### Bonus features

1. Break-even chart: the month in which on-premise becomes cheaper than each cloud option.
2. Mixed plan: tries every split of reserved and on-demand VMs and keeps the cheapest.
3. Scenario report as a PDF, using the browser's print dialog.

## 4. Proof of zero cost

| Service | Free plan |
|---|---|
| Vercel | Hobby |
| Neon | Free |
| GitHub | Free, public repository |

No credit or debit card was entered and no paid plan or trial was started.

## 5. Scaling to 800 users

Opening the planner makes 2 API calls, so 800 students arriving together make about 1,600 calls.

- **Frontend:** static files come from Vercel's CDN, so this layer is not a concern.
- **Backend:** `/api/estimate` is a short calculation with no database call. Vercel starts more function copies as requests rise and removes them afterwards. That is elasticity. The first requests are slower because new copies need a moment to start, which is the same scale-up delay this app simulates.
- **What fails first: the database.** Every function copy opens its own connections, and Postgres allows a limited number. We use Neon's pooled connection string and at most 3 connections per copy. Only saving, opening and listing scenarios use the database.
- **Next limit:** the Hobby plan's monthly function calls. If they run out the project pauses; it is not billed.
- **With more budget:** cache `/api/config` and saved scenarios on the CDN, and raise Neon's compute limit.

## 6. Setup and API

Needs Node.js 20 or newer and a Postgres database such as a free Neon project.

```bash
npm install
cp .env.example .env    # then put your connection string in .env
npm run dev             # http://localhost:3000
npm test
```

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | Neon pooled Postgres connection string |

The `scenarios` table is created on first use.

| Method and path | What it does |
|---|---|
| `GET /health` | Roll number, problem number and deployed commit |
| `POST /api/estimate` | Workload in, full cost breakdown out |
| `GET /api/scenarios` | The 50 newest saved scenarios |
| `POST /api/scenarios` | Saves `{ "name": "...", "workload": { ... } }` and returns its `id` and `url` |
| `GET /api/scenarios/{id}` | One saved scenario with its full estimate |
| `GET /api/config` | Rate card, parameters, templates and decision rules |

### `POST /api/estimate`

| Field | Type | Required |
|---|---|---|
| `users` | Whole number, 1 or more | Yes |
| `traffic` | 24 numbers, req/s from 00:00 to 23:00 | Yes, or use `template` |
| `template` | `college-erp`, `food-delivery`, `result-day` or `steady-api` | Instead of `traffic` |
| `storageGb`, `dataOutGb` | Number, 0 or more | Yes |
| `needsOsControl`, `dataOnCampus`, `sharedWithColleges` | `true` or `false` | No, default `false` |
| `vmSize` | `auto`, `small`, `medium` or `large` | No, default `auto` |

```bash
curl -X POST https://cloudwise-snowy.vercel.app/api/estimate \
  -H "Content-Type: application/json" \
  -d '{"users":800,"template":"college-erp","storageGb":200,"dataOutGb":300}'
```

Part of the response:

```json
{
  "recommendation": {
    "serviceModel": { "choice": "PaaS", "rule": "S4", "reason": "..." },
    "deploymentModel": { "choice": "Public cloud", "rule": "D4", "reason": "..." }
  },
  "costs": {
    "onDemand": { "compute": 11520, "storage": 400, "transfer": 1500, "total": 13420 },
    "reserved": { "compute": 17280, "storage": 400, "transfer": 1500, "total": 19180 },
    "paas": { "compute": 12600, "storage": 400, "transfer": 1500, "total": 14500 },
    "saas": { "compute": 120000, "storage": 400, "transfer": 1500, "total": 121900 },
    "onPremise": { "compute": 29000, "storage": 0, "transfer": 0, "total": 29000 }
  },
  "scaling": { "wastePercent": 60, "savedPerMonth": 17280, "breachHours": [7, 8, 9, 10, 14] }
}
```

It also returns `workload`, `vmSize`, `cheapest`, `mixedPlan`, `breakEven` and the 24 rows in `scaling.hours`. Errors look like `{ "errors": ["..."] }`, with status 400 for bad input and 404 for an unknown scenario.

## 7. Important links

- Live demo: https://cloudwise-snowy.vercel.app
- Health check: https://cloudwise-snowy.vercel.app/health
- GitHub repository: https://github.com/varshita0608/cloudwise
- Demo video: https://youtu.be/Enapizs8Wa4

No login is needed.

## 8. Declaration

This is my individual submission. I used Claude (Claude Code) as an AI tool. It helped me choose the problem and wrote some of the code, tests, diagram and this README under my direction. I have reviewed the work and can explain it.
