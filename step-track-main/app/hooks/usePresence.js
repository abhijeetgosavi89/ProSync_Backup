"use client";
import { useEffect, useRef, useState, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { PostCall, resolveApiUrl } from '@/app/assets/apicall';

/** Background presence calls must not trigger global network toasts on transient failures. */
const PRESENCE_API_OPTIONS = { silent: true };

/**
 * usePresence Hook - Real-time presence tracking
 * 
 * Features:
 * - 30-second heartbeat interval
 * - Page Visibility API for tab focus detection
 * - 5-minute idle detection for Away status
 * - Auto-login on mount, logout on unmount/close
 * - Local IP detection via WebRTC for device tracking
 */
export function usePresence() {
    const user = useSelector((state) => state.user?.user);
    const [status, setStatus] = useState('offline');
    const [isActive, setIsActive] = useState(true);
    const [clientInfo, setClientInfo] = useState(null);
    const lastActivityRef = useRef(Date.now());
    const heartbeatIntervalRef = useRef(null);
    const idleTimeoutRef = useRef(null);

    const HEARTBEAT_INTERVAL = 30000; // 30 seconds
    const IDLE_TIMEOUT = 5 * 60 * 1000; // 5 minutes

    // ✅ Detect local IP using WebRTC
    const getLocalIP = () => {
        return new Promise((resolve) => {
            // Try WebRTC local IP detection
            try {
                const RTCPeerConnection = window.RTCPeerConnection || window.webkitRTCPeerConnection || window.mozRTCPeerConnection;
                if (!RTCPeerConnection) {
                    resolve(null);
                    return;
                }

                const pc = new RTCPeerConnection({
                    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
                });
                const localIPs = new Set();

                pc.createDataChannel('');

                pc.onicecandidate = (event) => {
                    if (!event || !event.candidate) {
                        // Done gathering candidates
                        pc.close();
                        const ips = Array.from(localIPs);
                        // Prefer 192.168.x.x or 10.x.x.x addresses
                        const localIP = ips.find(ip => ip.startsWith('192.168.') || ip.startsWith('10.')) || ips[0];
                        resolve(localIP || null);
                        return;
                    }

                    const candidate = event.candidate.candidate;
                    // Extract IP from candidate string
                    const ipMatch = candidate.match(/(\d{1,3}\.){3}\d{1,3}/);
                    if (ipMatch) {
                        const ip = ipMatch[0];
                        // Filter out 0.0.0.0 and localhost variants
                        if (ip !== '0.0.0.0' && !ip.startsWith('127.')) {
                            localIPs.add(ip);
                        }
                    }
                };

                pc.createOffer()
                    .then(offer => pc.setLocalDescription(offer))
                    .catch(() => {
                        pc.close();
                        resolve(null);
                    });

                // Timeout after 3 seconds
                setTimeout(() => {
                    pc.close();
                    const ips = Array.from(localIPs);
                    const localIP = ips.find(ip => ip.startsWith('192.168.') || ip.startsWith('10.')) || ips[0];
                    resolve(localIP || null);
                }, 3000);

            } catch (e) {
                console.warn('WebRTC IP detection failed:', e);
                resolve(null);
            }
        });
    };

    // ✅ Fetch client's info on mount (local IP + device details)
    useEffect(() => {
        const fetchClientInfo = async () => {
            try {
                // Try to get local IP via WebRTC
                const localIP = await getLocalIP();

                // Get additional device info
                const deviceInfo = {
                    ip: localIP || 'unknown',
                    device: /Mobile|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'mobile' : 'desktop',
                    browser: getBrowserName(navigator.userAgent),
                    os: getOSName(navigator.userAgent),
                    screenResolution: `${window.screen.width}x${window.screen.height}`,
                    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                    language: navigator.language,
                    hostname: window.location.hostname
                };

                setClientInfo(deviceInfo);
                console.log('✅ Client info detected:', deviceInfo);
            } catch (error) {
                console.warn('Could not fetch client info:', error);
                // Fallback to basic info
                setClientInfo({
                    ip: 'unknown',
                    device: /Mobile|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'mobile' : 'desktop',
                    browser: getBrowserName(navigator.userAgent),
                    os: getOSName(navigator.userAgent),
                    hostname: window.location.hostname
                });
            }
        };

        fetchClientInfo();
    }, []);

    // Helper: Extract browser name from user agent
    function getBrowserName(ua) {
        if (ua.includes('Firefox')) return 'Firefox';
        if (ua.includes('Edg')) return 'Edge';
        if (ua.includes('Chrome')) return 'Chrome';
        if (ua.includes('Safari')) return 'Safari';
        if (ua.includes('Opera') || ua.includes('OPR')) return 'Opera';
        return 'Unknown';
    }

    // Helper: Extract OS name from user agent
    function getOSName(ua) {
        if (ua.includes('Windows')) return 'Windows';
        if (ua.includes('Mac')) return 'macOS';
        if (ua.includes('Linux')) return 'Linux';
        if (ua.includes('Android')) return 'Android';
        if (ua.includes('iPhone') || ua.includes('iPad')) return 'iOS';
        return 'Unknown';
    }

    // Send heartbeat to server
    const sendHeartbeat = useCallback(async (newStatus = null) => {
        if (!user?._id || !user?.token) return;

        const currentStatus = newStatus || (isActive ? 'online' : 'away');

        try {
            await PostCall(
                '/presence/heartbeat',
                {
                    userId: user._id,
                    status: currentStatus,
                    metadata: clientInfo || {
                        device: /Mobile|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop',
                        browser: getBrowserName(navigator.userAgent)
                    }
                },
                user.token,
                PRESENCE_API_OPTIONS
            );

            setStatus(currentStatus);
        } catch (error) {
            const isNetworkBlip =
                error?.code === 'ERR_NETWORK' ||
                error?.message === 'Network Error' ||
                (!error?.response && error?.request);
            if (isNetworkBlip) {
                console.warn('[presence] Heartbeat skipped (transient network):', error?.message || error);
            } else {
                console.warn('[presence] Heartbeat error:', error);
            }
        }
    }, [user, isActive, clientInfo]);

    // Handle user activity
    const handleActivity = useCallback(() => {
        lastActivityRef.current = Date.now();
        if (!isActive) {
            setIsActive(true);
            sendHeartbeat('online');
        }

        // Reset idle timeout
        if (idleTimeoutRef.current) {
            clearTimeout(idleTimeoutRef.current);
        }
        idleTimeoutRef.current = setTimeout(() => {
            setIsActive(false);
            sendHeartbeat('away');
        }, IDLE_TIMEOUT);
    }, [isActive, sendHeartbeat]);

    // Handle visibility change
    const handleVisibilityChange = useCallback(() => {
        if (document.hidden) {
            sendHeartbeat('away');
        } else {
            handleActivity();
            sendHeartbeat('online');
        }
    }, [sendHeartbeat, handleActivity]);

    // Handle before unload (logout)
    const handleBeforeUnload = useCallback(() => {
        if (user?._id && user?.token) {
            // Use sendBeacon for reliable logout on tab close
            // Must use Blob to set content-type to application/json for backend body parser
            const blob = new Blob([JSON.stringify({ userId: user._id, metadata: clientInfo })], { type: 'application/json' });
            const logoutUrl = resolveApiUrl('/presence/logout');
            if (logoutUrl?.startsWith('http')) {
                navigator.sendBeacon(logoutUrl, blob);
            }
        }
    }, [user, clientInfo]);

    useEffect(() => {
        if (!user?._id || !user?.token) return;

        // Wait for client info before logging in
        if (!clientInfo) return;

        PostCall(
            '/presence/login',
            { userId: user._id, metadata: clientInfo },
            user.token,
            PRESENCE_API_OPTIONS
        ).catch(() => {});

        // Start heartbeat interval
        sendHeartbeat('online');
        heartbeatIntervalRef.current = setInterval(() => {
            sendHeartbeat();
        }, HEARTBEAT_INTERVAL);

        // Set up event listeners
        document.addEventListener('visibilitychange', handleVisibilityChange);
        document.addEventListener('mousemove', handleActivity);
        document.addEventListener('keydown', handleActivity);
        document.addEventListener('click', handleActivity);
        window.addEventListener('beforeunload', handleBeforeUnload);

        // Initial idle timeout
        idleTimeoutRef.current = setTimeout(() => {
            setIsActive(false);
            sendHeartbeat('away');
        }, IDLE_TIMEOUT);

        // Cleanup
        return () => {
            if (heartbeatIntervalRef.current) {
                clearInterval(heartbeatIntervalRef.current);
            }
            if (idleTimeoutRef.current) {
                clearTimeout(idleTimeoutRef.current);
            }
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            document.removeEventListener('mousemove', handleActivity);
            document.removeEventListener('keydown', handleActivity);
            document.removeEventListener('click', handleActivity);
            window.removeEventListener('beforeunload', handleBeforeUnload);

            if (user?._id && user?.token) {
                PostCall(
                    '/presence/logout',
                    { userId: user._id, metadata: clientInfo },
                    user.token,
                    PRESENCE_API_OPTIONS
                ).catch(() => {});
            }
        };
    }, [user?._id, user?.token, clientInfo]);

    return { status, isActive, clientInfo };
}

export default usePresence;
