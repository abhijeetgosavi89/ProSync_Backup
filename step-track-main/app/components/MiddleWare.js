"use client";
import "handsontable/dist/handsontable.full.css";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useCallback, useRef } from "react";
import { useSelector, useDispatch } from "react-redux";
import { login, updateUser } from "../redux/userSlice";
import NavBar from "../super-admin/components/NavBar";
import SideBar from "../super-admin/components/SideBar";
import Login from "./Login";
import EnhancedLogin from "./EnhancedLogin";
import LandingPage from "./LandingPage";
import moment from "moment";
import { Spinner } from "@heroui/react";
import { PostCall, GetCall } from "../assets/apicall";
import ProSyncLanding from "./ProSyncLanding";
import toast, { Toaster } from "react-hot-toast";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import QuickActionMenu from "../super-admin/components/QuickActionMenu";
import AnimatedBackground from "./backgrounds/AnimatedBackground";
import { useTheme } from "./ThemeProvider";
import AIMascot from "@/components/AIMascot";
import { canUseAiAssistant } from "../utilities/permissions";
import OnboardingBanner from "./OnboardingBanner";
import PolicyBanner from "./PolicyBanner";
import { SurveyFocusDialog } from "./survey/SurveyFocus";


export default function MiddleWare({ children }) {
  const user = useSelector((state) => state.user.user);
  const dispatch = useDispatch();
  const router = useRouter();
  const pathname = usePathname();

  const { initializeNotifications } = usePushNotifications(user);

  // Theme context for animated background
  const { backgroundType, backgroundImage, backgroundIntensity, theme } = useTheme();

  // Component state
  const [pageState, setPageState] = useState("landingPage");
  const [isLoading, setIsLoading] = useState(true);
  const [isValidatingUser, setIsValidatingUser] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [handelSideBar, setHandelSideBar] = useState({
    css: "grid-cols-[15rem_auto]",
    value: true,
  });

  // Notification state
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  // ✅ Track if this is the initial load or a refresh
  const isInitialLoad = useRef(true);
  const previousNotificationIds = useRef(new Set());

  // ✅ Check if current path is root
  const isRootPath = pathname === "/";

  // ✅ Dark mode detection effect - only run on root path
  useEffect(() => {
    if (!isRootPath) return;

    const detectDarkMode = () => {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return true;
      }
      if (document.documentElement.classList.contains('dark')) {
        return true;
      }
      if (document.body.classList.contains('dark')) {
        return true;
      }
      return false;
    };

    setIsDarkMode(detectDarkMode());

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemThemeChange = (e) => {
      setIsDarkMode(e.matches);
    };

    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
          setIsDarkMode(detectDarkMode());
        }
      });
    });

    mediaQuery.addEventListener('change', handleSystemThemeChange);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    });
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['class']
    });

    return () => {
      mediaQuery.removeEventListener('change', handleSystemThemeChange);
      observer.disconnect();
    };
  }, [isRootPath]);

  // ✅ Function to show toast for new notifications
  const showNewNotificationToasts = useCallback((newNotifications) => {
    if (!newNotifications || newNotifications.length === 0) return;

    // Show individual toasts for new notifications (limit to 3 most recent)
    const toShow = newNotifications.slice(0, 3);

    toShow.forEach((notification, index) => {
      setTimeout(() => {
        toast.success(
          <div className="flex flex-col gap-1">
            <p className="font-semibold text-sm">{notification.title || "New Notification"}</p>
            <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">
              {notification.message || notification.description || "You have a new notification"}
            </p>
          </div>,
          {
            duration: 5000,
            icon: "🔔",
            position: "top-right",
          }
        );
      }, index * 300); // Stagger toasts by 300ms
    });

    // If there are more than 3, show a summary toast
    if (newNotifications.length > 3) {
      setTimeout(() => {
        toast(
          `+ ${newNotifications.length - 3} more notification${newNotifications.length - 3 > 1 ? 's' : ''}`,
          {
            duration: 4000,
            icon: "📬",
            position: "top-right",
          }
        );
      }, toShow.length * 300);
    }
  }, []);

  // ✅ Initialize notifications after user validation
  useEffect(() => {
    if (user?._id && user?.token) {
      // Initialize Web Push notifications
      initializeNotifications();

      // ✅ Proactively request browser notification permission
      if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "default") {
          console.log("🔔 Requesting browser notification permission...");
          Notification.requestPermission().then((permission) => {
            if (permission === "granted") {
              console.log("✅ Browser notifications enabled!");
              // Show a test notification
              new Notification("PROSync Notifications Enabled", {
                body: "You will now receive browser notifications.",
                icon: "/icon-192.png",
                tag: "permission-granted",
              });
            } else if (permission === "denied") {
              console.warn("❌ Browser notifications denied by user");
            }
          });
        } else if (Notification.permission === "granted") {
          console.log("✅ Browser notifications already enabled");
        } else {
          console.warn("❌ Browser notifications are blocked");
        }
      }
    }
  }, [user?._id, user?.token, initializeNotifications]);

  // ✅ Load notifications with new notification detection
  const loadNotifications = useCallback(async () => {
    if (!user?._id || !user?.token) return;

    setNotificationLoading(true);
    try {
      console.log('🔄 Loading notifications for user:', user._id);

      const res = await PostCall(`notification/${user._id}`, { limit: 50 }, user.token, { silent: true });

      console.log('📡 Notification API Response:', res);

      if (res.status === 200 && res.data) {
        const notificationList = res.data.notifications || [];
        const unreadCountNew = res.data.unreadCount ?? notificationList.filter(n => !n.read).length;

        console.log('✅ Loaded notifications:', {
          total: notificationList.length,
          unread: unreadCountNew,
          data: notificationList
        });

        // ✅ Detect new notifications (only on refresh, not initial load)
        if (!isInitialLoad.current && notificationList.length > 0) {
          // const newNotifications = notificationList.filter(
          //   notification => !previousNotificationIds.current.has(notification._id)
          // );

          // if (newNotifications.length > 0) {
          //   console.log('🆕 New notifications detected:', newNotifications.length);
          //   showNewNotificationToasts(newNotifications);
          // }
        }

        // ✅ Update the tracking set with current notification IDs
        previousNotificationIds.current = new Set(notificationList.map(n => n._id));

        // ✅ Mark that initial load is complete
        if (isInitialLoad.current) {
          isInitialLoad.current = false;
        }

        setNotifications(notificationList);
        setUnreadCount(unreadCountNew);
        setLastUpdated(new Date());
      } else if (res.status === 204) {
        console.log('📭 No notifications found');
        setNotifications([]);
        setUnreadCount(0);
        previousNotificationIds.current = new Set();
      } else {
        console.warn('⚠️ Unexpected response status:', res.status);
        setNotifications([]);
        setUnreadCount(0);
      }
    } catch (error) {
      console.log('❌ Error loading notifications:', error);
      setNotifications([]);
      setUnreadCount(0);
    } finally {
      setNotificationLoading(false);
    }
  }, [user?._id, user?.token, showNewNotificationToasts,]);

  // Update notification state functions
  const updateNotification = useCallback((notificationId, updates) => {
    setNotifications(prev =>
      prev.map(n => n._id === notificationId ? { ...n, ...updates } : n)
    );

    if (updates.read === true) {
      setUnreadCount(prev => Math.max(0, prev - 1));
    }
  }, []);

  const removeNotification = useCallback((notificationId) => {
    setNotifications(prev => {
      const notification = prev.find(n => n._id === notificationId);
      const filtered = prev.filter(n => n._id !== notificationId);

      if (notification && !notification.read) {
        setUnreadCount(prevCount => Math.max(0, prevCount - 1));
      }

      // ✅ Also remove from tracking set
      previousNotificationIds.current.delete(notificationId);

      return filtered;
    });
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnreadCount(0);
  }, []);

  const clearAllNotifications = useCallback(() => {
    setNotifications([]);
    setUnreadCount(0);
    previousNotificationIds.current = new Set();
  }, []);

  // Validate user session and permissions
  const validateUser = useCallback(async () => {
    console.log('🔍 Starting user validation...', { user: !!user, pathname });

    if (!user) {
      console.log('❌ No user found, stopping validation');
      setIsLoading(false);
      setIsInitializing(false);
      return;
    }

    setIsValidatingUser(true);

    try {
      const loginDate = moment(user.loginDate).format("YYYY-MM-DD");
      const currentDate = moment(new Date()).format("YYYY-MM-DD");

      if (loginDate !== currentDate) {
        console.log("🕒 Session expired - login date mismatch");
        dispatch(login({ user: null, isAuthenticated: false, checked: true }));
        setIsValidatingUser(false);
        setIsLoading(false);
        setIsInitializing(false);
        return;
      }

      console.log('✅ Session valid, handling routing...');

      await handleRoleBasedRouting();
      await loadNotifications();

      console.log('✅ User validation completed successfully');

    } catch (error) {
      console.log("❌ User validation error:", error);
      dispatch(login({ user: null, isAuthenticated: false, checked: true }));
    } finally {
      setIsValidatingUser(false);
      setIsLoading(false);
      setIsInitializing(false);
    }
  }, [user, pathname, dispatch, loadNotifications]);

  // Handle role-based routing
  const handleRoleBasedRouting = useCallback(async () => {
    if (!user) return;

    const isSuperAdminPath = pathname.startsWith("/super-admin");
    const isUserPath = pathname.startsWith("/user");
    const isPublicPath = pathname.startsWith("/public") || pathname === "/login";

    if (isPublicPath) return;

    console.log('🔄 Role-based routing:', {
      userRole: user.userRole?.toLowerCase(),
      pathname,
      isRootPath,
      isSuperAdminPath,
      isUserPath
    });

    switch (user.userRole?.toLowerCase()) {
      case "super":
      case "admin":
      case "super developer":
        if (isRootPath) {
          console.log('➡️ Redirecting admin to super-admin');
          router.push("/super-admin");
        } else if (isUserPath) {
          console.log("➡️ Admin accessing user path, redirecting to super-admin");
          router.push("/super-admin");
        }
        break;

      case "employee":
        if (isRootPath) {
          console.log('➡️ Redirecting employee to employee dashboard');
          router.push("/employee");
        } else if (
          isSuperAdminPath &&
          !pathname.startsWith("/super-admin/attendance") &&
          !(pathname.startsWith("/super-admin/inventory") && (user.inventoryScope || []).length > 0)
        ) {
          // Attendance admin pages are shared with HR Access members and approvers;
          // their data endpoints enforce access (rolesOrHr / approver checks).
          console.log("➡️ User accessing admin path, redirecting to employee");
          router.push("/employee");
        }
        break;

      default:
        console.warn("⚠️ Unknown user role:", user.userRole);
        if (isRootPath) {
          console.log('➡️ Unknown role, redirecting to employee (default)');
          router.push("/employee");
        }
        break;
    }
  }, [user, pathname, router, isRootPath]);

  // 360° Survey: manager flag (sidebar section) + pending count (sidebar label).
  const loadSurveyFlags = useCallback(() => {
    if (!user?.token) return;
    GetCall("survey/me/access", null, user.token, { silent: true, suppressErrorToast: true })
      .then((res) => {
        if (res?.data?.success) dispatch(updateUser({ isSurveyManager: !!res.data.isManager, surveyPending: res.data.pending || 0 }));
      })
      .catch((err) => {
        // Don't hide the 360° menu from the Super Developer just because this call failed (e.g. backend not restarted yet).
        console.warn("[survey] access check failed", err?.response?.status || err?.message);
        if (String(user?.userRole || "").toLowerCase() === "super developer") dispatch(updateUser({ isSurveyManager: true }));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.token]);
  useEffect(() => {
    window.addEventListener("survey:changed", loadSurveyFlags);
    return () => window.removeEventListener("survey:changed", loadSurveyFlags);
  }, [loadSurveyFlags]);

  // HR flags (onboarding gate, HR menu). Sessions that logged in before these
  // flags existed get them here; also picks up an HR-access change without re-login.
  useEffect(() => {
    if (!user?.token) return;
    GetCall("hr/me/access", null, user.token, { silent: true })
      .then((res) => {
        const d = res?.data;
        if (d?.success) {
          dispatch(updateUser({
            isHrAccess: d.isHrAccess,
            onboardingRequired: d.onboardingRequired,
            onboardingPending: d.onboardingPending,
            onboardingStatus: d.onboardingStatus,
            onboardingDeadline: d.onboardingDeadline,
            onboardingProgress: d.onboardingProgress,
          }));
        }
      })
      .catch(() => { });
    GetCall("inventory/my/access", null, user.token, { silent: true })
      .then((res) => {
        if (res?.data?.success) dispatch(updateUser({ inventoryScope: res.data.scope || [] }));
      })
      .catch(() => { });
    loadSurveyFlags();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.token]);

  // Onboarding wizard is required until submitted — everything else redirects there.
  useEffect(() => {
    if (!user?.token) return;
    const onOnboarding = pathname?.startsWith("/onboarding");
    if (user.onboardingRequired && !onOnboarding && !isRootPath) {
      router.replace("/onboarding");
    }
  }, [user?.token, user?.onboardingRequired, pathname, isRootPath, router]);

  // Refresh notifications periodically
  useEffect(() => {
    if (!user?._id) return;

    loadNotifications();

    const intervalId = setInterval(() => {
      loadNotifications();
    }, 90000); // 90 seconds

    return () => clearInterval(intervalId);
  }, [loadNotifications]);

  // Main validation effect
  useEffect(() => {
    console.log('🎯 Main validation effect triggered');
    validateUser();
  }, [validateUser]);

  // Handle page state changes
  useEffect(() => {
    console.log('📊 State changes:', { pageState, user: !!user, isLoading, isInitializing });

    if (pageState === "") {
      setIsLoading(false);
      setIsInitializing(false);
    }
  }, [pageState]);

  // ✅ Enhanced Loading Component with Dark Mode Support
  const LoadingScreen = ({ message = "Loading...", submessage = "Please wait while we set up your workspace" }) => (
    <div className={`flex items-center justify-center min-h-screen relative overflow-hidden transition-colors duration-500 ${isDarkMode
      ? 'bg-gradient-to-br from-gray-900 via-gray-800 to-slate-900'
      : 'bg-gradient-to-br from-blue-50 via-purple-50 to-indigo-50'
      }`}>
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {[...Array(12)].map((_, i) => (
          <div
            key={i}
            className="absolute animate-bounce"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 3}s`,
              animationDuration: `${3 + Math.random() * 2}s`
            }}
          >
            <div className={`w-2 h-2 rounded-full ${isDarkMode
              ? 'bg-blue-400 opacity-20'
              : 'bg-blue-400 opacity-20'
              }`}></div>
          </div>
        ))}
      </div>

      <div className="text-center relative z-10 max-w-md mx-auto px-4">
        <div className={`w-20 h-20 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center mb-6 shadow-2xl mx-auto relative transition-all duration-500 ${isDarkMode
          ? 'shadow-blue-500/20'
          : 'shadow-blue-500/30'
          }`}>
          <span className="text-white font-bold text-2xl">P</span>
          <div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl animate-ping opacity-20"></div>
        </div>

        <div className="mb-6">
          <Spinner
            size="lg"
            color={isDarkMode ? "secondary" : "primary"}
            classNames={{
              wrapper: "w-16 h-16",
              circle1: "border-4",
              circle2: "border-4"
            }}
          />
        </div>

        <h2 className={`text-2xl font-bold mb-3 animate-pulse transition-colors duration-500 ${isDarkMode
          ? 'text-gray-100'
          : 'text-gray-700'
          }`}>
          {message}
        </h2>
        <p className={`text-base leading-relaxed transition-colors duration-500 ${isDarkMode
          ? 'text-gray-300'
          : 'text-gray-500'
          }`}>
          {submessage}
        </p>

        <div className="mt-6 space-y-2">
          <div className="flex justify-center space-x-2">
            <div className={`w-2 h-2 rounded-full animate-bounce ${isDarkMode
              ? 'bg-blue-400'
              : 'bg-blue-500'
              }`} style={{ animationDelay: '0s' }}></div>
            <div className={`w-2 h-2 rounded-full animate-bounce ${isDarkMode
              ? 'bg-purple-400'
              : 'bg-purple-500'
              }`} style={{ animationDelay: '0.2s' }}></div>
            <div className={`w-2 h-2 rounded-full animate-bounce ${isDarkMode
              ? 'bg-indigo-400'
              : 'bg-indigo-500'
              }`} style={{ animationDelay: '0.4s' }}></div>
          </div>
        </div>

        {isDarkMode && (
          <div className="mt-4">
            <div className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-gray-800 text-gray-300 border border-gray-700">
              🌙 Dark Mode Active
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (isRootPath && (isInitializing || isLoading || isValidatingUser)) {
    let message = "Loading...";
    let submessage = "Please wait while we set up your workspace";

    if (isValidatingUser) {
      message = "Validating Session...";
      submessage = "Checking your credentials and permissions";
    } else if (isInitializing) {
      message = "Initializing Pro Sync...";
      submessage = "Setting up your personalized experience";
    }

    return <LoadingScreen message={message} submessage={submessage} />;
  }

  if (pageState === "landingPage" && !user) {
    return <LandingPage setPageState={setPageState} />;
  }

  if (pageState === "login" || !user) {
    // Use Enhanced Login with modern glass morphism design
    const useEnhancedLogin = true; // Toggle for A/B testing or preference

    return useEnhancedLogin
      ? <EnhancedLogin setPageState={setPageState} />
      : <Login setPageState={setPageState} />;
  }

  const navbarData = {
    notifications,
    unreadCount,
    loading: notificationLoading,
    userProfile: user,
    lastUpdated,
    updateNotification,
    removeNotification,
    markAllAsRead,
    clearAllNotifications
  };

  // Onboarding wizard is full-screen: no sidebar, navbar or floating widgets.
  if (pathname?.startsWith("/onboarding")) {
    return <main className="min-h-screen bg-background text-foreground">{children}</main>;
  }

  // Signed-in user on "/" for a moment while the redirect to their dashboard runs — normal, not an error.
  if (isRootPath) {
    return <LoadingScreen message="Redirecting..." submessage="Taking you to your dashboard" />;
  }

  return (
    <main className="min-h-screen relative overflow-hidden">
      {/* ✅ Animated Background - z-0 layer */}
      <AnimatedBackground
        type={backgroundType || "gradient"}
        imageUrl={backgroundImage}
        intensity={backgroundIntensity || "medium"}
      />

      {/* ✅ Add Toaster component */}
      <Toaster
        position="top-right"
        reverseOrder={false}
        toastOptions={{
          // Default options
          className: '',
          duration: 5000,
          style: {
            background: isDarkMode ? '#1f2937' : '#fff',
            color: isDarkMode ? '#f3f4f6' : '#111',
            borderRadius: '0.5rem',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
          },
          // Success
          success: {
            iconTheme: {
              primary: '#10b981',
              secondary: '#fff',
            },
          },
          // Error
          error: {
            iconTheme: {
              primary: '#ef4444',
              secondary: '#fff',
            },
          },
        }}
      />

      <div className={`h-screen grid transition-all duration-300 relative z-10 ${handelSideBar.css}`}>
        {handelSideBar.value && (
          <div className="border-r border-gray-200/50 dark:border-slate-700/30 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md">
            <SideBar setHandelSideBar={setHandelSideBar} />
          </div>
        )}

        <div className="flex flex-col overflow-hidden">
          <NavBar
            setHandelSideBar={setHandelSideBar}
            navbarData={navbarData}
            refreshNavbarData={loadNotifications}
          />

          <div className={`flex-1 ${pathname?.includes("taskSchedule") ? "overflow-hidden flex flex-col min-h-0 p-1" : "overflow-auto px-4 py-2"}`}>
            <div className={`max-w-full mx-auto w-full ${pathname?.includes("taskSchedule") ? "h-full flex-1 flex flex-col min-h-0" : ""}`}>
              <OnboardingBanner />
              <PolicyBanner />
              <SurveyFocusDialog />
              {children}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Action Menu - Floating FAB */}
      <QuickActionMenu />

      {/* AI Mascot — Super admins only.
          The assistant can read across employees, worklogs, attendance and
          leave, so its audience is narrower than the admin area generally.
          This keeps it from mounting (and from polling /ai/*) for other roles;
          the real enforcement is requireSuperRole on the backend routes. */}
      {canUseAiAssistant(user) && <AIMascot />}
    </main>
  );
}
