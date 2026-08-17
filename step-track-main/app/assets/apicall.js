import { addToast } from "@heroui/toast";
import axios from "axios";
import { login } from "../redux/userSlice"; // your logout action
import { store } from "../redux/store";

const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
console.log('🌐 [API Config] NEXT_PUBLIC_API_BASE_URL:', baseUrl);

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

  if (typeof data === "string" && data.trim()) return data.trim();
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

  if (error?.response) {
    if (error.response.status === 401) {
      // 🔇 Silent mode: background polling calls should NOT trigger session expiry alerts
      // Only user-initiated actions should show the session expiry dialog
      if (options.silent) {
        console.log('[API] 🔇 Silent 401 — background call, suppressing redirect');
        return Promise.reject(error);
      }

      if (!isHandling401) {
        isHandling401 = true;

        if (typeof window !== "undefined") {
          alert("Your session has expired. Please log in again.");

          // Clear localStorage first
          localStorage.clear();

          // IMPORTANT: Clear Redux state immediately
          store.dispatch(login({ user: null, isAuthenticated: false, checked: true }));

          // Small delay to ensure Redux state propagates
          setTimeout(() => {
            window.location.href = "/";
          }, 100);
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
      description: "No response received. Check your internet connection and try again.",
      color: "danger",
      timeout: 8000,
    });
  } else if (error?.code === "ECONNABORTED" && !isHandling401 && !quiet) {
    addToast({
      title: "Request timed out",
      description: "The server took too long to respond. Please try again.",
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
export const GetCall = async (endpoint, params, token = null, options = {}) => {
  if (isHandling401) {
    return Promise.reject(new Error('Authentication in progress'));
  }

  const defaultHeaders = {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
  };

  try {
    const finalUrl = normalizeUrl(baseUrl, endpoint);
    console.log(`📡 [API Debug] Fetching: ${finalUrl}`);
    const response = await axios.get(finalUrl, {
      params,
      headers: { ...defaultHeaders, ...options.headers },
    });
    console.log(`✅ [API Debug] Success: ${finalUrl} | Status: ${response.status}`);
    return response;
  } catch (error) {
    console.log('API Error: ', error);
    return handleError(error, options);
  }
};

export const DeleteCall = async (endpoint, data = {}, token = null, options = {}) => {
  if (isHandling401) {
    return Promise.reject(new Error('Authentication in progress'));
  }

  const defaultHeaders = {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
  };

  try {
    const config = {
      headers: { ...defaultHeaders, ...options.headers },
    };

    if (data && Object.keys(data).length > 0) {
      config.data = data;
    }

    const response = await axios.delete(normalizeUrl(baseUrl, endpoint), config);
    return response;
  } catch (error) {
    return handleError(error, options);
  }
};

export const PatchCall = async (endpoint, data = {}, token = null, options = {}) => {
  if (isHandling401) {
    return Promise.reject(new Error('Authentication in progress'));
  }

  const defaultHeaders = {
    ...(token && { Authorization: `Bearer ${token}` }),
  };

  if (!(data instanceof FormData)) {
    defaultHeaders["Content-Type"] = "application/json";
  }

  try {
    const response = await axios.patch(normalizeUrl(baseUrl, endpoint), data, {
      headers: { ...defaultHeaders, ...options.headers },
    });
    return response;
  } catch (error) {
    return handleError(error, options);
  }
};

export const PostCall = async (endpoint, data = {}, token = null, options = {}) => {
  if (isHandling401) {
    return Promise.reject(new Error('Authentication in progress'));
  }

  const defaultHeaders = {
    ...(token && { Authorization: `Bearer ${token}` }),
  };

  // Only set 'application/json' if it's not FormData
  if (!(data instanceof FormData)) {
    defaultHeaders["Content-Type"] = "application/json";
  }

  try {
    const config = { ...options, headers: { ...defaultHeaders, ...options.headers } };
    const response = await axios.post(normalizeUrl(baseUrl, endpoint), data, config);
    return response;
  } catch (error) {
    if (endpoint !== 'login') {
      return handleError(error, options);
    }
  }
};

export const PutCall = async (endpoint, data = {}, token = null, options = {}) => {
  if (isHandling401) {
    return Promise.reject(new Error('Authentication in progress'));
  }

  const defaultHeaders = {
    ...(token && { Authorization: `Bearer ${token}` }),
  };

  if (!(data instanceof FormData)) {
    defaultHeaders["Content-Type"] = "application/json";
  }

  try {
    const response = await axios.put(normalizeUrl(baseUrl, endpoint), data, {
      headers: { ...defaultHeaders, ...options.headers },
    });
    return response;
  } catch (error) {
    return handleError(error, options);
  }
};
