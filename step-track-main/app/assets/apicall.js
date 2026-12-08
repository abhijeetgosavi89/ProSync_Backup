import { addToast } from "@heroui/toast";
import axios from "axios";
import { login } from "../redux/userSlice"; // your logout action
import { store } from "../redux/store";

const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

const isDev = process.env.NODE_ENV !== "production";

/**
 * Default ceiling for any request. Without this axios waits forever, so a stalled
 * backend looked identical to a hung UI and the ECONNABORTED branch below could
 * never fire. Long-running jobs (report exports) pass their own `timeout`.
 */
const DEFAULT_TIMEOUT_MS = 30000;

/**
 * Auth-scoped storage keys. Only these are cleared on sign-out — `localStorage.clear()`
 * also wiped the user's theme, background and appearance preferences every time a
 * session expired.
 */
const AUTH_STORAGE_KEYS = ["prosync-token", "prosync-user", "persist:root"];

// ✅ Normalize URL to prevent double-slash issue (e.g., https://host//path)
const normalizeUrl = (base, endpoint) => {
  const cleanBase = base?.endsWith('/') ? base.slice(0, -1) : base;

  // If endpoint already starts with the base (e.g., both are /api), don't concatenate
  if (cleanBase && endpoint?.startsWith(cleanBase)) {
    return endpoint;
  }

  const cleanEndpoint = endpoint?.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${cleanBase}${cleanEndpoint}`;
};

/**
 * "Include IT work" in reports (Reports page switch). Report endpoints leave IT tasks out unless the
 * request carries includeIT=1, so when the switch is on it is added to report / analytics calls here.
 * Remembered in this browser; the Reports page also saves it on the user's account.
 */
const INCLUDE_IT_KEY = "prosync_reports_includeIT";
const REPORT_PATH_RX = /^\/?(api\/)?(report|analytics|quality\/employees)(\/|\?|$)/i;
let reportIncludeIT = null;
export const getReportIncludeIT = () => {
  if (reportIncludeIT === null) {
    try {
      reportIncludeIT = typeof window !== "undefined" && window.localStorage.getItem(INCLUDE_IT_KEY) === "1";
    } catch {
      reportIncludeIT = false;
    }
  }
  return reportIncludeIT;
};
export const setReportIncludeIT = (on) => {
  reportIncludeIT = !!on;
  try {
    window.localStorage.setItem(INCLUDE_IT_KEY, on ? "1" : "0");
  } catch {
    /* private mode */
  }
};
/** Adds includeIT=1 to report endpoints when the switch is on (pure apart from the flag). */
export const scopeReportEndpoint = (endpoint, on = getReportIncludeIT()) => {
  if (!on || typeof endpoint !== "string" || !REPORT_PATH_RX.test(endpoint) || /[?&]includeIT=/.test(endpoint)) return endpoint;
  return `${endpoint}${endpoint.includes("?") ? "&" : "?"}includeIT=1`;
};

/** Same absolute URL PostCall/GetCall use — needed for sendBeacon (cannot use axios baseURL). */
export const resolveApiUrl = (endpoint) => normalizeUrl(baseUrl, endpoint);

let isHandling401 = false;

/**
 * Pull the most specific human-readable reason out of an error response.
 *
 * The backend already returns good detail (e.g. task.controller.ts returns
 * "...only has 3 hours available, short by 2" with a 409), but different
 * endpoints nest it differently. Check every known shape before falling back.
 */
const extractServerMessage = (error) => {
  const data = error?.response?.data;
  if (!data) return null;

  if (typeof data === "string" && data.trim()) {
    const text = data.trim();
    // An HTML page (proxy error, or Express's "Cannot GET /x" for a route the server doesn't have)
    // must never be dumped into a toast. Log which call it was and show a short message instead.
    if (/^<|<!doctype|<html/i.test(text)) {
      const cfg = error?.config || {};
      const missing = /Cannot (GET|POST|PUT|PATCH|DELETE) ([^<\s]+)/i.exec(text);
      console.warn("[api] HTML reply from the server:", String(cfg.method || "").toUpperCase(), cfg.url, error?.response?.status, missing ? missing[0] : "");
      return missing
        ? `The server doesn't have ${missing[2]} yet — it may need a restart/update.`
        : "The server returned an unexpected page. Please try again; if it keeps happening the server may need a restart.";
    }
    return text.length > 300 ? `${text.slice(0, 300)}…` : text;
  }
  if (typeof data.message === "string" && data.message.trim()) return data.message.trim();
  if (typeof data.error === "string" && data.error.trim()) return data.error.trim();

  // express-validator / zod style: { errors: [{ msg | message, param | path }] }
  if (Array.isArray(data.errors) && data.errors.length) {
    const parts = data.errors
      .map((e) => (typeof e === "string" ? e : e?.msg || e?.message))
      .filter(Boolean);
    if (parts.length) return parts.join(" • ");
  }

  // Mongoose ValidationError: { errors: { field: { message } } }
  if (data.errors && typeof data.errors === "object") {
    const parts = Object.values(data.errors)
      .map((e) => e?.message)
      .filter(Boolean);
    if (parts.length) return parts.join(" • ");
  }

  return null;
};

/** Status code -> a title that tells the user what kind of problem this is. */
const titleForStatus = (status) => {
  if (status === 400) return "Please check the highlighted fields";
  if (status === 403) return "You don't have permission";
  if (status === 404) return "Not found";
  if (status === 409) return "Conflict";
  if (status === 422) return "Some details aren't valid";
  if (status >= 500) return "Server problem";
  return "Something went wrong";
};

/** Fallback body text, only used when the server sent nothing useful. */
const fallbackForStatus = (status) => {
  if (status >= 500) return "This isn't your fault. Please try again, or contact support if it keeps happening.";
  if (status === 404) return "The item you're trying to change no longer exists. Try refreshing the page.";
  return "The server rejected the request but didn't say why. Please contact support if this continues.";
};

/**
 * Show a single, specific error toast from a failed API call.
 *
 * Use this in component catch blocks together with `{ suppressErrorToast: true }`
 * on the call itself, so the user gets ONE toast that combines your context
 * ("Couldn't load projects") with the server's actual reason — instead of two
 * toasts where the useful one is generic.
 *
 *   try {
 *     await GetCall("project/list", params, token, { suppressErrorToast: true });
 *   } catch (err) {
 *     toastApiError(err, "Couldn't load projects");
 *   }
 *
 * @param {Error}  error         The caught error (from GetCall/PostCall/...).
 * @param {string} contextTitle  What the user was trying to do.
 * @param {string} [fallback]    Used only if the server sent no message.
 */
export const toastApiError = (error, contextTitle, fallback) => {
  const status = error?.response?.status;
  addToast({
    title: contextTitle || "Something went wrong",
    description:
      error?.userMessage ||
      fallback ||
      (status ? fallbackForStatus(status) : "Please try again."),
    color: "danger",
    timeout: 8000,
  });
};

/**
 * @param {object} options
 * @param {boolean} [options.silent]             Background/polling call: suppress
 *   ALL user-facing handling, including the 401 session-expiry redirect.
 * @param {boolean} [options.suppressErrorToast] User-initiated call where the
 *   caller renders the error itself. Suppresses only the generic error toast —
 *   401 handling still runs, so an expired session still redirects to login.
 */
const handleError = (error, options = {}) => {
  const quiet = options.silent || options.suppressErrorToast;
  const serverMessage = extractServerMessage(error);

  // Attach a normalised message so callers can render it inline (next to the
  // offending field) instead of relying on the toast alone. Guarded because a
  // catch block can receive a non-object throw, and assigning to it would crash.
  if (error && typeof error === "object") {
    if (serverMessage) error.userMessage = serverMessage;
    error.errorCode = error?.response?.data?.errorType || error?.response?.data?.code || null;
    error.errorField = error?.response?.data?.field || null;
  }

  // Caller-side cancellation (AbortController / React Query unmount) is not a
  // failure — never toast it.
  if (axios.isCancel?.(error) || error?.code === "ERR_CANCELED") {
    return Promise.reject(error);
  }

  // Timeouts must be handled BEFORE the `error.request` branch below: axios
  // populates `error.request` on timeout too, so the old ordering left the
  // ECONNABORTED case permanently unreachable.
  if (
    (error?.code === "ECONNABORTED" || /timeout/i.test(error?.message || "")) &&
    !error?.response
  ) {
    if (!isHandling401 && !quiet) {
      addToast({
        title: "Request timed out",
        description:
          "The server took too long to respond. It may still be processing — wait a moment before retrying.",
        color: "danger",
        timeout: 8000,
      });
    }
    return Promise.reject(error);
  }

  if (error?.response) {
    if (error.response.status === 401) {
      // 🔇 Silent mode: background polling calls should NOT trigger session expiry alerts
      // Only user-initiated actions should show the session expiry dialog
      if (options.silent) {
        return Promise.reject(error);
      }

      if (!isHandling401) {
        isHandling401 = true;

        if (typeof window !== "undefined") {
          // A toast rather than alert(): alert() blocks the event loop, can't be
          // styled, and stacks one modal per in-flight request.
          addToast({
            title: "Session expired",
            description: "You've been signed out. Redirecting to the login page…",
            color: "warning",
            timeout: 4000,
          });

          // Targeted removal — see AUTH_STORAGE_KEYS. localStorage.clear() also
          // destroyed appearance/theme preferences on every session expiry.
          try {
            AUTH_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
          } catch {
            /* storage unavailable (private mode) — non-fatal */
          }

          // IMPORTANT: Clear Redux state immediately
          store.dispatch(login({ user: null, isAuthenticated: false, checked: true }));

          // Give the toast time to render before navigating away.
          setTimeout(() => {
            window.location.href = "/";
          }, 1200);
        }
      }
      return Promise.reject(error);
    }
    const status = error.response.status;

    if (status === 429 && !isHandling401) {
      addToast({
        title: "Too many requests",
        description: serverMessage || "You're going a bit fast. Please wait a moment and try again.",
        color: "warning",
        timeout: 6000,
      });
    }
    else if (!isHandling401 && !quiet) {
      // Show the server's ACTUAL reason. HeroUI renders `description`, not
      // `message` — using the wrong key here is what made every failure show
      // a bare "Error" with no explanation.
      addToast({
        title: titleForStatus(status),
        description: serverMessage || fallbackForStatus(status),
        color: "danger",
        timeout: 8000,
      });
    }

  } else if (error?.request && !isHandling401 && !quiet) {
    addToast({
      title: "Can't reach the server",
      description:
        "No response received. Check your internet connection — your changes were not saved.",
      color: "danger",
      timeout: 8000,
    });
  } else if (!isHandling401 && !quiet) {
    addToast({
      title: "Something went wrong",
      description: error?.message || "An unexpected error occurred.",
      color: "danger",
      timeout: 8000,
    });
  }


  return Promise.reject(error);
};

/**
 * Shared axios config so every verb gets identical timeout and header rules.
 * `options.timeout` lets long-running callers (report exports) opt out of the
 * 30s default without disabling it globally.
 */
const buildConfig = (token, options, { isFormData = false } = {}) => {
  const headers = { ...(token && { Authorization: `Bearer ${token}` }) };
  if (!isFormData) headers["Content-Type"] = "application/json";

  return {
    ...options,
    timeout: options.timeout ?? DEFAULT_TIMEOUT_MS,
    headers: { ...headers, ...options.headers },
  };
};

const guardAuth = () =>
  isHandling401 ? Promise.reject(new Error("Authentication in progress")) : null;

/** Dev-only breadcrumb. In production these were logging every request+response. */
const logFailure = (verb, endpoint, error) => {
  if (isDev) console.debug(`[API] ${verb} ${endpoint} failed:`, error?.message);
};

export const GetCall = async (endpoint, params, token = null, options = {}) => {
  const blocked = guardAuth();
  if (blocked) return blocked;

  try {
    return await axios.get(normalizeUrl(baseUrl, scopeReportEndpoint(endpoint)), {
      ...buildConfig(token, options),
      params,
    });
  } catch (error) {
    logFailure("GET", endpoint, error);
    return handleError(error, options);
  }
};

export const DeleteCall = async (endpoint, data = {}, token = null, options = {}) => {
  const blocked = guardAuth();
  if (blocked) return blocked;

  try {
    const config = buildConfig(token, options);
    if (data && Object.keys(data).length > 0) {
      config.data = data;
    }
    return await axios.delete(normalizeUrl(baseUrl, endpoint), config);
  } catch (error) {
    logFailure("DELETE", endpoint, error);
    return handleError(error, options);
  }
};

export const PatchCall = async (endpoint, data = {}, token = null, options = {}) => {
  const blocked = guardAuth();
  if (blocked) return blocked;

  try {
    return await axios.patch(
      normalizeUrl(baseUrl, endpoint),
      data,
      buildConfig(token, options, { isFormData: data instanceof FormData })
    );
  } catch (error) {
    logFailure("PATCH", endpoint, error);
    return handleError(error, options);
  }
};

export const PostCall = async (endpoint, data = {}, token = null, options = {}) => {
  const blocked = guardAuth();
  if (blocked) return blocked;

  try {
    return await axios.post(
      normalizeUrl(baseUrl, scopeReportEndpoint(endpoint)),
      data,
      buildConfig(token, options, { isFormData: data instanceof FormData })
    );
  } catch (error) {
    logFailure("POST", endpoint, error);
    // Login renders its own inline error, so suppress the generic toast — but
    // still REJECT. This previously fell off the end and returned `undefined`,
    // so callers crashed on `res.status` and the real reason was lost.
    if (endpoint === "login") {
      return handleError(error, { ...options, suppressErrorToast: true });
    }
    return handleError(error, options);
  }
};

export const PutCall = async (endpoint, data = {}, token = null, options = {}) => {
  const blocked = guardAuth();
  if (blocked) return blocked;

  try {
    return await axios.put(
      normalizeUrl(baseUrl, endpoint),
      data,
      buildConfig(token, options, { isFormData: data instanceof FormData })
    );
  } catch (error) {
    logFailure("PUT", endpoint, error);
    return handleError(error, options);
  }
};
