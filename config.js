// The ONLY file with numbers from the problem statement.
// Change a value here and the API, the pages and the charts all follow.

export const STUDENT = {
  rollNo: "2500320101300",
  problem: 2,
};

// ABES Cloud rate card (fictional). Prices are in rupees.
export const RATES = {
  vm: {
    small: { label: "Small (2 vCPU, 4 GB)", pricePerHour: 4, capacity: 100 },
    medium: { label: "Medium (4 vCPU, 8 GB)", pricePerHour: 8, capacity: 200 },
    large: { label: "Large (8 vCPU, 16 GB)", pricePerHour: 16, capacity: 400 },
  },
  reservedDiscount: 0.4, // 40% off, but charged for every hour of the month
  paas: { pricePerHour: 6, capacity: 150 },
  saas: { pricePerUser: 150 },
  onPremise: { serverPrice: 240000, lifeMonths: 36, upkeepPerMonth: 3000, capacity: 400 },
  storagePerGb: 2,
  transferPerGb: 5,
};

// System parameters
export const PARAMS = {
  targetUtilisation: 0.7,
  minInstances: 1,
  scaleUpDelayHours: 1,
  daysPerMonth: 30,
};

// Which options pay the cloud's storage and data-out rates.
// On-premise uses the college's own disks and network, so it does not.
export const PAYS_STORAGE_AND_TRANSFER = {
  onDemand: true,
  reserved: true,
  paas: true,
  saas: true,
  onPremise: false,
};

// Traffic is called "bursty" when its peak is at least this many times its average.
export const BURSTY_PEAK_TO_AVERAGE = 2;

// Ready-made 24-hour traffic curves, in requests per second from 00:00 to 23:00.
export const TEMPLATES = {
  "college-erp": {
    label: "College ERP",
    traffic: [20, 10, 10, 10, 10, 20, 60, 150, 420, 600, 640, 580, 450, 480, 560, 520, 380, 240, 180, 160, 140, 110, 70, 40],
  },
  "food-delivery": {
    label: "Food delivery",
    traffic: [120, 60, 30, 20, 20, 30, 80, 160, 240, 260, 340, 620, 900, 820, 460, 300, 320, 420, 640, 980, 1100, 860, 480, 240],
  },
  "result-day": {
    label: "Exam result day",
    traffic: [30, 20, 20, 20, 20, 30, 50, 80, 150, 300, 2400, 2000, 1200, 700, 450, 350, 300, 280, 250, 220, 180, 120, 80, 50],
  },
  "steady-api": {
    label: "Steady all day",
    traffic: Array(24).fill(300),
  },
};
