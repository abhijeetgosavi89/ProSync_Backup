"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import Image from "next/image";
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
} from "react-icons/md";
import { IoMdArrowRoundBack } from "react-icons/io";
import {
  FiEye,
  FiEyeOff,
  FiMail,
  FiLock,
  FiUser,
  FiCheck,
} from "react-icons/fi";
import {
  EyeFilledIcon,
  EyeSlashFilledIcon,
  MailIcon,
  SelectorIcon,
} from "../utilities/icons";
import LoginSvg from "../assets/images/LoginSvg.svg";
import { PostCall } from "../assets/apicall";
import { login, logout } from "../redux/userSlice";
import { capitalizeFirstLetter } from "../super-admin/employee/components/AddEmployeModal";
import { heroUiDateFormatter } from "../utilities/globalFunctions";
import { IoFingerPrint } from "react-icons/io5";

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
  {
    label: "Intern Trainee Design Engineer",
    key: "Intern Trainee Design Engineer",
  },
  { label: "Intern", key: "Intern" },
];

// ✅ Encryption utilities for Remember Me functionality
const ENCRYPTION_KEY = "ProSync_Remember_Key_2025"; // Store this securely in production
const REMEMBER_ME_KEY = "prosync_remember_me";

const encryptData = (text) => {
  try {
    return CryptoJS.AES.encrypt(text, ENCRYPTION_KEY).toString();
  } catch (error) {
    console.log("Encryption error:", error);
    return null;
  }
};

const decryptData = (encryptedText) => {
  try {
    const bytes = CryptoJS.AES.decrypt(encryptedText, ENCRYPTION_KEY);
    return bytes.toString(CryptoJS.enc.Utf8);
  } catch (error) {
    console.log("Decryption error:", error);
    return null;
  }
};

const saveRememberMe = (email, password) => {
  try {
    const data = {
      email,
      password,
      timestamp: Date.now(),
      expiry: Date.now() + 30 * 24 * 60 * 60 * 1000, // 30 days
    };
    const encrypted = encryptData(JSON.stringify(data));
    if (encrypted) {
      localStorage.setItem(REMEMBER_ME_KEY, encrypted);
    }
  } catch (error) {
    console.log("Error saving remember me data:", error);
  }
};

const getRememberMe = () => {
  try {
    const encrypted = localStorage.getItem(REMEMBER_ME_KEY);
    if (!encrypted) return null;

    const decrypted = decryptData(encrypted);
    if (!decrypted) return null;

    const data = JSON.parse(decrypted);

    // Check if data has expired
    if (Date.now() > data.expiry) {
      localStorage.removeItem(REMEMBER_ME_KEY);
      return null;
    }

    return data;
  } catch (error) {
    console.log("Error getting remember me data:", error);
    localStorage.removeItem(REMEMBER_ME_KEY);
    return null;
  }
};

const clearRememberMe = () => {
  localStorage.removeItem(REMEMBER_ME_KEY);
};

export default function Login({ setPageState }) {
  const router = useRouter();
  const dispatch = useDispatch();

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
  const [showNotificationPrompt, setShowNotificationPrompt] = useState(false);
  const [notificationPermissionStatus, setNotificationPermissionStatus] =
    useState("default");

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

  // ✅ Auto-login effect for Remember Me
  useEffect(() => {
    const checkRememberMe = async () => {
      const rememberedData = getRememberMe();
      if (rememberedData && rememberedData.email && rememberedData.password) {
        console.log("Found remembered credentials, attempting auto-login...");

        setUserDetails((prev) => ({
          ...prev,
          email: rememberedData.email,
          password: rememberedData.password,
        }));

        setRememberMe(true);

        // Auto-login after a short delay
        setTimeout(() => {
          handleAutoLogin(rememberedData.email, rememberedData.password);
        }, 1000);
      }
    };

    checkRememberMe();
  }, []);

  useEffect(() => {
    if ("Notification" in window) {
      setNotificationPermissionStatus(Notification.permission);
    }
  }, []);

  const requestNotificationPermission = async () => {
    try {
      // First check if browser supports notifications
      if (!("Notification" in window)) {
        console.log("This browser does not support notifications");
        return;
      }

      // Check current permission status
      if (Notification.permission === "granted") {
        console.log("Notification permission already granted");
        setShowNotificationPrompt(false);
        return;
      }

      if (Notification.permission === "denied") {
        // Show instructions to manually enable in browser settings
        setErrorMessage(
          "Notifications are blocked. Please enable them in your browser settings.",
        );
        setShowNotificationPrompt(false);
        return;
      }

      // Request permission using the native browser prompt
      const permission = await Notification.requestPermission();
      setNotificationPermissionStatus(permission);

      if (permission === "granted") {
        // Show a test notification
        new Notification("Pro Sync Notifications Enabled! 🎉", {
          body: "You'll now receive important updates and reminders.",
          icon: "/favicon.ico",
          badge: "/badge-icon.png",
          tag: "notification-enabled",
          requireInteraction: false,
        });

        setShowNotificationPrompt(false);
      } else {
        console.log("Notification permission denied");
        setShowNotificationPrompt(false);
      }
    } catch (error) {
      console.log("Error requesting notification permission:", error);
    }
  };

  // ✅ Auto-login function
  const handleAutoLogin = async (email, password) => {
    try {
      setIsLoading(true);
      setErrorMessage("");

      const payload = {
        password: sha256(password),
        email: email,
      };

      const response = await PostCall("login", payload);

      if (response?.status === 200) {
        dispatch(logout());
        localStorage.clear();

        // Re-save remember me data after clearing localStorage
        if (rememberMe) {
          saveRememberMe(email, password);
        }

        const { user, token } = response.data.data;

        const userData = {
          token,
          ...user,
          loginDate: moment(new Date()).format("YYYY-MM-DD"),
        };

        setPageState("");
        dispatch(login(userData));

        if (
          user?.userRole === "Super" ||
          String(user?.userRole).toLowerCase() === "admin" ||
          user?.userRole === "Super Developer"
        ) {
          router.push("/super-admin");
        } else if (String(user?.userRole).toLowerCase() === "employee") {
          router.push("/employee");
        }
      } else {
        // If auto-login fails, clear remembered data
        clearRememberMe();
        setRememberMe(false);
      }
    } catch (error) {
      console.log("Auto-login failed:", error);
      clearRememberMe();
      setRememberMe(false);
      // Don't show error for auto-login failures
    } finally {
      setIsLoading(false);
    }
  };

  // Handler functions
  const togglePasswordVisibility = () =>
    setIsPasswordVisible(!isPasswordVisible);

  const handleInputChange = (field, value) => {
    setUserDetails((prev) => ({
      ...prev,
      [field]: value,
    }));
    if (errorMessage) setErrorMessage("");
  };

  const handleGenderSelect = (gender) => {
    setUserDetails((prev) => ({
      ...prev,
      gender,
    }));
  };

  const validateEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validatePassword = (password) => {
    return password.length >= 8;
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

      const payload = {
        password: sha256(userDetails.password),
        email: userDetails.email,
      };

      const response = await PostCall("login", payload);
      if (response === undefined) {
        setErrorMessage("Login failed. Please try again.");
        setIsLoading(false);
        return;
      }

      if (response.status === 200) {
        // ✅ Handle Remember Me
        if (rememberMe) {
          saveRememberMe(userDetails.email, userDetails.password);
        } else {
          clearRememberMe();
        }

        dispatch(logout());
        localStorage.clear();

        // Re-save remember me data after clearing localStorage if needed
        if (rememberMe) {
          saveRememberMe(userDetails.email, userDetails.password);
        }

        const { user, token } = response.data.data;

        const userData = {
          token,
          ...user,
          loginDate: moment(new Date()).format("YYYY-MM-DD"),
        };

        setPageState("");

        dispatch(login(userData));

        if (
          user?.userRole === "Super" ||
          String(user?.userRole).toLowerCase() === "admin" ||
          user?.userRole === "Super Developer"
        ) {
          router.push("/super-admin");
        } else if (String(user?.userRole).toLowerCase() === "employee") {
          router.push("/employee");
        } else {
          console.log("dont know");
        }
      }
    } catch (error) {
      if (error?.status === 429) {
        setErrorMessage(
          "To Many Login Attemps. Please try again after some time",
        );
      } else {
        setErrorMessage(
          error.response?.data?.message || "Login failed. Please try again.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateAccount = async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");

      // Validation
      if (
        !userDetails.firstName ||
        !userDetails.lastName ||
        !userDetails.email ||
        !userDetails.password ||
        !userDetails.department ||
        !userDetails.role ||
        !userDetails.gender ||
        !dob
      ) {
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
        // Reset form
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
      console.log("Registration error:", error);
      setErrorMessage(
        error.response?.data?.message ||
        "Registration failed. Please try again.",
      );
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

      const payload = {
        email: userDetails.email,
      };

      const response = await PostCall("send-otp", payload);

      if (response.status === 200) {
        setOtpStage(OTP_STAGES.OTP);
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
        "Email sending failed. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");

      if (!otp) {
        setErrorMessage("Please enter a valid otp");
        setIsLoading(false);
        return;
      }

      if (otp.length !== 6) {
        setErrorMessage("Please enter a valid otp");
        setIsLoading(false);
        return;
      }
      if (!/^\d+$/.test(otp)) {
        setErrorMessage("Please enter a valid otp");
        setIsLoading(false);
        return;
      }

      const payload = {
        email: userDetails.email,
        otp: Number(otp),
      };

      const response = await PostCall("verify-otp", payload);

      if (response.status === 200) {
        setOtpStage(OTP_STAGES.NEW_PASSWORD);
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
        "Otp Verification failed. Please Check Otp or resend again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");

      if (!userDetails.password) {
        setErrorMessage("Please enter a valid password");
        setIsLoading(false);
        return;
      }

      if (!confirmPassword) {
        setErrorMessage("Please enter a valid confirm password");
        setIsLoading(false);
        return;
      }

      if (userDetails.password !== confirmPassword) {
        setErrorMessage("Passwords do not match");
        setIsLoading(false);
        return;
      }

      const payload = {
        email: userDetails.email,
        password: sha256(userDetails.password),
        otp: Number(otp),
      };

      const response = await PostCall("change-password", payload);

      if (response.status === 200) {
        setCurrentView(VIEWS.LOGIN);
        setOtpStage(OTP_STAGES.EMAIL);
        setOtp("");
        setConfirmPassword("");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
        "Password Change failed. Please try again latter.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ✅ Compact Login View - Reduced size significantly
  const renderLoginView = () => (
    <div className="w-full max-w-sm relative">
      <Card className="flex flex-col gap-4 p-6 rounded-2xl shadow-2xl bg-white/90 backdrop-blur-xl border border-white/20">
        {/* Compact Header */}
        <CardHeader className="flex flex-col items-center pb-0">
          <div className="w-12 h-12 bg-gradient-to-r from-blue-600 to-purple-600 rounded-xl flex items-center justify-center mb-3 shadow-lg">
            <span className="text-white font-bold text-lg">P</span>
          </div>
          <h1 className="text-2xl font-black bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-1">
            Pro Sync
          </h1>
          <h2 className="text-sm font-medium text-gray-600">
            Welcome back! Please sign in.
          </h2>
        </CardHeader>

        <CardBody className="pt-0">
          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs mb-3">
              <div className="flex items-center">
                <MdShield className="w-4 h-4 mr-2" />
                {errorMessage}
              </div>
            </div>
          )}

          <form onSubmit={(e) => { e.preventDefault(); if (!isLoading) handleLogin(); }} className="space-y-3">
            <Input
              value={userDetails.email}
              onChange={(e) => handleInputChange("email", e.target.value)}
              endContent={
                <span className="text-gray-400 text-xs">@gmail.com</span>
              }
              placeholder="Enter your email"
              type="email"
              autoComplete="email"
              size="md"
              variant="bordered"
              classNames={{
                input: "text-sm",
                inputWrapper:
                  "h-10 bg-white/70 border-1 hover:border-blue-400 focus-within:border-blue-500",
              }}
              startContent={<FiMail className="text-base text-blue-500" />}
            />

            <Input
              value={userDetails.password}
              onChange={(e) => handleInputChange("password", e.target.value)}
              startContent={<FiLock className="text-base text-purple-500" />}
              endContent={
                <button
                  aria-label="toggle password visibility"
                  className="focus:outline-none p-1 hover:bg-gray-100 rounded"
                  type="button"
                  onClick={togglePasswordVisibility}
                >
                  {isPasswordVisible ? (
                    <FiEyeOff className="text-base text-gray-400" />
                  ) : (
                    <FiEye className="text-base text-gray-400" />
                  )}
                </button>
              }
              placeholder="Enter your password"
              type={isPasswordVisible ? "text" : "password"}
              autoComplete="current-password"
              size="md"
              variant="bordered"
              classNames={{
                input: "text-sm",
                inputWrapper:
                  "h-10 bg-white/70 border-1 hover:border-purple-400 focus-within:border-purple-500",
              }}
            />

            <div className="flex justify-between items-center text-xs">
              <Checkbox
                size="sm"
                isSelected={rememberMe}
                onValueChange={setRememberMe}
                classNames={{
                  wrapper: "before:border-2 before:border-gray-300",
                }}
              >
                <span className="text-gray-600 font-medium">Remember me</span>
              </Checkbox>
              <Link
                className="cursor-pointer font-semibold text-xs"
                onPress={() => setCurrentView(VIEWS.FORGOT_PASSWORD)}
                color="primary"
              >
                Forgot password?
              </Link>
            </div>

            <Button
              type="submit"
              color="primary"
              radius="lg"
              size="md"
              variant="solid"
              isLoading={isLoading}
              fullWidth
              className="h-10 text-sm font-bold bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 shadow-lg"
            >
              {isLoading ? "Signing In..." : "Sign In"}
            </Button>

            <Divider className="my-2" />

            <div className="flex justify-center items-center gap-1 text-xs">
              <span className="text-gray-600">Don't have an account?</span>
              <Link
                className="cursor-pointer font-semibold"
                onPress={() => setCurrentView(VIEWS.CREATE_ACCOUNT)}
                color="primary"
              >
                Create one now
              </Link>
            </div>

            <div className="flex justify-center">
              <Button
                variant="light"
                size="sm"
                onPress={() => setPageState("landingPage")}
                startContent={<MdArrowBack className="text-sm" />}
                className="text-gray-600 hover:text-gray-800 font-medium text-xs"
              >
                Back to Home
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );

  // ✅ Compact Forgot Password View
  const renderForgotPasswordView = () => (
    <div className="w-full max-w-sm">
      <Card className="flex flex-col gap-4 p-6 rounded-2xl shadow-2xl bg-white/90 backdrop-blur-xl border border-white/20">
        <CardHeader className="flex flex-col items-center pb-0">
          <div className="w-14 h-14 bg-gradient-to-r from-orange-500 to-red-500 rounded-xl flex items-center justify-center mb-4 shadow-lg">
            <IoFingerPrint className="text-xl text-white" />
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-1">
            Reset Password
          </h2>
          <p className="text-gray-500 text-center text-xs leading-relaxed">
            Enter your email for reset instructions.
          </p>
        </CardHeader>

        <CardBody className="pt-0">
          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs mb-3">
              {errorMessage}
            </div>
          )}

          <div className="space-y-4">
            {otpStage === OTP_STAGES.EMAIL && (
              <>
                <Input
                  value={userDetails.email}
                  onChange={(e) => handleInputChange("email", e.target.value)}
                  placeholder="Enter your email"
                  size="md"
                  variant="bordered"
                  classNames={{
                    input: "text-sm",
                    inputWrapper: "h-10 bg-white/70 border-1",
                  }}
                  startContent={<FiMail className="text-base text-blue-500" />}
                />
                <Button
                  onPress={handleSendOtp}
                  color="primary"
                  radius="lg"
                  size="md"
                  variant="solid"
                  isLoading={isLoading}
                  fullWidth
                  className="h-10 text-sm font-bold bg-gradient-to-r from-blue-600 to-purple-600"
                >
                  Send Reset Code
                </Button>
              </>
            )}

            {otpStage === OTP_STAGES.OTP && (
              <>
                <div className="text-center space-y-1">
                  <p className="text-gray-600 font-medium text-sm">
                    Verification Code
                  </p>
                  <p className="text-xs text-gray-500">
                    Enter the 6-digit code sent to your email
                  </p>
                </div>
                <div className="flex justify-center">
                  <InputOtp
                    length={6}
                    size="md"
                    onChange={(e) => setOtp(e?.target?.value)}
                    classNames={{
                      input: "h-10 w-8 text-sm font-bold bg-white/70 border-1",
                    }}
                  />
                </div>
                <Button
                  isDisabled={!otp || otp.length !== 6}
                  onPress={handleVerifyOtp}
                  color="success"
                  radius="lg"
                  size="md"
                  variant="solid"
                  isLoading={isLoading}
                  fullWidth
                  className="h-10 text-sm font-bold"
                >
                  Verify Code
                </Button>
              </>
            )}

            {otpStage === OTP_STAGES.NEW_PASSWORD && (
              <>
                <div className="space-y-3">
                  <Input
                    value={userDetails.password}
                    onChange={(e) =>
                      handleInputChange("password", e.target.value)
                    }
                    startContent={
                      <FiLock className="text-base text-purple-500" />
                    }
                    endContent={
                      <button
                        className="focus:outline-none p-1 hover:bg-gray-100 rounded"
                        type="button"
                        onClick={togglePasswordVisibility}
                      >
                        {isPasswordVisible ? (
                          <FiEyeOff className="text-base text-gray-400" />
                        ) : (
                          <FiEye className="text-base text-gray-400" />
                        )}
                      </button>
                    }
                    placeholder="New password"
                    type={isPasswordVisible ? "text" : "password"}
                    size="md"
                    variant="bordered"
                    classNames={{
                      input: "text-sm",
                      inputWrapper: "h-10 bg-white/70 border-1",
                    }}
                  />

                  <Input
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    startContent={
                      <FiLock className="text-base text-green-500" />
                    }
                    placeholder="Confirm password"
                    type="password"
                    size="md"
                    variant="bordered"
                    classNames={{
                      input: "text-sm",
                      inputWrapper: "h-10 bg-white/70 border-1",
                    }}
                  />
                </div>

                <Button
                  isDisabled={!userDetails.password || !confirmPassword}
                  onPress={handlePasswordReset}
                  color="success"
                  radius="lg"
                  size="md"
                  variant="solid"
                  isLoading={isLoading}
                  fullWidth
                  className="h-10 text-sm font-bold"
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
              startContent={<IoMdArrowRoundBack className="text-sm" />}
              className="w-full font-medium text-xs"
            >
              Back to Sign In
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );

  // ✅ Compact Create Account View
  const renderCreateAccountView = () => (
    <div className="w-full max-w-2xl">
      <Card className="flex flex-col gap-4 p-6 rounded-2xl shadow-2xl bg-white/90 backdrop-blur-xl border border-white/20">
        <CardHeader className="flex flex-col items-center pb-0">
          <div className="w-12 h-12 bg-gradient-to-r from-green-500 to-teal-500 rounded-xl flex items-center justify-center mb-3 shadow-lg">
            <FiUser className="text-lg text-white" />
          </div>
          <h1 className="text-2xl font-black bg-gradient-to-r from-green-600 to-teal-600 bg-clip-text text-transparent mb-1">
            Join Pro Sync
          </h1>
          <p className="text-gray-600 text-center text-sm">
            Create your account and start boosting productivity
          </p>
        </CardHeader>

        <CardBody className="pt-0">
          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs mb-4">
              {errorMessage}
            </div>
          )}

          <div className="space-y-4">
            {/* Compact Progress indicator */}
            <div className="mb-4">
              <div className="flex justify-between text-xs text-gray-600 mb-1">
                <span>Complete your profile</span>
                <span>Step 1 of 1</span>
              </div>
              <Progress value={85} color="success" className="h-1" />
            </div>

            {/* Compact Name fields */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Input
                label="First Name"
                value={userDetails.firstName}
                onChange={(e) => handleInputChange("firstName", e.target.value)}
                placeholder="John"
                size="md"
                variant="bordered"
                labelPlacement="outside"
                isRequired
                classNames={{
                  input: "text-sm",
                  inputWrapper: "h-9 bg-white/70 border-1",
                }}
                startContent={<FiUser className="text-sm text-blue-500" />}
              />
              <Input
                label="Middle Name"
                value={userDetails.middleName}
                onChange={(e) =>
                  handleInputChange("middleName", e.target.value)
                }
                placeholder="William"
                size="md"
                variant="bordered"
                labelPlacement="outside"
                classNames={{
                  input: "text-sm",
                  inputWrapper: "h-9 bg-white/70 border-1",
                }}
                startContent={<FiUser className="text-sm text-gray-400" />}
              />
              <Input
                label="Last Name"
                value={userDetails.lastName}
                onChange={(e) => handleInputChange("lastName", e.target.value)}
                placeholder="Doe"
                size="md"
                variant="bordered"
                labelPlacement="outside"
                isRequired
                classNames={{
                  input: "text-sm",
                  inputWrapper: "h-9 bg-white/70 border-1",
                }}
                startContent={<FiUser className="text-sm text-green-500" />}
              />
            </div>

            {/* Compact Email and Password */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input
                label="Email Address"
                value={userDetails.email}
                onChange={(e) => handleInputChange("email", e.target.value)}
                placeholder="john.doe@company.com"
                type="email"
                size="md"
                variant="bordered"
                labelPlacement="outside"
                isRequired
                classNames={{
                  input: "text-sm",
                  inputWrapper: "h-9 bg-white/70 border-1",
                }}
                startContent={<FiMail className="text-sm text-blue-500" />}
              />

              <Input
                label="Password"
                value={userDetails.password}
                onChange={(e) => handleInputChange("password", e.target.value)}
                startContent={<FiLock className="text-sm text-purple-500" />}
                endContent={
                  <button
                    className="focus:outline-none p-1 hover:bg-gray-100 rounded"
                    type="button"
                    onClick={togglePasswordVisibility}
                  >
                    {isPasswordVisible ? (
                      <FiEyeOff className="text-sm text-gray-400" />
                    ) : (
                      <FiEye className="text-sm text-gray-400" />
                    )}
                  </button>
                }
                placeholder="Create strong password"
                type={isPasswordVisible ? "text" : "password"}
                size="md"
                variant="bordered"
                labelPlacement="outside"
                isRequired
                classNames={{
                  input: "text-sm",
                  inputWrapper: "h-9 bg-white/70 border-1",
                }}
              />
            </div>

            {/* Compact Department and Designation */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Select
                label="Department"
                labelPlacement="outside"
                placeholder="Select department"
                size="md"
                variant="bordered"
                selectedKeys={
                  userDetails.department ? [userDetails.department] : []
                }
                onChange={(e) =>
                  handleInputChange("department", e.target.value)
                }
                isRequired
                classNames={{
                  trigger: "h-9 bg-white/70 border-1",
                }}
                startContent={
                  <MdBusiness className="text-sm text-indigo-500" />
                }
              >
                {DEPARTMENT_OPTIONS.map((item) => (
                  <SelectItem key={item.key}>{item.label}</SelectItem>
                ))}
              </Select>

              <Select
                label="Designation"
                labelPlacement="outside"
                placeholder="Select role"
                size="md"
                variant="bordered"
                selectedKeys={
                  userDetails.designation ? [userDetails.designation] : []
                }
                onChange={(e) =>
                  handleInputChange("designation", e.target.value)
                }
                isRequired
                classNames={{
                  trigger: "h-9 bg-white/70 border-1",
                }}
                startContent={<MdWork className="text-sm text-orange-500" />}
              >
                {DESIGNATION_OPTIONS.map((item) => (
                  <SelectItem key={item.key}>{item.label}</SelectItem>
                ))}
              </Select>
            </div>

            {/* Compact Date of Joining */}
            <DatePicker
              labelPlacement="outside"
              label="Date of Joining"
              onChange={setDob}
              size="md"
              variant="bordered"
              value={dob}
              isRequired
              classNames={{
                inputWrapper: "h-9 bg-white/70 border-1",
              }}
              startContent={
                <MdCalendarToday className="text-sm text-teal-500" />
              }
            />

            {/* Date of Birth */}
            <DatePicker
              labelPlacement="outside"
              label="Date of Birth (Birthday)"
              onChange={setDateOfBirth}
              size="md"
              variant="bordered"
              value={dateOfBirth}
              showMonthAndYearPickers
              classNames={{
                inputWrapper: "h-9 bg-white/70 border-1",
              }}
              startContent={
                <MdCalendarToday className="text-sm text-pink-500" />
              }
            />

            {/* Compact Gender Selection */}
            <div className="space-y-2">
              <label className="text-sm font-semibold text-gray-700">
                Gender <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-6">
                <Checkbox
                  onChange={() => handleGenderSelect("male")}
                  isSelected={userDetails.gender === "male"}
                  color="primary"
                  size="md"
                >
                  <span className="font-medium text-sm">Male</span>
                </Checkbox>
                <Checkbox
                  onChange={() => handleGenderSelect("female")}
                  isSelected={userDetails.gender === "female"}
                  color="secondary"
                  size="md"
                >
                  <span className="font-medium text-sm">Female</span>
                </Checkbox>
              </div>
            </div>

            {/* Compact Action Buttons */}
            <div className="flex gap-3 pt-2">
              <Button
                color="default"
                variant="flat"
                onPress={() => setCurrentView(VIEWS.LOGIN)}
                size="md"
                className="flex-1 h-9 font-semibold text-sm"
              >
                Cancel
              </Button>
              <Button
                color="success"
                onPress={handleCreateAccount}
                size="md"
                className="flex-1 h-9 font-bold bg-gradient-to-r from-green-600 to-teal-600 shadow-lg text-sm"
                isLoading={isLoading}
                startContent={!isLoading && <FiCheck className="text-sm" />}
              >
                {isLoading ? "Creating..." : "Create Account"}
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 relative overflow-hidden">
      {/* Background effects - reduced for performance */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {[...Array(10)].map((_, i) => (
          <div
            key={i}
            className="absolute animate-bounce"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 3}s`,
              animationDuration: `${3 + Math.random() * 2}s`,
            }}
          >
            <div className="w-1 h-1 bg-blue-400 opacity-20 rounded-full"></div>
          </div>
        ))}
      </div>

      {/* Main content */}
      <div className="flex flex-1 items-center justify-center p-4 relative z-10">
        {currentView === VIEWS.LOGIN && renderLoginView()}
        {currentView === VIEWS.FORGOT_PASSWORD && renderForgotPasswordView()}
        {currentView === VIEWS.CREATE_ACCOUNT && renderCreateAccountView()}
      </div>

      {/* Side illustration - compact for small forms */}
      {currentView !== VIEWS.CREATE_ACCOUNT && (
        <div className="hidden lg:flex lg:w-1/2 justify-center items-center p-6 relative">
          <div className="absolute inset-0 bg-gradient-to-br from-white/30 to-white/10 backdrop-blur-sm"></div>
          <Image
            className="w-3/4 h-auto object-contain relative z-10 drop-shadow-xl"
            priority
            src={LoginSvg}
            alt="Login illustration"
          />
        </div>
      )}
    </div>
  );
}
