// Small helpers shared by every page.

export const OPTION_NAMES = {
  onDemand: "On-demand IaaS",
  reserved: "Reserved IaaS",
  paas: "PaaS",
  saas: "SaaS",
  onPremise: "On-premise",
};

export const rupees = (n) =>
  "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const hourLabel = (hour) => String(hour).padStart(2, "0") + ":00";

export const dateLabel = (iso) =>
  new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

// Builds an element. Text is set as text, never as HTML, so a scenario name
// containing <script> is shown and not run.
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

// Calls the API and throws an Error carrying the server's messages if it fails.
export async function api(path, body) {
  let response;
  try {
    response = await fetch(path, body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error(), { messages: ["The server could not be reached. Check your connection and try again."] });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(), { messages: data.errors ?? ["Something went wrong. Please try again."] });
  }
  return data;
}

export function showErrors(box, error) {
  if (error && !error.messages) console.error(error);
  const messages = error ? error.messages ?? ["Something went wrong. Please reload the page."] : [];
  box.replaceChildren(el("ul", {}, ...messages.map((m) => el("li", { textContent: m }))));
  box.hidden = messages.length === 0;
}

// rows: arrays of cells. The first cell is the row heading. A cell is text or an element.
export function table(headings, rows, { numeric = [], best = -1 } = {}) {
  const cls = (i) => (numeric.includes(i) ? "num" : "");
  return el("div", { className: "scroll" },
    el("table", {},
      el("thead", {}, el("tr", {}, ...headings.map((h, i) => el("th", { className: cls(i), scope: "col" }, h)))),
      el("tbody", {}, ...rows.map((cells, r) =>
        el("tr", { className: r === best ? "best" : "" },
          ...cells.map((cell, i) =>
            i === 0 ? el("th", { scope: "row" }, cell) : el("td", { className: cls(i) }, cell)))))));
}
