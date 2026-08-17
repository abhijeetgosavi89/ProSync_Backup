// hooks/usePushNotifications.js
// Web Push notifications using VAPID keys - No Firebase required!

import { useEffect, useState, useCallback } from "react";

// API calls go through Next.js proxy to backend at port 8080
const API_BASE_URL = '/api';

export const usePushNotifications = (user) => {
    const [notificationPermission, setNotificationPermission] = useState("default");
    const [pushSubscription, setPushSubscription] = useState(null);
    const [serviceWorkerRegistration, setServiceWorkerRegistration] = useState(null);
    const [isSupported, setIsSupported] = useState(false);

    // Check if push notifications are supported
    useEffect(() => {
        if (typeof window !== "undefined") {
            const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
            setIsSupported(supported);

            if (supported) {
                setNotificationPermission(Notification.permission);
            }
        }
    }, []);

    // Register service worker
    const registerServiceWorker = useCallback(async () => {
        if (typeof window === "undefined") {
            console.log("Service Worker: window not available (SSR)");
            return null;
        }

        if (!("serviceWorker" in navigator)) {
            console.log("Service workers not supported in this browser");
            return null;
        }

        // Service workers require HTTPS (or localhost)
        const hostname = window.location.hostname;
        const isSecure = window.location.protocol === 'https:' || hostname === 'localhost' || hostname === '127.0.0.1';

        if (!isSecure) {
            console.warn("⚠️ Service Worker: Requires HTTPS. Current protocol:", window.location.protocol);
            return null;
        }

        try {
            console.log("🔄 Registering Service Worker...");

            // Register the service worker
            const registration = await navigator.serviceWorker.register("/sw.js", {
                scope: "/"
            });

            console.log("✅ Service Worker registered:", registration.scope);
            console.log("   State:", registration.active?.state || registration.installing?.state || registration.waiting?.state);

            setServiceWorkerRegistration(registration);
            return registration;
        } catch (error) {
            if (error.name === 'SecurityError' && hostname === 'localhost') {
                console.warn("🔔 Service Worker: Registration blocked by SSL certificate error on localhost. " +
                             "This is expected if using self-signed certificates. " +
                             "Push notifications will be disabled.");
            } else {
                console.error("❌ Service Worker registration failed:", error);
            }
            return null;
        }
    }, []);

    // Request notification permission
    const requestPermission = useCallback(async () => {
        try {
            if (!("Notification" in window)) {
                console.log("Browser doesn't support notifications");
                return false;
            }

            if (Notification.permission === "denied") {
                console.warn("Notifications are blocked. Please enable in browser settings.");
                return false;
            }

            const permission = await Notification.requestPermission();
            setNotificationPermission(permission);

            if (permission === "granted") {
                console.log("✅ Notification permission granted");
                return true;
            }

            return false;
        } catch (error) {
            console.error("Error requesting notification permission:", error);
            return false;
        }
    }, []);

    // Get VAPID public key from backend
    const getVapidPublicKey = async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/push/vapid-public-key`);
            const data = await response.json();

            if (data.success && data.publicKey) {
                return data.publicKey;
            }

            console.warn("VAPID public key not available:", data.message);
            return null;
        } catch (error) {
            console.error("Error fetching VAPID public key:", error);
            return null;
        }
    };

    // Convert VAPID key to Uint8Array for browser Push API
    const urlBase64ToUint8Array = (base64String) => {
        const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
        const base64 = (base64String + padding)
            .replace(/-/g, "+")
            .replace(/_/g, "/");

        const rawData = window.atob(base64);
        const outputArray = new Uint8Array(rawData.length);

        for (let i = 0; i < rawData.length; ++i) {
            outputArray[i] = rawData.charCodeAt(i);
        }
        return outputArray;
    };

    // Subscribe to push notifications
    const subscribeToPush = useCallback(async (token) => {
        try {
            // Make sure we have a service worker registration
            let registration = serviceWorkerRegistration;
            if (!registration) {
                registration = await registerServiceWorker();
                if (!registration) {
                    console.error("Failed to register service worker");
                    return false;
                }
            }

            // Wait for service worker to be ready
            await navigator.serviceWorker.ready;

            // Get existing subscription or create new one
            let subscription = await registration.pushManager.getSubscription();

            if (!subscription) {
                // Get VAPID public key from backend
                const vapidPublicKey = await getVapidPublicKey();

                if (!vapidPublicKey) {
                    console.error("VAPID public key not available. Push notifications disabled.");
                    return false;
                }

                // Subscribe to push notifications
                subscription = await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
                });

                console.log("✅ Push subscription created:", subscription.endpoint);
            }

            setPushSubscription(subscription);

            // Send subscription to backend
            const response = await fetch(`${API_BASE_URL}/push/subscribe`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`,
                },
                body: JSON.stringify({
                    subscription: subscription.toJSON(),
                    device: "web",
                    browser: navigator.userAgent.includes("Chrome") ? "Chrome" :
                        navigator.userAgent.includes("Firefox") ? "Firefox" :
                            navigator.userAgent.includes("Safari") ? "Safari" : "Unknown",
                }),
            });

            const data = await response.json();

            if (data.success) {
                console.log("✅ Push subscription saved to backend");
                return true;
            } else {
                console.error("Failed to save push subscription:", data.message);
                return false;
            }
        } catch (error) {
            console.error("Error subscribing to push:", error);
            return false;
        }
    }, [serviceWorkerRegistration, registerServiceWorker]);

    // Initialize push notifications
    const initializeNotifications = useCallback(async () => {
        if (!user?._id || !user?.token) {
            console.log("User not available for push notification setup");
            return;
        }

        // Check support directly instead of relying on state
        if (typeof window === "undefined") {
            console.log("Push notifications: window not available (SSR)");
            return;
        }

        const pushSupported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
        if (!pushSupported) {
            console.log("Push notifications not supported in this browser");
            return;
        }

        // Request permission if not already granted
        if (Notification.permission !== "granted") {
            const granted = await requestPermission();
            if (!granted) {
                console.log("Notification permission not granted");
                return;
            }
        }

        // Register service worker and subscribe to push
        try {
            const registration = await registerServiceWorker();
            if (registration) {
                await subscribeToPush(user.token);
            }
        } catch (error) {
            console.error("Error during push notification initialization:", error);
        }
    }, [user, requestPermission, registerServiceWorker, subscribeToPush]);

    // Unsubscribe from push notifications
    const unsubscribeFromPush = useCallback(async (token) => {
        try {
            if (pushSubscription) {
                const endpoint = pushSubscription.endpoint;

                // Unsubscribe from browser
                await pushSubscription.unsubscribe();
                setPushSubscription(null);

                // Notify backend
                await fetch(`${API_BASE_URL}/push/unsubscribe`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`,
                    },
                    body: JSON.stringify({ endpoint }),
                });

                console.log("✅ Unsubscribed from push notifications");
                return true;
            }
        } catch (error) {
            console.error("Error unsubscribing from push:", error);
        }
        return false;
    }, [pushSubscription]);

    // Backwards compatibility functions (no-op since we don't use Firebase anymore)
    const getFCMToken = useCallback(async () => {
        // No Firebase token - Web Push uses service worker subscriptions instead
        console.log("getFCMToken called - using Web Push instead of Firebase");
        return null;
    }, []);

    const saveTokenToBackend = useCallback(async () => {
        // No-op - push subscription is saved via subscribeToPush
        console.log("saveTokenToBackend called - using Web Push subscription instead");
        return true;
    }, []);

    return {
        notificationPermission,
        pushSubscription,
        isSupported,
        requestPermission,
        initializeNotifications,
        subscribeToPush,
        unsubscribeFromPush,
        registerServiceWorker,
        // Backwards compatibility
        getFCMToken,
        saveTokenToBackend,
        fcmToken: null, // No Firebase token
    };
};



