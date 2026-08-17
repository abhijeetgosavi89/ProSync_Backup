"use client";
import { Button } from "@heroui/button";
import {
  addToast,
  Autocomplete,
  AutocompleteItem,
  DatePicker,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Textarea,
  Chip,
  Divider,
  Spinner,
} from "@heroui/react";
import { useEffect, useMemo, useState } from "react";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import { heroUiDateFormatter } from "@/app/utilities/globalFunctions";
import moment from "moment";
import { parseDate } from "@internationalized/date";
import { useTheme } from "@/app/components/ThemeProvider";
import {
  Calendar,
  Building2,
  FolderKanban,
  Hash,
  FileText,
  Tag,
  Users,
  Briefcase,
  Sparkles
} from "lucide-react";

const AddProject = ({
  isOpen,
  onClose,
  For,
  selectedProject,
  setSelectedProject,
  reLoad,
}) => {
  const user = useSelector((state) => state.user.user);
  const { theme, currentColors } = useTheme();
  const isDark = theme === "dark";

  const [projectDetails, setProjectDetails] = useState({
    projectName: "",
    projectNumber: "",
    clientName: "",
    clientId: "",
    clientDepartment: "",
    projectType: "",
    date: parseDate(moment().format("YYYY-MM-DD")),
    client: null,
    department: "",
    type: "",
    description: "",
  });
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [client, setClient] = useState([]);
  const [teams, setTeams] = useState([]);
  const [orderTypes, setOrderTypes] = useState([]);
  const [currentClientDepartment, setCurrentClientDepartment] = useState([]);

  // Get primary color from theme
  const primaryColor = currentColors?.primary
    ? `hsl(${currentColors.primary})`
    : "#3B82F6";

  // Theme-aware styles
  const styles = {
    modal: isDark
      ? "bg-gray-900 border-white/10"
      : "bg-white border-gray-200",
    header: isDark
      ? "border-white/10"
      : "border-gray-200",
    text: isDark
      ? "text-white"
      : "text-gray-900",
    textSecondary: isDark
      ? "text-gray-400"
      : "text-gray-600",
    input: isDark
      ? "bg-white/5 border-white/10"
      : "bg-gray-50 border-gray-200",
    section: isDark
      ? "bg-white/5 border-white/10"
      : "bg-gray-50 border-gray-100",
  };

  // Fetch dropdown data when modal opens
  useEffect(() => {
    if (isOpen) {
      fetchDropdownData();
      getClient();

      // Reset form when adding
      if (For === "add") {
        setProjectDetails({
          projectName: "",
          projectNumber: "",
          clientName: "",
          clientId: "",
          clientDepartment: "",
          projectType: "",
          date: parseDate(moment().format("YYYY-MM-DD")),
          client: null,
          department: "",
          type: "",
          description: "",
        });
        setCurrentClientDepartment([]);
      }
    }
  }, [isOpen]);

  // Fetch Teams and Order Types
  const fetchDropdownData = async () => {
    if (!user?.token) return;
    setLoadingData(true);

    try {
      // Fetch Teams
      const teamsRes = await GetCall("v1/teams", "", user.token);
      if (teamsRes.status === 200 && teamsRes.data.teams) {
        setTeams(teamsRes.data.teams);
      }

      // Fetch Order Types
      const orderTypesRes = await GetCall("v1/order-types", "", user.token);
      if (orderTypesRes.status === 200 && orderTypesRes.data.orderTypes) {
        setOrderTypes(orderTypesRes.data.orderTypes.filter(ot => ot.isActive));
      }
    } catch (error) {
      console.error("Error fetching dropdown data:", error);
    } finally {
      setLoadingData(false);
    }
  };

  // Load edit data
  useEffect(() => {
    if (For === "edit" && selectedProject && client.length > 0) {
      const clientData =
        typeof selectedProject.clientId === "object"
          ? selectedProject.clientId
          : client.find((c) => c._id === selectedProject.clientId);

      setProjectDetails({
        projectName: selectedProject?.projectName || "",
        projectNumber: selectedProject?.projectNumber || "",
        department: selectedProject?.clientDepartment || "",
        description: selectedProject?.description || "",
        date: parseDate(
          moment(selectedProject?.projectDate || new Date()).format("YYYY-MM-DD")
        ),
        client: clientData
          ? {
            name: clientData?.name || selectedProject?.clientName,
            _id: clientData?._id || selectedProject?.clientId,
          }
          : null,
        type: selectedProject?.projectType || "",
        id: selectedProject?._id,
      });

      if (clientData?._id) {
        loadClientDepartments(clientData._id, selectedProject?.clientDepartment);
      }
    }
  }, [For, selectedProject, client]);

  const loadClientDepartments = async (clientId, preSelectedDepartment = null) => {
    if (!clientId) return;

    try {
      const payload = { id: clientId };
      const res = await PostCall("client-department", payload, user.token);

      if (res.status === 200 || res.status === 304) {
        const departments = res?.data?.data || res?.data || [];
        setCurrentClientDepartment(departments);

        if (preSelectedDepartment && departments.includes(preSelectedDepartment)) {
          setProjectDetails((prev) => ({
            ...prev,
            department: preSelectedDepartment,
          }));
        }
      } else {
        setCurrentClientDepartment([]);
      }
    } catch (error) {
      console.log("Error loading client departments:", error);
      setCurrentClientDepartment([]);
    }
  };

  const handelAddProject = async () => {
    setLoading(true);
    try {
      let formattedDate = formatDate(projectDetails.date);

      let obj = {
        projectDate: formattedDate,
        projectName: projectDetails.projectName,
        projectNumber: projectDetails.projectNumber,
        clientName: projectDetails.client?.name || "",
        clientId: projectDetails.client?._id || "",
        clientDepartment: projectDetails.department,
        projectType: projectDetails.type,
        description: projectDetails.description || "",
        createdBy: user._id,
      };

      let res = await PostCall("project", obj, user.token);
      if (res?.status === 201) {
        addToast({
          title: "Project Added Successfully",
          color: "primary",
        });
        reLoad();
        handelOnClose();
      }
    } catch (e) {
      console.log(e);
      const errorMsg = e.response?.data?.message || e.message || "Failed to add project";
      addToast({
        title: "Error",
        description: errorMsg,
        color: "danger",
      });
    } finally {
      setLoading(false);
    }
  };

  const getClient = async () => {
    try {
      const res = await GetCall("client/all", "", user.token);
      if (res.status == 200 || res.status == 304) {
        setClient(res.data.data.clients || []);
      }
    } catch (error) {
      setClient([]);
      console.log(error);
    }
  };

  const handelOnClose = () => {
    setSelectedProject(null);
    setCurrentClientDepartment([]);
    setProjectDetails({
      projectName: "",
      projectNumber: "",
      clientName: "",
      clientId: "",
      clientDepartment: "",
      projectType: "",
      date: parseDate(moment().format("YYYY-MM-DD")),
      client: null,
      department: "",
      type: "",
      description: "",
    });
    onClose();
  };

  const formatDate = (date) => {
    if (!date) return moment().format("YYYY-MM-DD");

    if (typeof date === "string") {
      const dateObj = moment(date);
      return dateObj.isValid() ? dateObj.format("YYYY-MM-DD") : moment().format("YYYY-MM-DD");
    } else if (date && typeof date === "object" && date.toString) {
      try {
        const dateString = date.toString();
        const dateObj = moment(dateString);
        return dateObj.isValid() ? dateObj.format("YYYY-MM-DD") : moment().format("YYYY-MM-DD");
      } catch (dateError) {
        return moment().format("YYYY-MM-DD");
      }
    } else if (date.year && date.month && date.day) {
      return `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
    }
    return moment().format("YYYY-MM-DD");
  };

  const handelUpdateProject = async () => {
    setLoading(true);
    try {
      let formattedDate = formatDate(projectDetails.date);

      if (!moment(formattedDate, "YYYY-MM-DD", true).isValid()) {
        addToast({
          title: "Invalid Date",
          description: "Please select a valid date",
          color: "danger",
        });
        return;
      }

      let obj = {
        projectId: selectedProject?._id,
        projectDate: formattedDate,
        projectName: projectDetails.projectName,
        projectNumber: projectDetails.projectNumber,
        clientName: projectDetails.client?.name || "",
        clientId: projectDetails.client?._id || "",
        clientDepartment: projectDetails.department,
        projectType: projectDetails.type,
        description: projectDetails.description || "",
        updatedBy: user._id,
      };

      const res = await PutCall("project", obj, user.token);

      if (res?.status === 200) {
        addToast({
          title: "Project Updated Successfully",
          color: "success",
        });
      } else {
        throw new Error(`Update failed with status: ${res?.status}`);
      }
    } catch (error) {
      console.log("Update project error:", error);
      addToast({
        title: "Failed to update project",
        description: error.message || "An unexpected error occurred",
        color: "danger",
      });
    } finally {
      setLoading(false);
      reLoad();
      handelOnClose();
    }
  };

  const handelChange = (e, from) => {
    if (from === "date") {
      setProjectDetails({ ...projectDetails, [from]: e });
    } else {
      setProjectDetails({ ...projectDetails, [from]: e.target.value });
    }
  };

  const handelSelect = (e, from) => {
    if (from === "client") {
      const selectedClient = client.find((item) => item._id === e.target.value);
      if (selectedClient) {
        setProjectDetails({
          ...projectDetails,
          client: selectedClient,
          department: "",
        });
        setCurrentClientDepartment([]);
        loadClientDepartments(selectedClient._id);
      }
    }

    if (from === "department") {
      setProjectDetails({ ...projectDetails, department: e });
    }

    if (from === "team") {
      setProjectDetails({ ...projectDetails, department: e.target.value });
    }

    if (from === "orderType") {
      setProjectDetails({ ...projectDetails, type: e.target.value });
    }
  };

  const getShouldDisableStatus = () => {
    return (
      !projectDetails.projectNumber ||
      !projectDetails.projectName ||
      projectDetails.projectNumber.trim() === "" ||
      projectDetails.projectName.trim() === ""
    );
  };

  return (
    <Modal
      backdrop="blur"
      isOpen={isOpen}
      onClose={handelOnClose}
      size="2xl"
      classNames={{
        base: styles.modal,
        header: styles.header,
        body: "py-6",
        footer: styles.header,
      }}
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className={`flex items-center gap-3 border-b ${styles.header}`}>
              <div
                className="p-2 rounded-lg"
                style={{
                  background: `linear-gradient(135deg, ${primaryColor}, ${currentColors?.secondary ? `hsl(${currentColors.secondary})` : primaryColor})`
                }}
              >
                <FolderKanban className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className={`text-lg font-semibold ${styles.text}`}>
                  {For === "edit" ? "Edit Project" : "Create New Project"}
                </h2>
                <p className={`text-sm ${styles.textSecondary}`}>
                  {For === "edit" ? "Update project details" : "Fill in the project information"}
                </p>
              </div>
              {loadingData && <Spinner size="sm" className="ml-auto" />}
            </ModalHeader>

            <ModalBody>
              <div className="space-y-6">
                {/* Basic Info Section */}
                <div className={`p-4 rounded-xl border ${styles.section}`}>
                  <div className="flex items-center gap-2 mb-4">
                    <Sparkles className="w-4 h-4" style={{ color: primaryColor }} />
                    <h3 className={`text-sm font-semibold ${styles.text}`}>Basic Information</h3>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-1">
                      <DatePicker
                        value={projectDetails?.date}
                        onChange={(e) => handelChange(heroUiDateFormatter(e), "date")}
                        label="Project Date"
                        size="sm"
                        classNames={{
                          inputWrapper: styles.input
                        }}
                        startContent={<Calendar className="w-4 h-4 text-gray-400" />}
                      />
                    </div>

                    <div className="col-span-1">
                      <Input
                        onChange={(e) => handelChange(e, "projectNumber")}
                        size="sm"
                        label="Project Number"
                        placeholder="Enter project number"
                        type="text"
                        value={projectDetails.projectNumber}
                        isRequired
                        classNames={{
                          inputWrapper: styles.input
                        }}
                        startContent={<Hash className="w-4 h-4 text-gray-400" />}
                      />
                    </div>

                    <div className="col-span-2">
                      <Input
                        onChange={(e) => handelChange(e, "projectName")}
                        size="sm"
                        label="Project Name"
                        placeholder="Enter project name"
                        type="text"
                        value={projectDetails.projectName}
                        isRequired
                        classNames={{
                          inputWrapper: styles.input
                        }}
                        startContent={<FileText className="w-4 h-4 text-gray-400" />}
                      />
                    </div>
                  </div>
                </div>

                {/* Client & Team Section */}
                <div className={`p-4 rounded-xl border ${styles.section}`}>
                  <div className="flex items-center gap-2 mb-4">
                    <Building2 className="w-4 h-4" style={{ color: primaryColor }} />
                    <h3 className={`text-sm font-semibold ${styles.text}`}>Client & Team</h3>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <Select
                      size="sm"
                      selectedKeys={projectDetails.client?._id ? [projectDetails.client._id] : []}
                      placeholder="Select Client"
                      label="Client"
                      onChange={(e) => handelSelect(e, "client")}
                      classNames={{
                        trigger: styles.input
                      }}
                      startContent={<Building2 className="w-4 h-4 text-gray-400" />}
                    >
                      {client.map((item) => (
                        <SelectItem key={item._id} startContent={
                          <div className="w-2 h-2 rounded-full bg-blue-500" />
                        }>
                          {item.name}
                        </SelectItem>
                      ))}
                    </Select>

                    {/* Team Select - Using Teams from API */}
                    <Select
                      size="sm"
                      selectedKeys={projectDetails.department ? [projectDetails.department] : []}
                      placeholder={loadingData ? "Loading..." : "Select Team"}
                      label="Team"
                      onChange={(e) => handelSelect(e, "team")}
                      isDisabled={loadingData}
                      classNames={{
                        trigger: styles.input
                      }}
                      startContent={<Users className="w-4 h-4 text-gray-400" />}
                    >
                      {teams.length > 0 ? (
                        teams.map((team) => (
                          <SelectItem key={team.name} startContent={
                            <div
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: team.color || "#10B981" }}
                            />
                          }>
                            {team.name}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem key="no-teams" isDisabled>No teams available</SelectItem>
                      )}
                    </Select>
                  </div>
                </div>

                {/* Order Type Section */}
                <div className={`p-4 rounded-xl border ${styles.section}`}>
                  <div className="flex items-center gap-2 mb-4">
                    <Tag className="w-4 h-4" style={{ color: primaryColor }} />
                    <h3 className={`text-sm font-semibold ${styles.text}`}>Project Classification</h3>
                  </div>

                  <Select
                    size="sm"
                    selectedKeys={projectDetails.type ? [projectDetails.type] : []}
                    placeholder={loadingData ? "Loading..." : "Select Order Type"}
                    label="Order Type"
                    onChange={(e) => handelSelect(e, "orderType")}
                    isDisabled={loadingData}
                    classNames={{
                      trigger: styles.input
                    }}
                    startContent={<Briefcase className="w-4 h-4 text-gray-400" />}
                  >
                    {orderTypes.length > 0 ? (
                      orderTypes.map((type) => (
                        <SelectItem key={type.name} startContent={
                          <Chip
                            size="sm"
                            variant="flat"
                            className="h-5"
                            style={{
                              backgroundColor: `${type.color}20`,
                              color: type.color
                            }}
                          >
                            {type.code || type.name.substring(0, 2).toUpperCase()}
                          </Chip>
                        }>
                          {type.name}
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem key="no-types" isDisabled>No order types available</SelectItem>
                    )}
                  </Select>

                  {/* Quick chips for common order types */}
                  {orderTypes.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {orderTypes.slice(0, 6).map((type) => (
                        <Chip
                          key={type.name}
                          size="sm"
                          variant={projectDetails.type === type.name ? "solid" : "flat"}
                          className={`cursor-pointer transition-all ${projectDetails.type === type.name
                            ? ""
                            : "hover:scale-105"
                            }`}
                          style={
                            projectDetails.type === type.name
                              ? { backgroundColor: type.color, color: "white" }
                              : { backgroundColor: `${type.color}15`, color: type.color }
                          }
                          onClick={() => setProjectDetails({ ...projectDetails, type: type.name })}
                        >
                          {type.name}
                        </Chip>
                      ))}
                    </div>
                  )}
                </div>

                {/* Description Section (Optional) */}
                <div className={`p-4 rounded-xl border ${styles.section}`}>
                  <div className="flex items-center gap-2 mb-4">
                    <FileText className="w-4 h-4" style={{ color: primaryColor }} />
                    <h3 className={`text-sm font-semibold ${styles.text}`}>Additional Details</h3>
                    <Chip size="sm" variant="flat" className="ml-auto">Optional</Chip>
                  </div>

                  <Textarea
                    size="sm"
                    label="Description"
                    placeholder="Enter project description or notes..."
                    value={projectDetails.description || ""}
                    onChange={(e) => handelChange(e, "description")}
                    minRows={2}
                    classNames={{
                      inputWrapper: styles.input
                    }}
                  />
                </div>
              </div>
            </ModalBody>

            <ModalFooter className={`border-t ${styles.header}`}>
              <Button
                color="default"
                variant="light"
                onPress={handelOnClose}
              >
                Cancel
              </Button>
              {For === "add" ? (
                <Button
                  isLoading={loading}
                  isDisabled={getShouldDisableStatus()}
                  onPress={handelAddProject}
                  style={{
                    background: `linear-gradient(135deg, ${primaryColor}, ${currentColors?.secondary ? `hsl(${currentColors.secondary})` : primaryColor})`,
                    color: "white"
                  }}
                >
                  Create Project
                </Button>
              ) : (
                <Button
                  isLoading={loading}
                  isDisabled={getShouldDisableStatus()}
                  onPress={handelUpdateProject}
                  style={{
                    background: `linear-gradient(135deg, ${primaryColor}, ${currentColors?.secondary ? `hsl(${currentColors.secondary})` : primaryColor})`,
                    color: "white"
                  }}
                >
                  Update Project
                </Button>
              )}
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};

export default AddProject;
