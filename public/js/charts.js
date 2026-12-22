// All the charts, drawn with Chart.js (loaded as window.Chart).
import { OPTION_NAMES, hourLabel, rupees } from "./common.js";

const Chart = window.Chart;
const COLOR = { blue: "#257de0", orange: "#f47230", aqua: "#00b894", yellow: "#f2a600", critical: "#dc3c3d", muted: "#5b6673", grid: "#e7e7e7" };

Chart.defaults.font.family = "system-ui, -apple-system, 'Segoe UI', sans-serif";
Chart.defaults.color = COLOR.muted;
Chart.defaults.maintainAspectRatio = false;
Chart.defaults.animation = false;
Chart.defaults.interaction = { mode: "index", intersect: false };
Chart.defaults.plugins.legend.position = "bottom";
Chart.defaults.plugins.legend.labels.boxWidth = 12;
Chart.defaults.plugins.legend.labels.boxHeight = 12;

// Charts must be resized for the paper before the report is printed or saved as PDF.
const resizeAll = () => Object.values(Chart.instances).forEach((chart) => chart.resize());
window.addEventListener("beforeprint", resizeAll);
window.addEventListener("afterprint", resizeAll);

const HOURS = Array.from({ length: 24 }, (_, hour) => hourLabel(hour));
const compact = (n) => "₹" + Intl.NumberFormat("en-IN", { notation: "compact" }).format(n);
const xAxis = { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 12 } };
const yAxis = (title, ticks = {}) => ({
  beginAtZero: true, border: { display: false }, grid: { color: COLOR.grid },
  title: { display: true, text: title }, ticks,
});

export function trafficChart(canvas, traffic) {
  return new Chart(canvas, {
    type: "bar",
    data: { labels: HOURS, datasets: [{ label: "Requests per second", data: traffic, backgroundColor: COLOR.blue, borderRadius: 3 }] },
    options: {
      plugins: { legend: { display: false } },
      scales: { x: xAxis, y: { ...yAxis(""), title: { display: false }, ticks: { maxTicksLimit: 4 } } },
    },
  });
}

export function costChart(canvas, costs) {
  const keys = Object.keys(costs);
  const part = (label, field, color) => ({
    label, data: keys.map((k) => costs[k][field]), backgroundColor: color,
    maxBarThickness: 22, borderColor: "#fff", borderWidth: { right: 2 },
  });
  return new Chart(canvas, {
    type: "bar",
    data: {
      labels: keys.map((k) => OPTION_NAMES[k]),
      datasets: [part("Compute", "compute", COLOR.blue), part("Storage", "storage", COLOR.orange), part("Data out", "transfer", COLOR.aqua)],
    },
    options: {
      indexAxis: "y",
      plugins: { tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${rupees(c.parsed.x)}` } } },
      scales: {
        x: { ...yAxis("Rupees a month", { callback: compact }), stacked: true },
        y: { stacked: true, grid: { display: false } },
      },
    },
  });
}

// Blue + red = instances needed. The dashed line is what fixed provisioning would run all day.
export function scalingChart(canvas, scaling) {
  const bar = (label, data, color) => ({
    label, data, backgroundColor: color, pointStyle: "rect", stack: "need", maxBarThickness: 24, order: 2,
  });
  return new Chart(canvas, {
    data: {
      labels: HOURS,
      datasets: [
        { type: "bar", ...bar("Serving traffic", scaling.hours.map((h) => h.serving), COLOR.blue) },
        { type: "bar", ...bar("Needed but still starting (SLA breach)", scaling.hours.map((h) => h.needed - h.serving), COLOR.critical) },
        {
          type: "line", label: "Fixed provisioning for the peak", data: scaling.hours.map((h) => h.fixed),
          borderColor: COLOR.muted, backgroundColor: COLOR.muted, borderWidth: 1.5, borderDash: [6, 4], pointRadius: 0, pointStyle: "line", order: 1,
        },
      ],
    },
    options: {
      plugins: {
        legend: { labels: { usePointStyle: true } },
        tooltip: {
          callbacks: {
            afterTitle: ([item]) => {
              const h = scaling.hours[item.dataIndex];
              return `${h.traffic} req/s, needs ${h.needed}, running at ${h.utilisation}% of capacity`;
            },
          },
        },
      },
      scales: { x: { ...xAxis, stacked: true }, y: { ...yAxis("Instances", { precision: 0 }), stacked: true } },
    },
  });
}

export function breakEvenChart(canvas, breakEven) {
  const line = (label, data, color) => ({
    label, data, borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4,
  });
  const { cloud } = breakEven;
  return new Chart(canvas, {
    type: "line",
    data: {
      labels: breakEven.months,
      datasets: [
        line(OPTION_NAMES.onDemand, cloud.onDemand.spent, COLOR.blue),
        line(OPTION_NAMES.onPremise, breakEven.onPremise, COLOR.orange),
        line(OPTION_NAMES.reserved, cloud.reserved.spent, COLOR.aqua),
        line(OPTION_NAMES.paas, cloud.paas.spent, COLOR.yellow),
      ],
    },
    options: {
      plugins: {
        tooltip: {
          callbacks: {
            title: ([item]) => `After ${item.label} months`,
            label: (c) => ` ${c.dataset.label}: ${rupees(c.parsed.y)}`,
          },
        },
      },
      scales: { x: { ...xAxis, title: { display: true, text: "Month" } }, y: yAxis("Total spent", { callback: compact }) },
    },
  });
}
