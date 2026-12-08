"use client";
import {
  EyeFilledIcon,
  EyeSlashFilledIcon,
  SelectorIcon,
} from "@/app/utilities/icons";
import { Button } from "@heroui/button";
import {
  Checkbox,
  DatePicker,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Spinner,
} from "@heroui/react";
import moment from "moment";
import { useEffect, useState, useMemo, useRef } from "react";
import { MdLockOutline } from "react-icons/md";
import { parseDate } from "@internationalized/date";
import { PostCall, PutCall, GetCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import { heroUiDateFormatter } from "@/app/utilities/globalFunctions";
import { sha256 } from "js-sha256";
import toast from "react-hot-toast";
import { Camera } from "lucide-react";
import { usePhotoOf } from "@/app/hooks/usePeoplePhotos";
import ProfilePhotoEditor from "@/app/components/people/ProfilePhotoEditor";

export function capitalizeFirstLetter(val) {
  if (!val) return "";
  return String(val).charAt(0).toUpperCase() + String(val).slice(1);
}


const ROLES = [
  { label: "Admin", key: "Admin" },
  { label: "Super", key: "Super" },
  { label: "User", key: "employee" },
];

/** A titled block of fields in the Add/Edit Employee window (module level so inputs keep focus). */
function Section({ title, hint, children }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2 border-b border-default-100 pb-1.5">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-default-500">{title}</h3>
        {hint && <span className="text-[11px] text-default-400">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

const AddEmployeeModal = ({
  isOpen,
  onClose,
  For,
  employee,
  setSelectedEmployee,
  reLoad,
}) => {
  const colorInputRef = useRef(null);
  const [isVisible, setIsVisible] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [dateOfJoining, setDateOfJoining] = useState(null);
  const [dateOfConfirmation, setDateOfConfirmation] = useState(null);
  const [dateOfBirth, setDateOfBirth] = useState(null);
  const [userDetails, setUserDetails] = useState({
    role: "employee"
  });

  // ✅ Dynamic Teams, Designations, Clients and Departments
  const [teams, setTeams] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [clients, setClients] = useState([]);
  const [loadingData, setLoadingData] = useState(false);

  const user = useSelector((state) => state.user.user);

  // Profile photo (edit only — a new employee needs an id first). The photo editor opens on its own,
  // so this window steps aside while it's open (two focus-trapping dialogs would fight).
  const photoOf = usePhotoOf();
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoOverride, setPhotoOverride] = useState(null);
  useEffect(() => { setPhotoOverride(null); setPhotoOpen(false); }, [employee?._id, isOpen]);
  const canPhoto = For === "edit" && !!employee?._id;
  const photo = photoOverride !== null ? photoOverride : (employee ? photoOf(employee) : null);

  const isSuper = user?.userRole === "Super" || user?.userRole === "Super Developer";

  // ✅ Fetch Dropdown Data when modal opens
  useEffect(() => {
    const fetchDropdownData = async () => {
      if (!isOpen || !user?.token) return;

      setLoadingData(true);
      try {
        const [teamsResult, desigResult, clientResult, deptResult] = await Promise.allSettled([
          GetCall("v1/teams", "", user.token),
          GetCall("designation", "", user.token),
          PostCall("client/get-all-clients-v2", { limit: 1000, filter: "all" }, user.token),
          GetCall("department", "", user.token)
        ]);

        // Process Teams
        if (teamsResult.status === 'fulfilled' && teamsResult.value?.status === 200 && teamsResult.value?.data?.teams) {
          setTeams(teamsResult.value.data.teams.map(t => ({ label: t.name, key: t.name, _id: t._id })));
        }

        // Process Designations
        if (desigResult.status === 'fulfilled' && desigResult.value?.status === 200 && desigResult.value?.data?.designations) {
          setDesignations(desigResult.value.data.designations.map(d => ({
            label: d.name,
            key: d.name,
            _id: d._id,
            color: d.color,
            level: d.level
          })));
        }

        // Process Departments
        if (deptResult.status === 'fulfilled' && deptResult.value?.status === 200 && deptResult.value?.data?.departments) {
          setDepartments(deptResult.value.data.departments.map(d => ({
            label: d.name,
            key: d._id, // Use ID as key for departmentId mapping
            name: d.name
          })));
        }

        // Process Clients
        if (clientResult.status === 'fulfilled' && (clientResult.value?.data?.clients || clientResult.value?.data?.data)) {
          const clientDataList = clientResult.value.data.clients || clientResult.value.data.data;
          const uniqueClients = [];
          const seen = new Set();
          for (const c of clientDataList) {
            if (c.name && !seen.has(c.name)) {
              seen.add(c.name);
              uniqueClients.push({ label: c.name, key: c.name, _id: c._id });
            }
          }
          setClients(uniqueClients);
        }

      } catch (error) {
        console.error("Error fetching dropdown data:", error);
        toast.error("Failed to load dropdown data");
      } finally {
        setLoadingData(false);
      }
    };

    fetchDropdownData();
  }, [isOpen, user?.token]);

  useEffect(() => {
    if (For === "edit" && employee) {
      setUserDetails({
        firstName: capitalizeFirstLetter(employee?.firstName),
        lastName: capitalizeFirstLetter(employee?.lastName),
        middleName: capitalizeFirstLetter(employee?.middleName),
        email: employee?.email,
        role: employee?.userRole,
        assignedClients: employee?.assignedClients || [],
        designation: employee?.designation,
        gender: employee?.gender,
        department: employee?.department,
        departmentId: employee?.departmentId,
        dateOfJoining: employee?.dateOfJoining,
        dateOfConfirmation: employee?.dateOfConfirmation,
        dateOfBirth: employee?.dateOfBirth,
        initial: employee?.initials,
        color: employee?.color || "",
      });

      if (employee.dateOfConfirmation) {
        setDateOfConfirmation(
          parseDate(moment(employee.dateOfConfirmation).format("YYYY-MM-DD")),
        );
      }
      if (employee?.dateOfJoining) {
        setDateOfJoining(
          parseDate(moment(employee.dateOfJoining).format("YYYY-MM-DD")),
        );
      }
      if (employee?.dateOfBirth) {
        setDateOfBirth(
          parseDate(moment(employee.dateOfBirth).format("YYYY-MM-DD")),
        );
      }
    }
  }, [For, employee]);

  const [recommendedColors, setRecommendedColors] = useState([]);
  const [loadingColors, setLoadingColors] = useState(false);

  useEffect(() => {
    const fetchRecommendedColors = async () => {
      if (!isOpen || !user?.token) return;
      setLoadingColors(true);
      try {
        const res = await GetCall(`user/colors/recommended?excludeUserId=${employee?._id || ""}`, "", user.token);
        if (res?.status === 200 && Array.isArray(res.data?.data)) {
          setRecommendedColors(res.data.data);
          if (For === "add") {
            setUserDetails(prev => ({
              ...prev,
              color: res.data.data[0] || "#FF6B6B"
            }));
          }
        }
      } catch (error) {
        console.error("Error fetching recommended colors:", error);
      } finally {
        setLoadingColors(false);
      }
    };

    if (isOpen) {
      fetchRecommendedColors();
      if (For === "add") {
        setDateOfJoining(null);
        setDateOfConfirmation(null);
        setDateOfBirth(null);
      }
    }
  }, [For, isOpen, employee?._id, user?.token]);

  const getInitials = () => {
    const first = userDetails.firstName?.trim().charAt(0) || "";
    const middle = userDetails.middleName?.trim().charAt(0) || "";
    const last = userDetails.lastName?.trim().charAt(0) || "";
    const combined = (first + middle + last).toUpperCase();
    return combined || "EMP";
  };

  const toggleVisibility = () => setIsVisible(!isVisible);

  const handelGender = (gender) => {
    setUserDetails({ ...userDetails, gender });
  };

  const handelOnClose = () => {
    setSelectedEmployee(null);
    setUserDetails({});
    setDateOfJoining(null);
    setDateOfConfirmation(null);
    setDateOfBirth(null);
    onClose();
  };
  const handelAddEmployee = async () => {
    try {
      const obj = {
        firstName: capitalizeFirstLetter(userDetails?.firstName),
        lastName: capitalizeFirstLetter(userDetails?.lastName),
        middleName: capitalizeFirstLetter(userDetails?.middleName),
        email: userDetails?.email,
        password: sha256(userDetails?.password),
        department: userDetails?.department,
        departmentId: userDetails?.departmentId,
        userRole: userDetails?.role,
        assignedClients: userDetails?.assignedClients || [],
        gender: userDetails?.gender,
        dateOfJoining: heroUiDateFormatter(dateOfJoining, "save"),
        dateOfConfirmation: dateOfConfirmation === null ? null : heroUiDateFormatter(dateOfConfirmation, "save"),
        dateOfBirth: dateOfBirth === null ? null : heroUiDateFormatter(dateOfBirth, "save"),
        designation: userDetails?.designation,
        color: userDetails?.color,
        createdBy: user._id,
      };
      const res = await PostCall("user", obj, user.token);
      if (res === undefined) {

      } else if (res.status === 201) {
        reLoad();
        handelOnClose();
      } else if (res.status === 200) {
        reLoad();
        handelOnClose();
      }
    } catch (e) {
      console.log("Error adding employee:", e);
    }
  };

  const handelUpdateEmployee = async () => {
    try {
      const obj = {
        id: employee._id,
        firstName: userDetails.firstName,
        middleName: userDetails.middleName,
        lastName: userDetails.lastName,
        email: userDetails.email,
        department: userDetails.department,
        departmentId: userDetails.departmentId,
        gender: userDetails.gender,
        color: userDetails.color,
        userRole: userDetails.role,
        assignedClients: userDetails.assignedClients || [],
        dateOfJoining: dateOfJoining === null ? null : heroUiDateFormatter(dateOfJoining, "save"),
        dateOfConfirmation: dateOfConfirmation === null ? null : heroUiDateFormatter(dateOfConfirmation, "save"),
        dateOfBirth: dateOfBirth === null ? null : heroUiDateFormatter(dateOfBirth, "save"),
        designation: userDetails.designation,
        updatedBy: user._id,
      };

      // ✅ Only include password if user entered a new one
      if (userDetails.password && userDetails.password.trim() !== "") {
        obj.password = sha256(userDetails.password);
      }

      await PutCall("user", obj, user.token);
      reLoad();
      handelOnClose();
    } catch (error) {
      console.log("Error updating employee:", error);
    }
  };
  console.log('userDetails======>', userDetails)
  const isButtonDisabled = useMemo(() => {
    const baseValidation = !(
      userDetails.firstName &&
      userDetails.lastName &&
      userDetails.email &&
      userDetails.role &&
      userDetails.designation &&
      dateOfJoining &&
      userDetails.gender
    );

    // For add mode, also require password
    if (For === "add") {
      return baseValidation || !userDetails.password || userDetails.password.length < 4;
    }

    return baseValidation;
  }, [
    userDetails.firstName,
    userDetails.lastName,
    userDetails.email,
    userDetails.role,
    userDetails.designation,
    userDetails.password,
    dateOfJoining,
    userDetails.gender,
    For
  ]);

  const handleInputChange = (field, value) => {
    setUserDetails({
      ...userDetails,
      [field]: value,
    });
  };

  const fullName = [userDetails.firstName, userDetails.middleName, userDetails.lastName].filter(Boolean).join(" ");
  const avatarBg = `linear-gradient(135deg, ${userDetails.color || '#3B82F6'}, ${userDetails.color ? `${userDetails.color}cc` : '#06B6D4'})`;

  return (
    <>
    <Modal
      backdrop={"blur"}
      isOpen={isOpen && !photoOpen}
      onClose={handelOnClose}
      size="5xl"
      scrollBehavior="inside"
      classNames={{ base: "max-h-[92vh]", body: "py-5 px-6" }}
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex flex-col gap-0.5 border-b border-default-100">
              <span className="text-lg font-bold">{For === "add" ? "Add Employee" : "Edit Employee"}</span>
              <span className="text-xs font-normal text-default-500">
                {For === "add" ? "Create the account; a photo can be added once it exists." : "Changes are saved when you press Update."}
              </span>
            </ModalHeader>
            <ModalBody>
              <div className="grid grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)] gap-6">
                {/* ── Left: identity ─────────────────────────────────────── */}
                <aside className="flex flex-col items-center gap-4 md:sticky md:top-0 self-start rounded-2xl border border-default-100 bg-default-50 p-5">
                  <div className="relative">
                    <div
                      className="relative overflow-hidden w-40 h-40 rounded-full flex items-center justify-center text-white font-bold text-5xl shadow-lg ring-4 ring-white dark:ring-default-100"
                      style={{ background: avatarBg }}
                    >
                      {photo ? <img src={photo} alt="" className="absolute inset-0 w-full h-full object-cover" /> : getInitials()}
                    </div>
                    {canPhoto && (
                      <button
                        type="button"
                        onClick={() => setPhotoOpen(true)}
                        className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-primary text-white shadow-md inline-flex items-center justify-center hover:scale-105 transition-transform ring-2 ring-white"
                        title={photo ? "Change photo" : "Add photo"}
                        aria-label={photo ? "Change photo" : "Add photo"}
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="text-center min-w-0 w-full">
                    <p className="text-base font-bold truncate" title={fullName}>{fullName || (For === "add" ? "New employee" : "—")}</p>
                    <p className="text-xs text-default-500 truncate">{[userDetails.designation, userDetails.department].filter(Boolean).join(" · ") || "No role yet"}</p>
                  </div>
                  {canPhoto ? (
                    <Button size="sm" variant="flat" color="primary" className="w-full" startContent={<Camera className="w-3.5 h-3.5" />} onPress={() => setPhotoOpen(true)}>
                      {photo ? "Change or remove photo" : "Add photo"}
                    </Button>
                  ) : (
                    <p className="text-[11px] text-default-400 text-center">Add a photo after the employee is created.</p>
                  )}

                  {/* Avatar colour */}
                  <div className="flex flex-col gap-2 w-full pt-3 border-t border-default-200">
                    <label className="text-xs font-semibold text-default-600">Avatar colour</label>
                    <div className="flex flex-wrap gap-2 items-center">
                      {loadingColors ? (
                        <span className="text-xs text-default-400">Calculating...</span>
                      ) : recommendedColors.length > 0 ? (
                        recommendedColors.map((color) => (
                          <button
                            key={color}
                            type="button"
                            className={`w-7 h-7 rounded-full border-2 transition-all hover:scale-110 flex items-center justify-center ${userDetails.color === color ? "border-default-850 scale-105 shadow-md" : "border-transparent"}`}
                            style={{ backgroundColor: color }}
                            onClick={() => handleInputChange("color", color)}
                            title="Unique recommended colour"
                          >
                            {userDetails.color === color && <span className="w-1.5 h-1.5 rounded-full bg-white shadow-sm" />}
                          </button>
                        ))
                      ) : (
                        <span className="text-xs text-default-400">No suggestions</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="px-2.5 py-1 text-xs rounded-lg border-2 border-dashed border-default-400 flex items-center gap-1.5 hover:border-default-600 transition-colors bg-default-100 hover:bg-default-200"
                        onClick={() => colorInputRef.current?.click()}
                      >
                        <span className="w-3 h-3 rounded-full border border-default-300" style={{ backgroundColor: userDetails.color || '#3B82F6' }} />
                        Custom
                      </button>
                      <input
                        ref={colorInputRef}
                        type="color"
                        value={userDetails.color || "#3B82F6"}
                        onChange={(e) => handleInputChange("color", e.target.value)}
                        className="opacity-0 w-0 h-0 absolute"
                      />
                      <Input
                        size="sm"
                        aria-label="Colour hex code"
                        placeholder="#HEXCODE"
                        value={userDetails.color || ""}
                        onChange={(e) => handleInputChange("color", e.target.value)}
                        className="flex-1"
                      />
                    </div>
                  </div>
                </aside>

                {/* ── Right: details ─────────────────────────────────────── */}
                <div className="flex flex-col gap-6 min-w-0">
                  <Section title="Personal">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <Input label="First name" size="md" type="text" value={userDetails.firstName || ""} onChange={(e) => handleInputChange("firstName", e.target.value)} />
                      <Input label="Middle name" size="md" type="text" value={userDetails.middleName || ""} onChange={(e) => handleInputChange("middleName", e.target.value)} />
                      <Input label="Last name" size="md" type="text" value={userDetails.lastName || ""} onChange={(e) => handleInputChange("lastName", e.target.value)} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-3 items-center">
                      <Input label="Email" size="md" type="email" value={userDetails.email || ""} onChange={(e) => handleInputChange("email", e.target.value)} />
                      <div className="flex flex-row gap-3 px-1" role="group" aria-label="Gender">
                        <Checkbox onChange={() => handelGender("male")} isSelected={userDetails.gender === "male"} color="primary">Male</Checkbox>
                        <Checkbox onChange={() => handelGender("female")} isSelected={userDetails.gender === "female"} color="danger">Female</Checkbox>
                      </div>
                    </div>
                  </Section>

                  <Section title="Work">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <Select
                        aria-label="Department"
                        label="Department"
                        placeholder={loadingData ? "Loading..." : "Select Department"}
                        size="md"
                        selectedKeys={userDetails.departmentId ? [userDetails.departmentId] : []}
                        onChange={(e) => {
                          const dept = departments.find(d => d.key === e.target.value);
                          setUserDetails({
                            ...userDetails,
                            departmentId: e.target.value,
                            department: dept ? dept.name : ""
                          });
                        }}
                        isRequired
                        isDisabled={loadingData}
                      >
                        {departments.map((item) => (
                          <SelectItem key={item.key}>{item.label}</SelectItem>
                        ))}
                      </Select>
                      <Select
                        aria-label="Designation"
                        label="Designation"
                        placeholder={loadingData ? "Loading..." : "Select Designation"}
                        size="md"
                        selectedKeys={userDetails.designation ? [userDetails.designation] : []}
                        onChange={(e) => handleInputChange("designation", e.target.value)}
                        isRequired
                        isDisabled={loadingData}
                      >
                        {designations.length > 0 ? (
                          designations.map((item) => (
                            <SelectItem key={item.key} startContent={
                              <span className="w-2 h-2 rounded-full inline-block mr-1" style={{ backgroundColor: item.color || "#3498DB" }} />
                            }>
                              {item.label}
                            </SelectItem>
                          ))
                        ) : (
                          <SelectItem key="no-designations" isDisabled>No designations found</SelectItem>
                        )}
                      </Select>
                      <Select
                        aria-label="Role"
                        label="Access role"
                        placeholder="Role"
                        size="md"
                        selectedKeys={userDetails?.role ? [userDetails.role] : []}
                        onChange={(e) => handleInputChange("role", e.target.value)}
                        isDisabled={!isSuper}
                        description={!isSuper ? "Only Super users can change this" : undefined}
                      >
                        {ROLES.map((item) => (
                          <SelectItem key={item.key}>{item.label}</SelectItem>
                        ))}
                      </Select>
                    </div>
                    {(userDetails?.role === "Admin" || isSuper) && (
                      <Select
                        aria-label="Assigned Clients"
                        label="Assigned Clients"
                        placeholder={loadingData ? "Loading..." : (clients.length === 0 ? "No clients found in DB" : `Select from ${clients.length} clients`)}
                        size="md"
                        selectionMode="multiple"
                        selectedKeys={new Set(userDetails.assignedClients || [])}
                        onSelectionChange={(keys) => handleInputChange("assignedClients", Array.from(keys))}
                        isDisabled={loadingData}
                        className="w-full"
                      >
                        {clients.map((client) => (
                          <SelectItem key={client.key}>{client.label}</SelectItem>
                        ))}
                      </Select>
                    )}
                  </Section>

                  <Section title="Dates">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <DatePicker onChange={setDateOfJoining} label={"Date of Joining"} size="md" value={dateOfJoining} selectorIcon={<SelectorIcon />} />
                      <DatePicker onChange={setDateOfConfirmation} label={"Date of Confirmation"} size="md" value={dateOfConfirmation} selectorIcon={<SelectorIcon />} />
                      <DatePicker onChange={setDateOfBirth} label={"Date of Birth (Birthday)"} size="md" value={dateOfBirth} selectorIcon={<SelectorIcon />} showMonthAndYearPickers />
                    </div>
                  </Section>

                  <Section title="Account" hint={For === "edit" ? "Leave empty to keep the current password" : null}>
                    <Input
                      label={For === "edit" ? "New password" : "Password"}
                      value={userDetails.password || ""}
                      onChange={(e) => handleInputChange("password", e.target.value)}
                      size="md"
                      startContent={<MdLockOutline className="text-xl text-default-400 pointer-events-none flex-shrink-0" />}
                      endContent={
                        <button aria-label="toggle password visibility" className="focus:outline-none" type="button" onClick={toggleVisibility}>
                          {isVisible ? (
                            <EyeSlashFilledIcon className="text-2xl text-default-400 pointer-events-none" />
                          ) : (
                            <EyeFilledIcon className="text-2xl text-default-400 pointer-events-none" />
                          )}
                        </button>
                      }
                      type={isVisible ? "text" : "password"}
                      className="sm:max-w-md"
                    />
                  </Section>
                </div>
              </div>
            </ModalBody>
            <ModalFooter className="border-t border-default-100">
              <Button
                isLoading={deleteLoading}
                color="danger"
                variant="light"
                onPress={handelOnClose}
              >
                Close
              </Button>
              {For === "add" ? (
                <Button
                  isDisabled={isButtonDisabled}
                  color="primary"
                  onPress={handelAddEmployee}
                >
                  Add
                </Button>
              ) : (
                <Button
                  isDisabled={isButtonDisabled}
                  color="primary"
                  onPress={handelUpdateEmployee}
                >
                  Update
                </Button>
              )}
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
    {canPhoto && (
      <ProfilePhotoEditor
        employeeId={employee._id}
        name={fullName}
        hasPhoto={!!photo}
        open={photoOpen}
        onOpenChange={setPhotoOpen}
        onSaved={(url) => { setPhotoOverride(url || ""); reLoad?.(); }}
      />
    )}
    </>
  );
};

export default AddEmployeeModal;
