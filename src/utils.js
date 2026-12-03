// utils.js: small helpers used by many screens

export const CURRENCIES = ["GMD", "USD", "EUR", "GBP", "XOF", "NGN", "GHS", "KES"];

export const ROLE_LABELS = {
  owner: "Owner",
  manager: "Manager",
  finance: "Finance",
  staff: "Staff",
};

// Owner, manager and finance can review expenses. Staff cannot.
export const isReviewer = (role) => ["owner", "manager", "finance"].includes(role);

export function formatMoney(amount, currency = "GMD") {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(amount);
}

export function formatDate(value) {
  // A date-only value like 2026-11-27 needs a time added, or some time zones show the wrong day
  const date = new Date(value.length === 10 ? value + "T00:00:00" : value);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// Shrinks a photo to a small JPEG data URL (roughly 100-250 KB)
export function compressImage(file, maxSize = 1280, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file could not be read as an image."));
    };
    img.src = url;
  });
}

// "Fatou Jallow" becomes "FJ" (used for the avatar circle)
export function initials(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export function formatDateTime(value) {
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

// Downloads a list of rows as a .csv file that Excel can open
export function downloadCsv(filename, rows) {
  const cell = (value) => {
    let text = String(value ?? "");
    if (/^[=+\-@]/.test(text)) text = "'" + text; // stops spreadsheets running text as a formula
    return '"' + text.replace(/"/g, '""') + '"';
  };
  const csv = rows.map((row) => row.map(cell).join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }); // BOM so Excel reads accents correctly
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
