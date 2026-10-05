/**
 * Client-side checks for Indian identifiers. The backend repeats every check
 * (utils/fieldCrypto.ts) — these only give instant feedback while typing.
 */

const D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export const digitsOnly = (v) => String(v || "").replace(/\D/g, "");

export function isValidAadhaar(v) {
    const n = digitsOnly(v);
    if (!/^[2-9]\d{11}$/.test(n)) return false;
    let c = 0;
    n.split("").reverse().map(Number).forEach((d, i) => { c = D[c][P[i % 8][d]]; });
    return c === 0;
}

/** "123412341234" → "1234 1234 1234" */
export const formatAadhaar = (v) => digitsOnly(v).slice(0, 12).replace(/(\d{4})(?=\d)/g, "$1 ");

export const isValidPan = (v) => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(v || "").toUpperCase());
export const isValidIfsc = (v) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(v || "").toUpperCase());
export const isValidAccount = (v) => /^\d{9,18}$/.test(digitsOnly(v));
export const isValidPhone = (v) => /^[6-9]\d{9}$/.test(digitsOnly(v).replace(/^91(?=\d{10}$)/, ""));
export const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || "").trim());
export const isValidPincode = (v) => /^[1-9]\d{5}$/.test(digitsOnly(v));

/** "9876543210" → "+91 98765 43210" */
export function formatPhone(v) {
    const n = digitsOnly(v).replace(/^91(?=\d{10}$)/, "").slice(0, 10);
    if (n.length <= 5) return n;
    return `${n.slice(0, 5)} ${n.slice(5)}`;
}

/** Bank names from the first 4 IFSC characters (common banks). */
const IFSC_BANKS = {
    SBIN: "State Bank of India", HDFC: "HDFC Bank", ICIC: "ICICI Bank", UTIB: "Axis Bank", KKBK: "Kotak Mahindra Bank",
    PUNB: "Punjab National Bank", BARB: "Bank of Baroda", CNRB: "Canara Bank", UBIN: "Union Bank of India", BKID: "Bank of India",
    IDIB: "Indian Bank", IOBA: "Indian Overseas Bank", CBIN: "Central Bank of India", MAHB: "Bank of Maharashtra", UCBA: "UCO Bank",
    PSIB: "Punjab & Sind Bank", YESB: "Yes Bank", INDB: "IndusInd Bank", IDFB: "IDFC FIRST Bank", FDRL: "Federal Bank",
    KARB: "Karnataka Bank", KVBL: "Karur Vysya Bank", SIBL: "South Indian Bank", TMBL: "Tamilnad Mercantile Bank", CIUB: "City Union Bank",
    RATN: "RBL Bank", DBSS: "DBS Bank India", AUBL: "AU Small Finance Bank", ESFB: "Equitas Small Finance Bank", UJVN: "Ujjivan Small Finance Bank",
    DLXB: "Dhanlaxmi Bank", JAKA: "Jammu & Kashmir Bank", BDBL: "Bandhan Bank", CSBK: "CSB Bank", NKGS: "NKGSB Co-op Bank",
    SVCB: "SVC Co-operative Bank", COSB: "Cosmos Co-operative Bank", SRCB: "Saraswat Co-operative Bank", HSBC: "HSBC", SCBL: "Standard Chartered",
    CITI: "Citibank", DEUT: "Deutsche Bank", PYTM: "Paytm Payments Bank", AIRP: "Airtel Payments Bank", IPOS: "India Post Payments Bank",
};
export const bankFromIfsc = (ifsc) => IFSC_BANKS[String(ifsc || "").toUpperCase().slice(0, 4)] || "";

/** State from the first two pincode digits (postal circles). */
const PIN_STATES = [
    [11, 11, "Delhi"], [12, 13, "Haryana"], [14, 16, "Punjab"], [17, 17, "Himachal Pradesh"], [18, 19, "Jammu & Kashmir"],
    [20, 28, "Uttar Pradesh"], [30, 34, "Rajasthan"], [36, 39, "Gujarat"], [40, 44, "Maharashtra"], [45, 48, "Madhya Pradesh"],
    [49, 49, "Chhattisgarh"], [50, 50, "Telangana"], [51, 53, "Andhra Pradesh"], [56, 59, "Karnataka"], [60, 64, "Tamil Nadu"],
    [67, 69, "Kerala"], [70, 74, "West Bengal"], [75, 77, "Odisha"], [78, 78, "Assam"], [79, 79, "North East"],
    [80, 85, "Bihar / Jharkhand"],
];
export function stateFromPincode(pin) {
    const n = digitsOnly(pin);
    if (n.length < 2) return "";
    if (n.startsWith("403")) return "Goa";
    const p = Number(n.slice(0, 2));
    return PIN_STATES.find(([a, b]) => p >= a && p <= b)?.[2] || "";
}
