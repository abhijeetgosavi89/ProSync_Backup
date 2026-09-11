"use client";
import { GetCall, PutCall } from "@/app/assets/apicall";
import { Button } from "@heroui/button";
import {
  DatePicker,
  Divider,
  Input,
  Select,
  SelectItem,
  Card,
  CardBody,
  Avatar,
  Badge,
  Chip,
  Skeleton,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure,
  Progress,
  Tooltip,
} from "@heroui/react";
import React, { useEffect, useState, useMemo } from "react";
import {
  MdEdit,
  MdOutlineCancel,
  MdPerson,
  MdSave,
  MdEmail,
  MdWork,
  MdCalendarToday,
  MdVerified,
  MdBusiness,
  MdAssignment,
  MdLocationOn,
  MdPhone,
  MdCamera,
  MdTrendingUp,
  MdStar,
  MdGroup,
  MdSchedule,
  MdWorkspaces,
  MdColorLens,
  MdAccessTime,
  MdBarChart,
  MdTimeline,
  MdShowChart,
  MdEventNote,
  MdToday,
} from "react-icons/md";
import { useSelector } from "react-redux";
import { parseDate } from "@internationalized/date";
import moment from "moment";
import { addToast } from "@heroui/toast";

export const gender = [
  { key: "male", label: "Male" },
  { key: "female", label: "Female" },
];

const profileColors = [
  "#6366f1",
  "#8b5cf6",
  "#06b6d4",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#ec4899",
  "#84cc16",
  "#f97316",
  "#6b7280",
];

function ProfilePage() {
  const user = useSelector((state) => state.user.user);
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState({
    firstName: "",
    middleName: "",
    lastName: "",
    email: "",
    gender: "",
    dateOfJoining: null,
    dateOfConfirmation: null,
    dateOfBirth: null,
    celebrationPreferences: { showBirthday: true, showAnniversary: true, allowWishes: true },
    designation: "",
    department: "",
    userRole: "",
    color: profileColors[0],
    initials: "",
    workLog: [],
    projectOwnerShipName: [],
    fullName: "",
    displayName: "",
    lastLoginAt: null,
    _id: "",
  });
  const [mode, setMode] = useState("view");
  const [saveLoading, setSaveLoading] = useState(false);
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  const [selectedColor, setSelectedColor] = useState(profileColors[0]);

  useEffect(() => {
    if (user?._id) {
      getProfileData();
    }
  }, [user]);

  const getProfileData = async () => {
    if (!user?._id || !user?.token) {
      console.log('Missing user ID or token');
      return;
    }

    setLoading(true);
    try {
      console.log('Fetching profile data for user:', user._id);
      const res = await GetCall(`user/${user._id}`, {}, user.token);

      console.log('Profile API Response:', res);

      if (res.status === 200) {
        const data = res?.data?.data || {};
        console.log('Profile data received:', data);

        // Set profile data with proper defaults
        const formattedData = {
          firstName: data.firstName || "",
          middleName: data.middleName || "",
          lastName: data.lastName || "",
          email: data.email || "",
          gender: data.gender || "",
          dateOfJoining: data.dateOfJoining || null,
          dateOfConfirmation: data.dateOfConfirmation || null,
          dateOfBirth: data.dateOfBirth || null,
          celebrationPreferences: data.celebrationPreferences || { showBirthday: true, showAnniversary: true, allowWishes: true },
          designation: data.designation || "",
          department: data.department || "",
          userRole: data.userRole || "",
          color: data.color || profileColors[0],
          initials: data.initials || "",
          workLog: data.workLog || [],
          projectOwnerShipName: data.projectOwnerShipName || [],
          fullName: data.fullName || "",
          displayName: data.displayName || "",
          lastLoginAt: data.lastLoginAt || null,
          _id: data._id || data.id || "",
        };

        setProfileData(formattedData);
        setSelectedColor(formattedData.color);
        console.log('Profile data set:', formattedData);
      } else {
        console.warn('Unexpected profile API response status:', res.status);
        addToast({
          title: "Warning",
          description: "Profile data may be incomplete",
          color: "warning",
        });
      }
    } catch (error) {
      console.log('Error loading profile data:', error);
      addToast({
        title: "Error",
        description: "Failed to load profile data",
        color: "danger",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveData = async () => {
    setSaveLoading(true);
    try {
      const dataToSave = {
        ...profileData,
        dateOfBirth: profileData.dateOfBirth
          ? (typeof profileData.dateOfBirth === "string"
              ? profileData.dateOfBirth
              : profileData.dateOfBirth.toString())
          : null,
        color: selectedColor,
        updatedBy: user._id
      };

      console.log('Saving profile data:', dataToSave);

      const res = await PutCall("user", dataToSave, user.token);

      console.log('Save response:', res);

      if (res.status === 200) {
        setMode("view");
        setProfileData(dataToSave);
        addToast({
          title: "Success",
          description: "Profile updated successfully",
          color: "success",
        });

        // Refresh profile data to get latest changes
        await getProfileData();
      } else {
        throw new Error(`Unexpected response status: ${res.status}`);
      }
    } catch (error) {
      console.log('Error saving profile:', error);
      addToast({
        title: "Error",
        description: "Failed to update profile",
        color: "danger",
      });
    } finally {
      setSaveLoading(false);
    }
  };

  const handleCancel = () => {
    console.log('Canceling profile edit');
    setMode("view");
    setSelectedColor(profileData.color || profileColors[0]);
    // Reset to original data
    getProfileData();
  };

  const handleInputChange = (e, key) => {
    const value = e.target.value;
    console.log(`Updating ${key}:`, value);
    setProfileData({ ...profileData, [key]: value });
  };

  const handleDateChange = (dateValue, key) => {
    console.log(`Updating ${key}:`, dateValue);
    setProfileData({ ...profileData, [key]: dateValue });
  };

  const handleGenderChange = (e) => {
    const value = e.target.value;
    console.log('Updating gender:', value);
    setProfileData({ ...profileData, gender: value });
  };

  const calculateProfileCompletion = () => {
    const fields = [
      "firstName",
      "lastName",
      "email",
      "gender",
      "dateOfJoining",
      "designation",
      "department",
    ];
    const completed = fields.filter(
      (field) => profileData[field] && profileData[field] !== "",
    ).length;
    const percentage = Math.round((completed / fields.length) * 100);
    console.log(`Profile completion: ${completed}/${fields.length} = ${percentage}%`);
    return percentage;
  };

  // Work log calculations
  const calculateWorkLogStats = () => {
    const workLog = profileData?.workLog || [];
    if (workLog.length === 0) return { totalHours: 0, avgHours: 0, workingDays: 0 };

    const totalHours = workLog.reduce((sum, log) => sum + (log.totalHours || 0), 0);
    const workingDays = workLog.length;
    const avgHours = workingDays > 0 ? (totalHours / workingDays).toFixed(1) : 0;

    return { totalHours, avgHours, workingDays };
  };

  // Get recent work log entries (last 7 days)  
  const getRecentWorkLog = () => {
    const workLog = profileData?.workLog || [];
    return workLog
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 7);
  };

  const ProfileHeader = () => {
    const completionPercentage = calculateProfileCompletion();
    const yearsAtCompany = moment().diff(
      moment(profileData?.dateOfJoining),
      "years",
    );
    const { totalHours, avgHours, workingDays } = calculateWorkLogStats();

    return (
      <div className="relative overflow-hidden">
        {/* Enhanced Cover Photo with Glass Morphism and Profile Color */}
        <div
          className="h-56 sm:h-64 md:h-72 w-full relative"
          style={{
            background: ` linear-gradient(315deg, ${selectedColor || profileData?.color || "#6366f1"}15, ${selectedColor || profileData?.color || "#6366f1"}),
                        linear-gradient(225deg, ${selectedColor || profileData?.color || "#6366f1"}25, transparent 70%)`,
          }}
        >
          {/* Glass overlay effect */}
          <div className="absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-white/5 backdrop-blur-[2px]" />

          {/* Decorative Glass Elements */}
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute top-10 left-10 w-32 h-32 rounded-full border-2 border-white/20 backdrop-blur-sm bg-white/5"></div>
            <div className="absolute bottom-10 right-20 w-24 h-24 rounded-full border border-white/15 backdrop-blur-sm bg-white/5"></div>
            <div className="absolute top-1/2 right-10 w-16 h-16 rotate-45 border border-white/20 backdrop-blur-sm bg-white/5"></div>
            <div className="absolute top-5 right-1/4 w-8 h-8 rounded-full bg-white/10 blur-sm"></div>
            <div className="absolute bottom-5 left-1/3 w-12 h-12 rounded-full bg-white/10 blur-md"></div>
          </div>

          {/* Action Buttons */}
          <div className="absolute top-4 right-4 z-20">
            {mode === "view" ? (
              <Button
                onPress={() => setMode("edit")}
                className="bg-white/20 backdrop-blur-xl text-white border border-white/30 hover:bg-white/30 transition-all duration-200 shadow-lg"
                size="sm"
                startContent={<MdEdit size={16} />}
              >
                <span className="hidden sm:inline">Edit Profile</span>
              </Button>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2">
                <Button
                  onPress={handleSaveData}
                  color="success"
                  size="sm"
                  isLoading={saveLoading}
                  className="font-medium shadow-lg backdrop-blur-sm"
                  startContent={!saveLoading && <MdSave size={16} />}
                >
                  <span className="hidden sm:inline">Save</span>
                </Button>
                <Button
                  onPress={handleCancel}
                  className="bg-red-500/80 text-white hover:bg-red-600 transition-colors backdrop-blur-sm"
                  size="sm"
                  startContent={<MdOutlineCancel size={16} />}
                >
                  <span className="hidden sm:inline">Cancel</span>
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Profile Info Section */}
        <div className="relative px-4 sm:px-6 lg:px-8 pb-6">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between -mt-16 sm:-mt-20">
              {/* Avatar and Basic Info */}
              <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-6">
                <div className="relative self-center sm:self-auto">
                  <Avatar
                    className="w-32 h-32 sm:w-36 sm:h-36 border-4 border-white shadow-2xl ring-4 ring-white/50"
                    style={{
                      backgroundColor: selectedColor || profileData?.color,
                    }}
                    name={profileData?.initials}
                    classNames={{
                      name: "text-3xl sm:text-4xl font-bold text-white",
                    }}
                  />
                  {mode === "edit" && (
                    <Button
                      isIconOnly
                      color="primary"
                      size="sm"
                      className="absolute bottom-2 right-2 shadow-lg"
                      onPress={onOpen}
                    >
                      <MdCamera size={16} />
                    </Button>
                  )}
                </div>

                <div className="text-center sm:text-left flex-1 min-w-0">
                  <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-gray-900 dark:text-white mb-2 truncate">
                    {profileData?.fullName || profileData?.displayName ||
                      `${profileData?.firstName || ""} ${profileData?.lastName || ""}`.trim() ||
                      "John Doe"}
                  </h1>
                  <div className="flex flex-wrap justify-center sm:justify-start gap-2 mb-4">
                    {profileData?.designation && (
                      <Chip
                        startContent={<MdWork size={14} />}
                        color="primary"
                        variant="flat"
                        size="sm"
                        className="font-medium"
                      >
                        {profileData.designation}
                      </Chip>
                    )}
                    {profileData?.department && (
                      <Chip
                        startContent={<MdBusiness size={14} />}
                        color="secondary"
                        variant="flat"
                        size="sm"
                        className="font-medium"
                      >
                        {profileData.department}
                      </Chip>
                    )}
                    {profileData?.userRole && (
                      <Chip
                        startContent={<MdVerified size={14} />}
                        color="success"
                        variant="flat"
                        size="sm"
                        className="font-medium"
                      >
                        {profileData.userRole}
                      </Chip>
                    )}
                    {yearsAtCompany > 0 && (
                      <Chip
                        startContent={<MdStar size={14} />}
                        color="warning"
                        variant="flat"
                        size="sm"
                        className="font-medium"
                      >
                        {yearsAtCompany} Year{yearsAtCompany !== 1 ? "s" : ""}
                      </Chip>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:gap-4 text-sm text-gray-600 dark:text-gray-300">
                    {profileData?.email && (
                      <div className="flex items-center justify-center sm:justify-start gap-2">
                        <MdEmail
                          size={16}
                          className="text-gray-400 flex-shrink-0"
                        />
                        <span className="truncate">{profileData.email}</span>
                      </div>
                    )}
                    {profileData?.dateOfJoining && (
                      <div className="flex items-center justify-center sm:justify-start gap-2">
                        <MdCalendarToday
                          size={16}
                          className="text-gray-400 flex-shrink-0"
                        />
                        <span>
                          Joined{" "}
                          {moment(profileData.dateOfJoining).format("MMM YYYY")}
                        </span>
                      </div>
                    )}
                    {/* {profileData?.lastLoginAt && (
                      <div className="flex items-center justify-center sm:justify-start gap-2">
                        <MdAccessTime
                          size={16}
                          className="text-gray-400 flex-shrink-0"
                        />
                        <span>
                          Last seen {moment(profileData.lastLoginAt).fromNow()}
                        </span>
                      </div>
                    )} */}
                  </div>
                </div>
              </div>

              {/* Quick Actions - Desktop */}
              {/* <div className="hidden lg:flex flex-wrap flex-col gap-2 mt-4 lg:mt-0">
                <div className="flex gap-2">
                  <Tooltip content={`Total Hours Worked: ${totalHours}h`}>
                    <div className="flex flex-wrap items-center gap-1 bg-blue-50 dark:bg-blue-900/20 px-3 py-2 rounded-lg">
                      <MdAccessTime size={16} className="text-blue-600" />
                      <span className="font-semibold text-blue-700 dark:text-blue-300">
                        {avgHours}h avg
                      </span>
                    </div>
                  </Tooltip>
                  <Tooltip content="Profile Completion">
                    <div className="flex flex-wrap items-center gap-1 bg-green-50 dark:bg-green-900/20 px-3 py-2 rounded-lg">
                      <MdTrendingUp size={16} className="text-green-600" />
                      <span className="font-semibold text-green-700 dark:text-green-300">
                        {completionPercentage}%
                      </span>
                    </div>
                  </Tooltip>
                </div>
              </div> */}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const InfoCard = ({ title, children, icon, className = "" }) => (
    <Card
      className={`shadow-lg border border-white/10 hover:shadow-xl transition-all duration-300 backdrop-blur-md ${className}`}
      style={{
        background: 'rgba(30, 30, 40, 0.4)',
      }}
    >
      <CardBody className="p-4 sm:p-6">
        <div className="flex items-center gap-3 mb-4 sm:mb-6">
          <div className="p-2 rounded-xl bg-white/10 backdrop-blur-sm border border-white/20">
            {icon}
          </div>
          <h3 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-white">
            {title}
          </h3>
        </div>
        {children}
      </CardBody>
    </Card>
  );

  const StatCard = ({ icon, label, value, colorClass = "text-blue-500", subtitle = "", glowColor = "blue" }) => {
    const glowColors = {
      blue: "from-blue-500/20 to-cyan-500/20",
      green: "from-green-500/20 to-emerald-500/20",
      purple: "from-purple-500/20 to-pink-500/20",
      orange: "from-orange-500/20 to-amber-500/20",
    };

    return (
      <div className="group relative">
        {/* Animated glow effect */}
        <div className={`absolute -inset-0.5 bg-gradient-to-r ${glowColors[glowColor] || glowColors.blue} rounded-2xl blur opacity-0 group-hover:opacity-100 transition-all duration-500 animate-pulse`} />

        <div className="relative flex flex-col items-center justify-center p-4 backdrop-blur-xl bg-white/5 rounded-2xl border border-white/20 hover:bg-white/10 hover:border-white/40 hover:shadow-2xl transition-all duration-500 min-h-[100px] transform hover:scale-105 hover:-translate-y-1">
          {/* Icon with animated ring */}
          <div className={`relative p-3 rounded-xl bg-gradient-to-br from-white/10 to-white/5 shadow-lg ${colorClass} mb-3 border border-white/20`}>
            <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer" />
            {icon}
          </div>

          {/* Animated counter-style value */}
          <div className="text-2xl font-bold text-white mb-1 tracking-wide animate-fade-in">
            {value}
          </div>

          <span className="text-xs font-medium text-gray-300/80 text-center leading-tight">
            {label}
          </span>

          {subtitle && (
            <span className="text-[10px] text-gray-400/70 mt-1 opacity-0 group-hover:opacity-100 transition-opacity duration-300">{subtitle}</span>
          )}
        </div>
      </div>
    );
  };

  // Work Log Chart Component
  const WorkLogChart = () => {
    const recentLogs = getRecentWorkLog();
    const maxHours = Math.max(...recentLogs.map(log => log.totalHours || 0), 9);

    return (
      <div className="space-y-3">
        {recentLogs.map((log, index) => (
          <div key={log._id || index} className="flex items-center gap-3">
            <div className="text-xs font-medium text-gray-500 w-16">
              {moment(log.date).format("MMM DD")}
            </div>
            <div className="flex-1 bg-gray-100 dark:bg-gray-700 rounded-full h-6 relative overflow-hidden">
              <div
                className="bg-gradient-to-r from-blue-500 to-purple-500 h-full rounded-full transition-all duration-500 flex items-center justify-end pr-2"
                style={{ width: `${(log.totalHours / maxHours) * 100}%` }}
              >
                <span className="text-xs font-semibold text-white">
                  {log.totalHours}h
                </span>
              </div>
            </div>
            <Chip size="sm" color={log.totalHours >= 8 ? "success" : "warning"} variant="flat">
              {log.totalHours >= 8 ? "Full" : "Partial"}
            </Chip>
          </div>
        ))}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        <Card>
          <CardBody>
            <div className="space-y-4">
              <Skeleton className="h-56 sm:h-64 w-full rounded-xl" />
              <div className="flex flex-col sm:flex-row items-center space-y-4 sm:space-y-0 sm:space-x-6 -mt-16">
                <Skeleton className="h-32 w-32 sm:h-36 sm:w-36 rounded-full" />
                <div className="space-y-3 flex-1 w-full">
                  <Skeleton className="h-8 w-full sm:w-64 rounded-lg mx-auto sm:mx-0" />
                  <Skeleton className="h-4 w-3/4 sm:w-48 rounded-lg mx-auto sm:mx-0" />
                  <Skeleton className="h-4 w-1/2 sm:w-32 rounded-lg mx-auto sm:mx-0" />
                </div>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    );
  }

  const workLogStats = calculateWorkLogStats();

  return (
    <div className="min-h-screen bg-transparent">
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Main Profile Card with Glass Effect */}
        <Card className="shadow-2xl border border-white/10 overflow-hidden backdrop-blur-xl" style={{ background: 'rgba(20, 20, 30, 0.6)' }}>
          <CardBody className="p-0">
            <ProfileHeader />
          </CardBody>
        </Card>

        {/* ✨ Animated Stats Showcase - Hero Section */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-fade-in-up">
          <StatCard
            icon={<MdTrendingUp size={24} />}
            label="Profile Complete"
            value={`${calculateProfileCompletion()}%`}
            colorClass="text-purple-400"
            glowColor="purple"
          />
          <StatCard
            icon={<MdToday size={24} />}
            label="Years at Company"
            value={moment().diff(moment(profileData?.dateOfJoining), "years") || "< 1"}
            colorClass="text-orange-400"
            glowColor="orange"
          />
          <StatCard
            icon={<MdAccessTime size={24} />}
            label="Total Hours"
            value={`${workLogStats.totalHours}h`}
            colorClass="text-blue-400"
            glowColor="blue"
            subtitle={`${workLogStats.workingDays} days logged`}
          />
          <StatCard
            icon={<MdBarChart size={24} />}
            label="Avg Hours/Day"
            value={`${workLogStats.avgHours}h`}
            colorClass="text-green-400"
            glowColor="green"
          />
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
          {/* Personal Information - Takes up more space */}
          <div className="xl:col-span-3 space-y-6">
            <InfoCard
              title="Personal Information"
              icon={<MdPerson className="text-blue-600" size={22} />}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <Input
                  label="First Name"
                  value={profileData?.firstName || ""}
                  onChange={(e) => handleInputChange(e, "firstName")}
                  // disabled={mode === "view"}
                  disabled={true}
                  variant={mode === "view" ? "flat" : "bordered"}
                  className="w-full"
                  classNames={{
                    input: "text-gray-900 dark:text-white",
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                />
                <Input
                  label="Middle Name"
                  value={profileData?.middleName || ""}
                  onChange={(e) => handleInputChange(e, "middleName")}
                  // disabled={mode === "view"}
                  disabled={true}
                  variant={mode === "view" ? "flat" : "bordered"}
                  className="w-full"
                  classNames={{
                    input: "text-gray-900 dark:text-white",
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                />
                <Input
                  label="Last Name"
                  value={profileData?.lastName || ""}
                  onChange={(e) => handleInputChange(e, "lastName")}
                  // disabled={mode === "view"}
                  disabled={true}
                  variant={mode === "view" ? "flat" : "bordered"}
                  className="w-full"
                  classNames={{
                    input: "text-gray-900 dark:text-white",
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                />
                <Input
                  label="Email"
                  value={profileData?.email || ""}
                  onChange={(e) => handleInputChange(e, "email")}
                  // disabled={mode === "view"}
                  disabled={true}
                  variant={mode === "view" ? "flat" : "bordered"}
                  startContent={<MdEmail className="text-gray-400" size={18} />}
                  className="w-full sm:col-span-2"
                  classNames={{
                    input: "text-gray-900 dark:text-white",
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                />
                <Select
                  label="Gender"
                  selectedKeys={profileData?.gender ? [profileData.gender] : []}
                  onChange={handleGenderChange}
                  isDisabled={mode === "view"}
                  variant={mode === "view" ? "flat" : "bordered"}
                  startContent={
                    <MdPerson className="text-gray-400" size={18} />
                  }
                  className="w-full"
                  classNames={{
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                >
                  {gender.map((gen) => (
                    <SelectItem key={gen.key}>{gen.label}</SelectItem>
                  ))}
                </Select>
              </div>
            </InfoCard>

            <InfoCard
              title="Important Dates"
              icon={<MdCalendarToday className="text-green-600" size={22} />}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <DatePicker
                  label="Date of Joining"
                  value={
                    profileData?.dateOfJoining
                      ? parseDate(
                        moment(profileData.dateOfJoining).format(
                          "YYYY-MM-DD",
                        ),
                      )
                      : null
                  }
                  isDisabled={true}
                  variant="flat"
                  className="w-full"
                  classNames={{
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                />
                <DatePicker
                  label="Date of Confirmation"
                  value={
                    profileData?.dateOfConfirmation
                      ? parseDate(
                        moment(profileData.dateOfConfirmation).format(
                          "YYYY-MM-DD",
                        ),
                      )
                      : null
                  }
                  onChange={(e) => handleDateChange(e, "dateOfConfirmation")}
                  // isDisabled={mode === "view"}
                  isDisabled={true}
                  variant={mode === "view" ? "flat" : "bordered"}
                  className="w-full"
                  classNames={{
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                />
                <DatePicker
                  label="Date of Birth"
                  value={
                    profileData?.dateOfBirth
                      ? parseDate(
                        moment(profileData.dateOfBirth).format(
                          "YYYY-MM-DD",
                        ),
                      )
                      : null
                  }
                  onChange={(e) => handleDateChange(e ? e.toString() : null, "dateOfBirth")}
                  isDisabled={mode === "view"}
                  showMonthAndYearPickers
                  variant={mode === "view" ? "flat" : "bordered"}
                  className="w-full"
                  classNames={{
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                />
                <div className="sm:col-span-2 pt-2 border-t border-white/10 flex flex-col gap-2">
                  <span className="text-xs font-semibold text-gray-400">Celebration Preferences</span>
                  <div className="flex flex-wrap gap-4">
                    <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                      <input
                        type="checkbox"
                        className="rounded text-primary focus:ring-0"
                        checked={profileData?.celebrationPreferences?.showBirthday ?? true}
                        disabled={mode === "view"}
                        onChange={(e) =>
                          setProfileData({
                            ...profileData,
                            celebrationPreferences: {
                              ...profileData.celebrationPreferences,
                              showBirthday: e.target.checked,
                            },
                          })
                        }
                      />
                      Show Birthday on Celebrations Banner
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                      <input
                        type="checkbox"
                        className="rounded text-primary focus:ring-0"
                        checked={profileData?.celebrationPreferences?.allowWishes ?? true}
                        disabled={mode === "view"}
                        onChange={(e) =>
                          setProfileData({
                            ...profileData,
                            celebrationPreferences: {
                              ...profileData.celebrationPreferences,
                              allowWishes: e.target.checked,
                            },
                          })
                        }
                      />
                      Allow Colleagues to Send Wishes
                    </label>
                  </div>
                </div>
              </div>
            </InfoCard>

            {/* Work Information Section */}
            <InfoCard
              title="Work Information"
              icon={<MdBusiness className="text-purple-600" size={22} />}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Designation"
                  value={profileData?.designation || ""}
                  onChange={(e) => handleInputChange(e, "designation")}
                  // disabled={mode === "view"}
                  disabled={true}
                  variant={mode === "view" ? "flat" : "bordered"}
                  startContent={<MdWork className="text-gray-400" size={18} />}
                  className="w-full"
                  classNames={{
                    input: "text-gray-900 dark:text-white",
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                />
                <Input
                  label="Department"
                  value={profileData?.department || ""}
                  onChange={(e) => handleInputChange(e, "department")}
                  // disabled={mode === "view"}
                  disabled={true}
                  variant={mode === "view" ? "flat" : "bordered"}
                  startContent={
                    <MdBusiness className="text-gray-400" size={18} />
                  }
                  className="w-full"
                  classNames={{
                    input: "text-gray-900 dark:text-white",
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                />
                <Input
                  label="User Role"
                  value={profileData?.userRole || ""}
                  disabled={true}
                  variant="flat"
                  startContent={<MdVerified className="text-gray-400" size={18} />}
                  className="w-full"
                  classNames={{
                    input: "text-gray-900 dark:text-white",
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                />
                <Input
                  label="Employee ID"
                  value={profileData?.id || profileData?._id || ""}
                  disabled={true}
                  variant="flat"
                  startContent={<MdAssignment className="text-gray-400" size={18} />}
                  className="w-full"
                  classNames={{
                    input: "text-gray-900 dark:text-white font-mono text-sm",
                    label: "text-gray-600 dark:text-gray-300",
                  }}
                />
              </div>
            </InfoCard>

            {/* Work Log Analytics Section */}
            {/* {profileData?.workLog && profileData.workLog.length > 0 && (
              <InfoCard
                title="Work Log Analytics"
                icon={<MdShowChart className="text-indigo-600" size={22} />}
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div>
                    <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                      <MdTimeline size={16} />
                      Recent Work Hours (Last 7 Days)
                    </h4>
                    <WorkLogChart />
                  </div>
                  <div className="space-y-4">
                    <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                      <MdBarChart size={16} />
                      Work Statistics
                    </h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-gradient-to-r from-blue-50 to-cyan-50 dark:from-blue-900/20 dark:to-cyan-900/20 p-3 rounded-lg border border-blue-100 dark:border-blue-800">
                        <div className="text-2xl font-bold text-blue-600 mb-1">
                          {workLogStats.totalHours}
                        </div>
                        <div className="text-xs text-gray-600 dark:text-gray-400">
                          Total Hours
                        </div>
                      </div>
                      <div className="bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 p-3 rounded-lg border border-green-100 dark:border-green-800">
                        <div className="text-2xl font-bold text-green-600 mb-1">
                          {workLogStats.avgHours}
                        </div>
                        <div className="text-xs text-gray-600 dark:text-gray-400">
                          Avg Hours/Day
                        </div>
                      </div>
                      <div className="bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-900/20 dark:to-pink-900/20 p-3 rounded-lg border border-purple-100 dark:border-purple-800">
                        <div className="text-2xl font-bold text-purple-600 mb-1">
                          {workLogStats.workingDays}
                        </div>
                        <div className="text-xs text-gray-600 dark:text-gray-400">
                          Working Days
                        </div>
                      </div>
                      <div className="bg-gradient-to-r from-orange-50 to-red-50 dark:from-orange-900/20 dark:to-red-900/20 p-3 rounded-lg border border-orange-100 dark:border-orange-800">
                        <div className="text-2xl font-bold text-orange-600 mb-1">
                          {Math.round((workLogStats.totalHours / 160) * 100)}%
                        </div>
                        <div className="text-xs text-gray-600 dark:text-gray-400">
                          Monthly Target
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </InfoCard>
            )} */}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Desktop Quick Stats */}
            <div className="hidden lg:block">
              <InfoCard
                title="Quick Stats"
                icon={<MdAssignment className="text-purple-600" size={22} />}
              >
                <div className="space-y-3">
                  {/* <StatCard
                    icon={<MdAccessTime size={18} />}
                    label="Total Hours Logged"
                    value={`${workLogStats.totalHours}h`}
                    colorClass="text-blue-600"
                    subtitle={`${workLogStats.workingDays} days tracked`}
                  /> */}
                  {/* <StatCard
                    icon={<MdSchedule size={18} />}
                    label="Avg Hours/Day"
                    value={`${workLogStats.avgHours}h`}
                    colorClass="text-green-600"
                  /> */}
                  <StatCard
                    icon={<MdTrendingUp size={18} />}
                    label="Profile Complete"
                    value={`${calculateProfileCompletion()}%`}
                    colorClass="text-purple-600"
                  />
                  <StatCard
                    icon={<MdToday size={18} />}
                    label="Years at Company"
                    value={
                      moment().diff(
                        moment(profileData?.dateOfJoining),
                        "years",
                      ) || "< 1"
                    }
                    colorClass="text-orange-600"
                  />
                </div>
              </InfoCard>
            </div>

            {/* Recent Work Log */}
            {/* {profileData?.workLog && profileData.workLog.length > 0 && (
              <InfoCard
                title="Recent Activity"
                icon={<MdEventNote className="text-green-600" size={22} />}
              >
                <div className="space-y-3">
                  {getRecentWorkLog().slice(0, 5).map((log, index) => (
                    <div
                      key={log._id || index}
                      className="group p-3 bg-gradient-to-r from-gray-50 via-blue-50 to-purple-50 dark:from-gray-800 dark:via-blue-900/20 dark:to-purple-900/20 rounded-lg border border-gray-100 dark:border-gray-700 hover:shadow-md transition-all duration-200"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`w-3 h-3 rounded-full ${
                            log.totalHours >= 8 ? 'bg-green-500' : 
                            log.totalHours >= 6 ? 'bg-yellow-500' : 'bg-red-500'
                          }`}></div>
                          <span className="text-sm font-medium text-gray-900 dark:text-white">
                            {moment(log.date).format("MMM DD, YYYY")}
                          </span>
                        </div>
                        <Chip
                          size="sm"
                          color={log.totalHours >= 8 ? "success" : "warning"}
                          variant="flat"
                          className="font-semibold"
                        >
                          {log.totalHours}h
                        </Chip>
                      </div>
                      <div className="mt-2">
                        <Progress 
                          value={(log.totalHours / 9) * 100}
                          size="sm"
                          color={log.totalHours >= 8 ? "success" : "warning"}
                          className="opacity-70"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </InfoCard>
            )} */}

            {/* Project Ownership */}
            {profileData?.projectOwnerShipName?.length > 0 && (
              <InfoCard
                title="Project Ownership"
                icon={<MdWorkspaces className="text-orange-600" size={22} />}
              >
                <div className="space-y-3">
                  {profileData?.projectOwnerShipName?.map((project, index) => (
                    <div
                      key={index}
                      className="group p-4 bg-gradient-to-r from-blue-50 via-purple-50 to-pink-50 dark:from-blue-900/20 dark:via-purple-900/20 dark:to-pink-900/20 rounded-xl border border-blue-100 dark:border-blue-800 hover:shadow-md transition-all duration-200 hover:scale-[1.02]"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-3 h-3 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full group-hover:scale-110 transition-transform"></div>
                        <span className="text-sm font-medium text-gray-900 dark:text-white flex-1">
                          {project}
                        </span>
                        <Chip
                          size="sm"
                          color="primary"
                          variant="flat"
                          className="opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          Active
                        </Chip>
                      </div>
                    </div>
                  ))}
                </div>
              </InfoCard>
            )}
          </div>
        </div>

        {/* Avatar Change Modal */}
        <Modal isOpen={isOpen} onOpenChange={onOpenChange} size="lg">
          <ModalContent>
            {(onClose) => (
              <>
                <ModalHeader className="flex flex-col gap-1">
                  <h3 className="text-xl font-semibold">
                    Customize Your Avatar
                  </h3>
                  <p className="text-sm text-gray-500">
                    Choose a color theme for your profile
                  </p>
                </ModalHeader>
                <ModalBody>
                  <div className="space-y-6">
                    <div className="text-center">
                      <Avatar
                        className="w-24 h-24 mx-auto shadow-lg ring-4 ring-white"
                        style={{ backgroundColor: selectedColor }}
                        name={profileData?.initials}
                        classNames={{
                          name: "text-2xl font-bold text-white",
                        }}
                      />
                      <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">
                        Your avatar is generated from your initials: {profileData?.initials}
                      </p>
                    </div>

                    <div>
                      <div className="flex items-center gap-2 mb-3">
                        <MdColorLens className="text-gray-600" size={20} />
                        <span className="font-medium text-gray-900 dark:text-white">
                          Choose Color Theme
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-3">
                        {profileColors.map((color, index) => (
                          <button
                            key={index}
                            onClick={() => setSelectedColor(color)}
                            className={`w-12 h-12 rounded-full border-4 transition-all duration-200 hover:scale-110 ${selectedColor === color
                              ? "border-gray-900 dark:border-white shadow-lg scale-110"
                              : "border-gray-200 dark:border-gray-600 hover:border-gray-400"
                              }`}
                            style={{ backgroundColor: color }}
                          >
                            {selectedColor === color && (
                              <div className="w-full h-full flex items-center justify-center">
                                <MdStar className="text-white text-lg drop-shadow-md" />
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </ModalBody>
                <ModalFooter>
                  <Button color="danger" variant="light" onPress={onClose}>
                    Cancel
                  </Button>
                  <Button
                    color="primary"
                    onPress={() => {
                      setProfileData({ ...profileData, color: selectedColor });
                      onClose();
                    }}
                    className="font-medium"
                  >
                    Apply Changes
                  </Button>
                </ModalFooter>
              </>
            )}
          </ModalContent>
        </Modal>
      </div>
    </div>
  );
}

export default ProfilePage;
