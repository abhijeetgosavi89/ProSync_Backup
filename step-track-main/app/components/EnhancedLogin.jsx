"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import moment from "moment";
import { sha256 } from "js-sha256";
import CryptoJS from "crypto-js";
import {
  Input,
  Button,
  Checkbox,
  DatePicker,
  InputOtp,
  Link,
  Select,
  SelectItem,
  Card,
  CardBody,
  CardHeader,
  Divider,
  Progress,
  Avatar,
  Tooltip,
} from "@heroui/react";
import {
  MdArrowBack,
  MdLockOutline,
  MdEmail,
  MdPerson,
  MdBusiness,
  MdWork,
  MdCalendarToday,
  MdShield,
  MdVerifiedUser,
  MdSecurity,
} from "react-icons/md";
import { IoMdArrowRoundBack } from "react-icons/io";
import {
  FiEye,
  FiEyeOff,
  FiMail,
  FiLock,
  FiUser,
  FiCheck,
  FiShield,
  FiUsers,
  FiZap,
} from "react-icons/fi";
import { PostCall } from "../assets/apicall";
import { login, logout } from "../redux/userSlice";
import { capitalizeFirstLetter } from "../super-admin/employee/components/AddEmployeModal";
import { heroUiDateFormatter } from "../utilities/globalFunctions";
import { IoFingerPrint, IoSparkles } from "react-icons/io5";

// Constants
const VIEWS = {
  LOGIN: "LOGIN",
  FORGOT_PASSWORD: "FORGOT_PASSWORD",
  CREATE_ACCOUNT: "CREATE_ACCOUNT",
};

const OTP_STAGES = {
  EMAIL: "EMAIL",
  OTP: "OTP",
  NEW_PASSWORD: "NEW_PASSWORD",
};

const DEPARTMENT_OPTIONS = [
  { label: "HR", key: "HR" },
  { label: "IT", key: "IT" },
  { label: "Finance", key: "Finance" },
  { label: "Admin", key: "Admin" },
  { label: "Marketing", key: "Marketing" },
  { label: "Super Admin", key: "Super Admin" },
  { label: "Design", key: "Design" },
];

const DESIGNATION_OPTIONS = [
  { label: "Manager", key: "Manager" },
  { label: "Asst. Manager", key: "Asst. Manager" },
  { label: "Team leader", key: "Team leader" },
  { label: "Asst. Team Leader", key: "Asst. Team Leader" },
  { label: "Senior Design Engineer", key: "Senior Design Engineer" },
  { label: "Design Engineer", key: "Design Engineer" },
  { label: "Junior Design Engineer", key: "Junior Design Engineer" },
  { label: "Trainee Design Engineer", key: "Trainee Design Engineer" },
  { label: "Intern Trainee Design Engineer", key: "Intern Trainee Design Engineer" },
  { label: "Intern", key: "Intern" },
];

// Encryption utilities
const ENCRYPTION_KEY = "ProSync_Remember_Key_2025";
const REMEMBER_ME_KEY = "prosync_remember_me";

const encryptData = (text) => {
  try {
    return CryptoJS.AES.encrypt(text, ENCRYPTION_KEY).toString();
  } catch {
    return null;
  }
};

const decryptData = (encryptedText) => {
  try {
    const bytes = CryptoJS.AES.decrypt(encryptedText, ENCRYPTION_KEY);
    return bytes.toString(CryptoJS.enc.Utf8);
  } catch {
    return null;
  }
};

const saveRememberMe = (email, password) => {
  try {
    const data = {
      email,
      password,
      timestamp: Date.now(),
      expiry: Date.now() + 30 * 24 * 60 * 60 * 1000,
    };
    const encrypted = encryptData(JSON.stringify(data));
    if (encrypted) {
      localStorage.setItem(REMEMBER_ME_KEY, encrypted);
    }
  } catch {
    console.log("Error saving remember me data");
  }
};

const getRememberMe = () => {
  try {
    const encrypted = localStorage.getItem(REMEMBER_ME_KEY);
    if (!encrypted) return null;
    const decrypted = decryptData(encrypted);
    if (!decrypted) return null;
    const data = JSON.parse(decrypted);
    if (Date.now() > data.expiry) {
      localStorage.removeItem(REMEMBER_ME_KEY);
      return null;
    }
    return data;
  } catch {
    localStorage.removeItem(REMEMBER_ME_KEY);
    return null;
  }
};

const clearRememberMe = () => {
  localStorage.removeItem(REMEMBER_ME_KEY);
};

// Animated Background Component
function AnimatedBackground() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {/* Gradient Mesh */}
      <div className="absolute inset-0 bg-gradient-to-br from-violet-600/30 via-purple-500/20 to-blue-600/30 animate-gradient" />

      {/* Animated Orbs */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-purple-500/30 rounded-full blur-3xl animate-pulse-slow" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/30 rounded-full blur-3xl animate-pulse-slow" style={{ animationDelay: "1s" }} />
      <div className="absolute top-1/2 left-1/2 w-64 h-64 bg-pink-500/20 rounded-full blur-3xl animate-float" />

      {/* Grid Pattern */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px),
                           linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
          backgroundSize: "60px 60px"
        }}
      />

      {/* Floating Particles */}
      {[...Array(20)].map((_, i) => (
        <div
          key={i}
          className="absolute w-2 h-2 rounded-full animate-float"
          style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            animationDelay: `${Math.random() * 5}s`,
            animationDuration: `${5 + Math.random() * 10}s`,
            backgroundColor: ["#8B5CF6", "#3B82F6", "#EC4899", "#10B981"][Math.floor(Math.random() * 4)],
            opacity: 0.3 + Math.random() * 0.3,
          }}
        />
      ))}
    </div>
  );
}

// Security Badge Component
function SecurityBadge({ icon: Icon, text }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 text-white/80 text-xs">
      <Icon className="w-3.5 h-3.5" />
      <span>{text}</span>
    </div>
  );
}

// Stats Component
function StatItem({ value, label }) {
  return (
    <div className="text-center">
      <div className="text-2xl font-bold text-white">{value}</div>
      <div className="text-xs text-white/60">{label}</div>
    </div>
  );
}

export default function EnhancedLogin({ setPageState }) {
  const router = useRouter();
  const dispatch = useDispatch();
  const canvasRef = useRef(null);

  // State management
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [currentView, setCurrentView] = useState(VIEWS.LOGIN);
  const [otpStage, setOtpStage] = useState(OTP_STAGES.EMAIL);
  const [dob, setDob] = useState(null);
  const [dateOfBirth, setDateOfBirth] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [otp, setOtp] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [userDetails, setUserDetails] = useState({
    email: "",
    password: "",
    firstName: "",
    middleName: "",
    lastName: "",
    department: "",
    role: "employee",
    gender: "",
    designation: "",
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  // Auto-login with Remember Me
  useEffect(() => {
    const checkRememberMe = async () => {
      const rememberedData = getRememberMe();
      if (rememberedData?.email && rememberedData?.password) {
        setUserDetails((prev) => ({
          ...prev,
          email: rememberedData.email,
          password: rememberedData.password,
        }));
        setRememberMe(true);
        setTimeout(() => {
          handleAutoLogin(rememberedData.email, rememberedData.password);
        }, 1000);
      }
    };
    checkRememberMe();
  }, []);

  const togglePasswordVisibility = () => setIsPasswordVisible(!isPasswordVisible);

  const handleInputChange = (field, value) => {
    setUserDetails((prev) => ({ ...prev, [field]: value }));
    if (errorMessage) setErrorMessage("");
  };

  const handleGenderSelect = (gender) => {
    setUserDetails((prev) => ({ ...prev, gender }));
  };

  const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const validatePassword = (password) => password.length >= 8;

  const handleAutoLogin = async (email, password) => {
    try {
      setIsLoading(true);
      const payload = { password: sha256(password), email };
      const response = await PostCall("login", payload);

      if (response?.status === 200) {
        dispatch(logout());
        localStorage.clear();
        if (rememberMe) saveRememberMe(email, password);

        const { user, token } = response.data.data;
        const userData = { token, ...user, loginDate: moment(new Date()).format("YYYY-MM-DD") };

        // ✅ Set theme from user profile, default to "system"
        if (user.themePreference) {
          localStorage.setItem("prosync-theme", user.themePreference);
        } else {
          localStorage.setItem("prosync-theme", "system");
        }
        window.dispatchEvent(new Event("storage"));

        setPageState("");
        dispatch(login(userData));

        if (user?.userRole === "Super" || String(user?.userRole).toLowerCase() === "admin" || user?.userRole === "Super Developer") {
          router.push("/super-admin");
        } else if (String(user?.userRole).toLowerCase() === "employee") {
          router.push("/employee");
        }
      } else {
        clearRememberMe();
        setRememberMe(false);
      }
    } catch {
      clearRememberMe();
      setRememberMe(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");

      if (!validateEmail(userDetails.email)) {
        setErrorMessage("Please enter a valid email address");
        setIsLoading(false);
        return;
      }

      if (!validatePassword(userDetails.password)) {
        setErrorMessage("Password must be at least 8 characters");
        setIsLoading(false);
        return;
      }

      const payload = { password: sha256(userDetails.password), email: userDetails.email };
      const response = await PostCall("login", payload);

      if (response === undefined) {
        setErrorMessage("Login failed. Please try again.");
        setIsLoading(false);
        return;
      }

      if (response.status === 200) {
        if (rememberMe) {
          saveRememberMe(userDetails.email, userDetails.password);
        } else {
          clearRememberMe();
        }

        dispatch(logout());
        localStorage.clear();
        if (rememberMe) saveRememberMe(userDetails.email, userDetails.password);

        const { user, token } = response.data.data;
        const userData = { token, ...user, loginDate: moment(new Date()).format("YYYY-MM-DD") };

        // ✅ Set theme from user profile, default to "system"
        if (user.themePreference) {
          localStorage.setItem("prosync-theme", user.themePreference);
        } else {
          // Ensure "system" is default if not set
          localStorage.setItem("prosync-theme", "system");
        }

        // Force update event for ThemeProvider
        window.dispatchEvent(new Event("storage"));

        setPageState("");
        dispatch(login(userData));

        if (user?.userRole === "Super" || String(user?.userRole).toLowerCase() === "admin" || user?.userRole === "Super Developer") {
          router.push("/super-admin");
        } else if (String(user?.userRole).toLowerCase() === "employee") {
          router.push("/employee");
        }
      }
    } catch (error) {
      if (error?.status === 429) {
        setErrorMessage("Too many login attempts. Please try again later.");
      } else {
        setErrorMessage(error.response?.data?.message || "Login failed. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateAccount = async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");

      if (!userDetails.firstName || !userDetails.lastName || !userDetails.email || !userDetails.password || !userDetails.department || !userDetails.role || !userDetails.gender || !dob) {
        setErrorMessage("Please fill in all required fields");
        setIsLoading(false);
        return;
      }

      if (!validateEmail(userDetails.email)) {
        setErrorMessage("Please enter a valid email address");
        setIsLoading(false);
        return;
      }

      if (!validatePassword(userDetails.password)) {
        setErrorMessage("Password must be at least 8 characters");
        setIsLoading(false);
        return;
      }

      const payload = {
        firstName: capitalizeFirstLetter(userDetails.firstName),
        lastName: capitalizeFirstLetter(userDetails.lastName),
        middleName: capitalizeFirstLetter(userDetails.middleName || ""),
        email: userDetails.email,
        password: sha256(userDetails.password),
        department: userDetails.department,
        userRole: userDetails.role,
        gender: userDetails.gender,
        dateOfJoining: heroUiDateFormatter(dob, "save"),
        dateOfBirth: dateOfBirth ? heroUiDateFormatter(dateOfBirth, "save") : undefined,
        designation: userDetails.designation || "",
      };

      const response = await PostCall("user/register", payload);

      if (response.status === 201) {
        setCurrentView(VIEWS.LOGIN);
        setUserDetails({
          email: "",
          password: "",
          firstName: "",
          middleName: "",
          lastName: "",
          department: "",
          role: "",
          gender: "",
          designation: "",
        });
        setDob(null);
        setDateOfBirth(null);
      }
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "Registration failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendOtp = async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");

      if (!validateEmail(userDetails.email)) {
        setErrorMessage("Please enter a valid email address");
        setIsLoading(false);
        return;
      }

      const response = await PostCall("send-otp", { email: userDetails.email });
      if (response.status === 200) setOtpStage(OTP_STAGES.OTP);
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "Email sending failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");

      if (!otp || otp.length !== 6 || !/^\d+$/.test(otp)) {
        setErrorMessage("Please enter a valid 6-digit OTP");
        setIsLoading(false);
        return;
      }

      const response = await PostCall("verify-otp", { email: userDetails.email, otp: Number(otp) });
      if (response.status === 200) setOtpStage(OTP_STAGES.NEW_PASSWORD);
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "OTP verification failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");

      if (!userDetails.password || !confirmPassword) {
        setErrorMessage("Please fill in all password fields");
        setIsLoading(false);
        return;
      }

      if (userDetails.password !== confirmPassword) {
        setErrorMessage("Passwords do not match");
        setIsLoading(false);
        return;
      }

      const response = await PostCall("change-password", {
        email: userDetails.email,
        password: sha256(userDetails.password),
        otp: Number(otp),
      });

      if (response.status === 200) {
        setCurrentView(VIEWS.LOGIN);
        setOtpStage(OTP_STAGES.EMAIL);
        setOtp("");
        setConfirmPassword("");
      }
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "Password change failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoginSubmit = (e) => {
    e.preventDefault();
    if (!isLoading) handleLogin();
  };

  const handleForgotSubmit = (e) => {
    e.preventDefault();
    if (isLoading) return;
    if (otpStage === OTP_STAGES.EMAIL) handleSendOtp();
    else if (otpStage === OTP_STAGES.OTP) handleVerifyOtp();
    else if (otpStage === OTP_STAGES.NEW_PASSWORD) handlePasswordReset();
  };

  // Login View
  const renderLoginView = () => (
    <div className="w-full max-w-md relative">
      <div className="relative backdrop-blur-xl bg-white/10 border border-white/20 rounded-3xl shadow-2xl overflow-hidden transition-all duration-300">
        <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-white/20 via-transparent to-white/5 pointer-events-none" />

        <div className="relative p-8 sm:p-10">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 shadow-lg shadow-purple-500/30 mb-4 transition-transform hover:scale-105">
              <IoSparkles className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-3xl font-black text-white mb-2 tracking-tight">
              PRO<span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-purple-400">SYNC</span>
            </h1>
            <p className="text-white/60 text-sm">Sign in to continue to your workspace</p>
          </div>

          {errorMessage && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-500/20 border border-red-500/30 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]">
              <div className="flex items-center text-red-200 text-sm">
                <MdShield className="w-4 h-4 mr-2 flex-shrink-0" />
                {errorMessage}
              </div>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-5">
            <Input
              value={userDetails.email}
              onChange={(e) => handleInputChange("email", e.target.value)}
              placeholder="Email address"
              type="email"
              autoComplete="email"
              autoFocus
              size="lg"
              variant="bordered"
              classNames={{
                input: "text-white placeholder:text-white/40",
                inputWrapper: "bg-white/5 border-white/20 hover:border-white/40 focus-within:border-violet-500 h-12 transition-colors",
              }}
              startContent={<FiMail className="text-violet-400" />}
            />

            <Input
              value={userDetails.password}
              onChange={(e) => handleInputChange("password", e.target.value)}
              placeholder="Password"
              type={isPasswordVisible ? "text" : "password"}
              autoComplete="current-password"
              size="lg"
              variant="bordered"
              classNames={{
                input: "text-white placeholder:text-white/40",
                inputWrapper: "bg-white/5 border-white/20 hover:border-white/40 focus-within:border-violet-500 h-12 transition-colors",
              }}
              startContent={<FiLock className="text-purple-400" />}
              endContent={
                <button type="button" onClick={togglePasswordVisibility} className="focus:outline-none" tabIndex={-1}>
                  {isPasswordVisible ? (
                    <FiEyeOff className="text-white/50 hover:text-white/80 transition-colors" />
                  ) : (
                    <FiEye className="text-white/50 hover:text-white/80 transition-colors" />
                  )}
                </button>
              }
            />

            <div className="flex justify-between items-center text-sm">
              <Checkbox
                size="sm"
                isSelected={rememberMe}
                onValueChange={setRememberMe}
                classNames={{
                  wrapper: "before:border-white/40 after:bg-violet-500",
                  label: "text-white/70",
                }}
              >
                <span className="text-white/70">Remember me</span>
              </Checkbox>
              <Link
                className="cursor-pointer font-medium text-violet-400 hover:text-violet-300 transition-colors"
                onPress={() => setCurrentView(VIEWS.FORGOT_PASSWORD)}
              >
                Forgot password?
              </Link>
            </div>

            <Button
              type="submit"
              size="lg"
              isLoading={isLoading}
              fullWidth
              className="h-12 font-bold bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white shadow-lg shadow-purple-500/30 transition-all active:scale-[0.98]"
            >
              {isLoading ? "Signing In..." : "Sign In"}
            </Button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/10"></div>
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-4 text-white/40 bg-transparent">OR</span>
            </div>
          </div>

          <div className="text-center space-y-3">
            <p className="text-white/50 text-sm">
              Don't have an account?{" "}
              <Link
                className="cursor-pointer font-semibold text-violet-400 hover:text-violet-300 transition-colors"
                onPress={() => setCurrentView(VIEWS.CREATE_ACCOUNT)}
              >
                Create one now
              </Link>
            </p>

            <Button
              variant="light"
              size="sm"
              onPress={() => setPageState("landingPage")}
              startContent={<MdArrowBack />}
              className="text-white/60 hover:text-white transition-colors"
            >
              Back to Home
            </Button>
          </div>
        </div>
      </div>

      <div className="flex justify-center gap-3 mt-6 flex-wrap">
        <SecurityBadge icon={MdVerifiedUser} text="256-bit SSL" />
        <SecurityBadge icon={MdSecurity} text="Secure Login" />
        <SecurityBadge icon={FiShield} text="Protected" />
      </div>
    </div>
  );

  // Forgot Password View
  const renderForgotPasswordView = () => (
    <div className="w-full max-w-md">
      <div className="relative backdrop-blur-xl bg-white/10 border border-white/20 rounded-3xl shadow-2xl overflow-hidden">
        <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-white/20 via-transparent to-white/5 pointer-events-none" />

        <div className="relative p-8">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-orange-500 to-red-500 shadow-lg shadow-orange-500/30 mb-4">
              <IoFingerPrint className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">Reset Password</h2>
            <p className="text-white/60 text-sm">Enter your email to receive a reset code</p>
          </div>

          {errorMessage && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/20 border border-red-500/30">
              <div className="text-red-200 text-sm">{errorMessage}</div>
            </div>
          )}

          <form onSubmit={handleForgotSubmit} className="space-y-4">
            {otpStage === OTP_STAGES.EMAIL && (
              <>
                <Input
                  value={userDetails.email}
                  onChange={(e) => handleInputChange("email", e.target.value)}
                  placeholder="Enter your email"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  size="lg"
                  variant="bordered"
                  classNames={{
                    input: "text-white placeholder:text-white/40",
                    inputWrapper: "bg-white/5 border-white/20 hover:border-white/40 focus-within:border-orange-500 h-12 transition-colors",
                  }}
                  startContent={<FiMail className="text-orange-400" />}
                />
                <Button
                  type="submit"
                  size="lg"
                  isLoading={isLoading}
                  fullWidth
                  className="h-12 font-bold bg-gradient-to-r from-orange-500 to-red-500 text-white transition-all active:scale-[0.98]"
                >
                  Send Reset Code
                </Button>
              </>
            )}

            {otpStage === OTP_STAGES.OTP && (
              <>
                <div className="text-center mb-4">
                  <p className="text-white/80 font-medium mb-1">Enter Verification Code</p>
                  <p className="text-white/50 text-xs">Check your email for the 6-digit code</p>
                </div>
                <div className="flex justify-center">
                  <InputOtp
                    length={6}
                    size="lg"
                    onChange={(e) => setOtp(e?.target?.value)}
                    classNames={{
                      input: "h-12 w-10 text-lg font-bold bg-white/10 border-white/20 text-white",
                    }}
                  />
                </div>
                <Button
                  type="submit"
                  isDisabled={!otp || otp.length !== 6}
                  size="lg"
                  isLoading={isLoading}
                  fullWidth
                  className="h-12 font-bold bg-gradient-to-r from-green-500 to-emerald-500 text-white transition-all active:scale-[0.98]"
                >
                  Verify Code
                </Button>
              </>
            )}

            {otpStage === OTP_STAGES.NEW_PASSWORD && (
              <>
                <Input
                  value={userDetails.password}
                  onChange={(e) => handleInputChange("password", e.target.value)}
                  placeholder="New password"
                  type={isPasswordVisible ? "text" : "password"}
                  autoComplete="new-password"
                  size="lg"
                  variant="bordered"
                  classNames={{
                    input: "text-white placeholder:text-white/40",
                    inputWrapper: "bg-white/5 border-white/20 hover:border-white/40 focus-within:border-purple-500 h-12 transition-colors",
                  }}
                  startContent={<FiLock className="text-purple-400" />}
                  endContent={
                    <button type="button" onClick={togglePasswordVisibility} tabIndex={-1}>
                      {isPasswordVisible ? <FiEyeOff className="text-white/50" /> : <FiEye className="text-white/50" />}
                    </button>
                  }
                />
                <Input
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                  type="password"
                  autoComplete="new-password"
                  size="lg"
                  variant="bordered"
                  classNames={{
                    input: "text-white placeholder:text-white/40",
                    inputWrapper: "bg-white/5 border-white/20 hover:border-white/40 focus-within:border-green-500 h-12 transition-colors",
                  }}
                  startContent={<FiLock className="text-green-400" />}
                />
                <Button
                  type="submit"
                  isDisabled={!userDetails.password || !confirmPassword}
                  size="lg"
                  isLoading={isLoading}
                  fullWidth
                  className="h-12 font-bold bg-gradient-to-r from-green-500 to-emerald-500 text-white transition-all active:scale-[0.98]"
                >
                  Update Password
                </Button>
              </>
            )}

            <Button
              variant="light"
              size="sm"
              onPress={() => {
                setCurrentView(VIEWS.LOGIN);
                setOtpStage(OTP_STAGES.EMAIL);
              }}
              startContent={<IoMdArrowRoundBack />}
              className="w-full text-white/60 hover:text-white transition-colors"
            >
              Back to Sign In
            </Button>
          </form>
        </div>
      </div>
    </div>
  );

  // Create Account View
  const renderCreateAccountView = () => (
    <div className="w-full max-w-2xl">
      <div className="relative backdrop-blur-xl bg-white/10 border border-white/20 rounded-3xl shadow-2xl overflow-hidden">
        <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-white/20 via-transparent to-white/5 pointer-events-none" />

        <div className="relative p-8">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-green-500 to-teal-500 shadow-lg shadow-green-500/30 mb-3">
              <FiUser className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white mb-1">Join PROSync</h1>
            <p className="text-white/60 text-sm">Create your account and boost productivity</p>
          </div>

          {errorMessage && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/20 border border-red-500/30">
              <div className="text-red-200 text-sm">{errorMessage}</div>
            </div>
          )}

          <Progress value={85} color="success" className="mb-4 h-1" />

          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Input
                label="First Name"
                value={userDetails.firstName}
                onChange={(e) => handleInputChange("firstName", e.target.value)}
                placeholder="John"
                size="sm"
                variant="bordered"
                labelPlacement="outside"
                isRequired
                classNames={{
                  input: "text-white",
                  inputWrapper: "bg-white/5 border-white/20 h-10",
                  label: "text-white/70",
                }}
              />
              <Input
                label="Middle Name"
                value={userDetails.middleName}
                onChange={(e) => handleInputChange("middleName", e.target.value)}
                placeholder="William"
                size="sm"
                variant="bordered"
                labelPlacement="outside"
                classNames={{
                  input: "text-white",
                  inputWrapper: "bg-white/5 border-white/20 h-10",
                  label: "text-white/70",
                }}
              />
              <Input
                label="Last Name"
                value={userDetails.lastName}
                onChange={(e) => handleInputChange("lastName", e.target.value)}
                placeholder="Doe"
                size="sm"
                variant="bordered"
                labelPlacement="outside"
                isRequired
                classNames={{
                  input: "text-white",
                  inputWrapper: "bg-white/5 border-white/20 h-10",
                  label: "text-white/70",
                }}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input
                label="Email"
                value={userDetails.email}
                onChange={(e) => handleInputChange("email", e.target.value)}
                placeholder="john@company.com"
                type="email"
                size="sm"
                variant="bordered"
                labelPlacement="outside"
                isRequired
                classNames={{
                  input: "text-white",
                  inputWrapper: "bg-white/5 border-white/20 h-10",
                  label: "text-white/70",
                }}
              />
              <Input
                label="Password"
                value={userDetails.password}
                onChange={(e) => handleInputChange("password", e.target.value)}
                placeholder="Create strong password"
                type={isPasswordVisible ? "text" : "password"}
                size="sm"
                variant="bordered"
                labelPlacement="outside"
                isRequired
                classNames={{
                  input: "text-white",
                  inputWrapper: "bg-white/5 border-white/20 h-10",
                  label: "text-white/70",
                }}
                endContent={
                  <button onClick={togglePasswordVisibility}>
                    {isPasswordVisible ? <FiEyeOff className="text-white/50" /> : <FiEye className="text-white/50" />}
                  </button>
                }
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Select
                label="Department"
                labelPlacement="outside"
                placeholder="Select department"
                size="sm"
                variant="bordered"
                selectedKeys={userDetails.department ? [userDetails.department] : []}
                onChange={(e) => handleInputChange("department", e.target.value)}
                isRequired
                classNames={{
                  trigger: "bg-white/5 border-white/20 h-10",
                  label: "text-white/70",
                  value: "text-white",
                }}
              >
                {DEPARTMENT_OPTIONS.map((item) => (
                  <SelectItem key={item.key}>{item.label}</SelectItem>
                ))}
              </Select>
              <Select
                label="Designation"
                labelPlacement="outside"
                placeholder="Select role"
                size="sm"
                variant="bordered"
                selectedKeys={userDetails.designation ? [userDetails.designation] : []}
                onChange={(e) => handleInputChange("designation", e.target.value)}
                isRequired
                classNames={{
                  trigger: "bg-white/5 border-white/20 h-10",
                  label: "text-white/70",
                  value: "text-white",
                }}
              >
                {DESIGNATION_OPTIONS.map((item) => (
                  <SelectItem key={item.key}>{item.label}</SelectItem>
                ))}
              </Select>
            </div>

            <DatePicker
              labelPlacement="outside"
              label="Date of Joining"
              onChange={setDob}
              size="sm"
              variant="bordered"
              value={dob}
              isRequired
              classNames={{
                inputWrapper: "bg-white/5 border-white/20 h-10",
                label: "text-white/70",
              }}
            />

            <DatePicker
              labelPlacement="outside"
              label="Date of Birth (Birthday)"
              onChange={setDateOfBirth}
              size="sm"
              variant="bordered"
              value={dateOfBirth}
              showMonthAndYearPickers
              classNames={{
                inputWrapper: "bg-white/5 border-white/20 h-10",
                label: "text-white/70",
              }}
            />

            <div className="space-y-2">
              <label className="text-sm font-medium text-white/70">
                Gender <span className="text-red-400">*</span>
              </label>
              <div className="flex gap-6">
                <Checkbox
                  onChange={() => handleGenderSelect("male")}
                  isSelected={userDetails.gender === "male"}
                  classNames={{ wrapper: "before:border-white/40", label: "text-white/80" }}
                >
                  Male
                </Checkbox>
                <Checkbox
                  onChange={() => handleGenderSelect("female")}
                  isSelected={userDetails.gender === "female"}
                  classNames={{ wrapper: "before:border-white/40", label: "text-white/80" }}
                >
                  Female
                </Checkbox>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                variant="bordered"
                onPress={() => setCurrentView(VIEWS.LOGIN)}
                size="lg"
                className="flex-1 h-11 font-semibold border-white/20 text-white/80"
              >
                Cancel
              </Button>
              <Button
                onPress={handleCreateAccount}
                size="lg"
                className="flex-1 h-11 font-bold bg-gradient-to-r from-green-500 to-teal-500 text-white"
                isLoading={isLoading}
                startContent={!isLoading && <FiCheck />}
              >
                {isLoading ? "Creating..." : "Create Account"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (!mounted) return null;

  return (
    <div className="min-h-screen flex relative overflow-hidden bg-slate-900">
      {/* Animated Background */}
      <AnimatedBackground />

      {/* Main Content */}
      <div className="flex flex-1 relative z-10">
        {/* Left Side - Form */}
        <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
          {currentView === VIEWS.LOGIN && renderLoginView()}
          {currentView === VIEWS.FORGOT_PASSWORD && renderForgotPasswordView()}
          {currentView === VIEWS.CREATE_ACCOUNT && renderCreateAccountView()}
        </div>

        {/* Right Side - Branding (hidden on create account) */}
        {currentView !== VIEWS.CREATE_ACCOUNT && (
          <div className="hidden lg:flex lg:w-1/2 flex-col items-center justify-center p-12 relative">
            <div className="absolute inset-0 bg-gradient-to-br from-violet-600/20 to-purple-600/20 backdrop-blur-sm" />

            <div className="relative z-10 text-center max-w-md">
              {/* Logo Animation */}
              <div className="mb-8">
                <div className="inline-flex items-center justify-center w-24 h-24 rounded-3xl bg-gradient-to-br from-violet-500 to-purple-600 shadow-2xl shadow-purple-500/40 animate-float">
                  <IoSparkles className="w-12 h-12 text-white" />
                </div>
              </div>

              <h2 className="text-4xl font-black text-white mb-4">
                Welcome to <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-purple-400">PROSync</span>
              </h2>

              <p className="text-white/60 text-lg mb-8 leading-relaxed">
                The ultimate task management platform for teams. Streamline workflows, boost productivity, and achieve more together.
              </p>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-6 mb-8">
                <StatItem value="500+" label="Active Users" />
                <StatItem value="10K+" label="Tasks Completed" />
                <StatItem value="99%" label="Uptime" />
              </div>

              {/* Trust Badges */}
              <div className="flex justify-center gap-4">
                <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-sm border border-white/20">
                  <FiZap className="w-4 h-4 text-yellow-400" />
                  <span className="text-white/80 text-sm">Lightning Fast</span>
                </div>
                <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-sm border border-white/20">
                  <FiUsers className="w-4 h-4 text-blue-400" />
                  <span className="text-white/80 text-sm">Team Focused</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <style jsx global>{`
        @keyframes float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-20px); }
        }
        @keyframes pulse-slow {
          0%, 100% { opacity: 0.3; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(1.1); }
        }
        @keyframes gradient {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .animate-float { animation: float 6s ease-in-out infinite; }
        .animate-pulse-slow { animation: pulse-slow 4s ease-in-out infinite; }
        .animate-gradient { background-size: 200% 200%; animation: gradient 15s ease infinite; }
      `}</style>
    </div>
  );
}

