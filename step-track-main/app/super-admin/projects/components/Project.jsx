"use client";
import { DeleteCall, GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Button } from "@heroui/button";
import { Chip, Tab, Tabs, Input, Pagination, Select, SelectItem, Card, CardHeader, CardBody, Tooltip, Spinner } from "@heroui/react";
import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import AddProject from "./AddProject";
import AddTrainingProject from "./AddTrainingProject";
import AddManagementProject from "./AddManagementProject";
import AddITProject from "./AddITProject";
import ProjectDetailsModal from "./ProjectDetailsModal";
import DeleteConfirm from "@/app/components/DeleteConfirm";
import CustomTable from "@/app/components/CustomTable";
import moment from "moment";
import { addToast } from "@heroui/toast";
import { DeleteIcon, EditIcon } from "@/app/utilities/icons";
import { getPermissions } from "@/app/utilities/permissions";
import {
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
} from "@heroui/dropdown";
import { ChevronDown, FolderKanban, List, LayoutGrid, Eye, Search, Filter, Plus, BookOpen, Briefcase, Settings } from "lucide-react";
import { useTheme } from "@/app/components/ThemeProvider";

export default function Project() {
  const [currentTab, setCurrentTab] = useState("LIVE_PROJECT");
  // "IT Support" and "Development" share the IT project screens; only the kind differs.
  const isItTab = currentTab === "IT_PROJECT" || currentTab === "DEV_PROJECT";
  const itKind = currentTab === "DEV_PROJECT" ? "development" : "support";
  const [projectList, setProjectList] = useState([]);
  const [trainingProjectList, setTrainingProjectList] = useState([]);
  const [groupedData, setGroupedData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [selectedProject, setSelectedProject] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [addProjectModal, setAddProjectModal] = useState(false);
  const [addTrainingProject, setAddTrainingProject] = useState(false);
  const [addManagementProject, setAddManagementProject] = useState(false);
  const [addITProject, setAddITProject] = useState(false);
  const [managementProjectList, setManagementProjectList] = useState([]);
  const [itProjectList, setITProjectList] = useState([]);
  const [forPurpose, setForPurpose] = useState("add");
  const [detailsModal, setDetailsModal] = useState(false);
  const [detailsProject, setDetailsProject] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("active");
  const [groupBy, setGroupBy] = useState("");
  const [viewMode, setViewMode] = useState("list");

  // Client filter and sorting states
  const [clientFilter, setClientFilter] = useState("");
  const [clientList, setClientList] = useState([]);
  const [sortBy, setSortBy] = useState("clientName");
  const [sortOrder, setSortOrder] = useState("asc");

  // Theme
  const { theme, currentColors } = useTheme();
  const isDark = theme === "dark";

  // Theme-derived colors
  const primaryColor = currentColors?.primary
    ? `hsl(${currentColors.primary})`
    : "#3B82F6";
  const secondaryColor = currentColors?.secondary
    ? `hsl(${currentColors.secondary})`
    : "#06B6D4";

  // Glass effect styles
  const glassStyle = {
    background: isDark ? "rgba(30, 30, 40, 0.6)" : "rgba(255, 255, 255, 0.7)",
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(200, 200, 200, 0.3)",
    boxShadow: isDark ? "0 8px 32px rgba(0, 0, 0, 0.3)" : "0 8px 32px rgba(0, 0, 0, 0.1)"
  };

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Debounce search
  const [searchDebounce, setSearchDebounce] = useState("");

  const user = useSelector((state) => state.user.user);

  // Get permissions for current user
  const liveProjectPermissions = getPermissions(user?.userRole, 'projects');
  const trainingProjectPermissions = getPermissions(user?.userRole, 'training-projects');
  const managementProjectPermissions = {
    canView: user?.userRole === 'Super' || user?.userRole === 'Super Developer' || user?.userRole === 'Admin' || user?.userRole === 'Coordinator',
    canAdd: user?.userRole === 'Super' || user?.userRole === 'Super Developer',
    canEdit: user?.userRole === 'Super' || user?.userRole === 'Super Developer',
    canDelete: user?.userRole === 'Super' || user?.userRole === 'Super Developer',
  };

  const itProjectPermissions = {
    canView: user?.userRole === 'Super' || user?.userRole === 'Super Developer',
    canAdd: user?.userRole === 'Super' || user?.userRole === 'Super Developer',
    canEdit: user?.userRole === 'Super' || user?.userRole === 'Super Developer',
    canDelete: user?.userRole === 'Super' || user?.userRole === 'Super Developer',
  };

  // Current permissions based on active tab
  const currentPermissions = currentTab === "LIVE_PROJECT"
    ? liveProjectPermissions
    : currentTab === "TRAINING_PROJECT"
      ? trainingProjectPermissions
      : isItTab
        ? itProjectPermissions
        : managementProjectPermissions;

  // Check if user can view this component at all
  if (!currentPermissions.canView) {
    return (
      <div
        className="flex flex-col items-center justify-center py-20 rounded-2xl"
        style={glassStyle}
      >
        <FolderKanban className={`w-16 h-16 ${isDark ? 'text-gray-500' : 'text-gray-400'} mb-4`} />
        <p className={`text-lg font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>Access Denied</p>
        <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>You don't have permission to view this page</p>
      </div>
    );
  }

  // Debounce search effect
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchTerm(searchDebounce);
      setCurrentPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchDebounce]);

  // Fetch clients for filter dropdown
  useEffect(() => {
    const fetchClients = async () => {
      try {
        const res = await PostCall("client/get-all-clients-v2", { page: 1, limit: 1000 }, user.token);
        if (res.status === 200 && res.data.success) {
          setClientList(res.data.clients || []);
        }
      } catch (error) {
        console.log("Error fetching clients:", error);
      }
    };
    if (currentTab === "LIVE_PROJECT") {
      fetchClients();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTab]);

  useEffect(() => {
    if (currentTab === "LIVE_PROJECT") {
      getProject();
    } else if (currentTab === "TRAINING_PROJECT") {
      getTrainingProject();
    } else if (currentTab === "MANAGEMENT_PROJECT") {
      getManagementProject();
    } else if (isItTab) {
      getITProject();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTab, currentPage, itemsPerPage, searchTerm, filterStatus, groupBy, clientFilter, sortBy, sortOrder]);

  const getProject = async () => {
    setLoading(true);
    try {
      const requestBody = {
        page: currentPage,
        limit: itemsPerPage,
        search: searchTerm,
        filter: filterStatus,
        groupBy: viewMode === 'grouped' ? groupBy : '',
        clientFilter: clientFilter,
        sortBy: sortBy,
        sortOrder: sortOrder
      };

      const res = await PostCall("project/get-all-projects-v2", requestBody, user.token, { suppressErrorToast: true });

      if (res.status === 200 && res.data.success) {
        if (res.data.grouped) {
          setGroupedData(res.data.data || []);
          setTotalItems(res.data.pagination?.totalItems || 0);
        } else {
          setProjectList(res.data.projects || []);
          setTotalPages(res.data.pagination?.totalPages || 1);
          setTotalItems(res.data.pagination?.totalItems || 0);
        }
      }
    } catch (error) {
      console.error("Error fetching live projects:", error);
      toastApiError(error, "Couldn't load live projects");
    } finally {
      setLoading(false);
    }
  };

  const getTrainingProject = async () => {
    setLoading(true);
    try {
      const requestBody = {
        page: currentPage,
        limit: itemsPerPage,
        search: searchTerm,
        groupBy: viewMode === 'grouped' ? groupBy : ''
      };

      const res = await PostCall("training-project/get-all-projects-v2", requestBody, user.token, { suppressErrorToast: true });

      if (res.status === 200 && res.data.success) {
        if (res.data.grouped) {
          setGroupedData(res.data.data || []);
          setTotalItems(res.data.pagination?.totalItems || 0);
        } else {
          setTrainingProjectList(res.data.projects || []);
          setTotalPages(res.data.pagination?.totalPages || 1);
          setTotalItems(res.data.pagination?.totalItems || 0);
        }
      }
    } catch (error) {
      console.error("Error fetching training projects:", error);
      toastApiError(error, "Couldn't load training projects");
    } finally {
      setLoading(false);
    }
  };

  const getManagementProject = async () => {
    setLoading(true);
    try {
      const requestBody = {
        page: currentPage,
        limit: itemsPerPage,
        search: searchTerm,
        filter: filterStatus,
        groupBy: viewMode === 'grouped' ? 'category' : ''
      };

      const res = await PostCall("management-project/get-all", requestBody, user.token, { suppressErrorToast: true });

      if (res.status === 200 && res.data.success) {
        if (res.data.grouped) {
          setGroupedData(res.data.data || []);
          setTotalItems(res.data.pagination?.totalItems || 0);
        } else {
          setManagementProjectList(res.data.projects || []);
          setTotalPages(res.data.pagination?.totalPages || 1);
          setTotalItems(res.data.pagination?.totalItems || 0);
        }
      }
    } catch (error) {
      console.error("Error fetching management projects:", error);
      toastApiError(error, "Couldn't load management projects");
    } finally {
      setLoading(false);
    }
  };

  const getITProject = async () => {
    setLoading(true);
    try {
      const requestBody = {
        page: currentPage,
        limit: itemsPerPage,
        search: searchTerm,
        filter: filterStatus,
        groupBy: viewMode === 'grouped' ? 'category' : '',
        kind: itKind
      };

      const res = await PostCall("it-project/get-all", requestBody, user.token, { suppressErrorToast: true });

      if (res.status === 200 && res.data.success) {
        if (res.data.grouped) {
          setGroupedData(res.data.data || []);
          setTotalItems(res.data.pagination?.totalItems || 0);
        } else {
          setITProjectList(res.data.projects || []);
          setTotalPages(res.data.pagination?.totalPages || 1);
          setTotalItems(res.data.pagination?.totalItems || 0);
        }
      }
    } catch (error) {
      console.error("Error fetching IT projects:", error);
      toastApiError(error, `Couldn't load ${itKind === "development" ? "development" : "IT support"} projects`);
    } finally {
      setLoading(false);
    }
  };

  const handelDelete = async (id) => {
    if (!currentPermissions.canDelete) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to delete projects",
        color: "danger",
      });
      return;
    }

    setDeleteLoading(true);
    try {
      if (!id) return;

      let res;
      // Call the correct endpoint based on current tab
      const deleteOpts = { suppressErrorToast: true };
      if (currentTab === "LIVE_PROJECT") {
        res = await DeleteCall("project", { projectId: id, updatedBy: user._id }, user.token, deleteOpts);
      } else if (currentTab === "TRAINING_PROJECT") {
        res = await DeleteCall(`training-project/${id}`, { deletedBy: user._id }, user.token, deleteOpts);
      } else if (isItTab) {
        res = await DeleteCall("it-project/delete", { projectId: id, deletedBy: user._id }, user.token, deleteOpts);
      } else {
        // Management project uses /delete sub-route
        res = await DeleteCall("management-project/delete", { projectId: id, deletedBy: user._id }, user.token, deleteOpts);
      }

      if (res.status == 200) {
        addToast({
          title: "Success",
          description: "Project Deleted successfully",
          color: "success",
        });
        if (currentTab === "LIVE_PROJECT") {
          getProject();
        } else if (currentTab === "TRAINING_PROJECT") {
          getTrainingProject();
        } else if (isItTab) {
          getITProject();
        } else {
          getManagementProject();
        }
        setSelectedProject(null);
        setDeleteModal(false);
      } else if (res.status === 409) {
        addToast({
          title: "Deletion Restricted",
          description: res.data?.message || "Project has active tasks and cannot be deleted",
          color: "danger",
        });
        setDeleteModal(false);
      }
    } catch (error) {
      console.error("Error deleting project:", error);
      // Surfaces the real reason, e.g. "Project has active tasks".
      toastApiError(error, "Couldn't delete project");
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleEdit = (project, isLiveProject = true) => {
    if (isItTab) {
      if (!itProjectPermissions.canEdit) {
        addToast({
          title: "Access Denied",
          description: "You don't have permission to edit IT projects",
          color: "danger",
        });
        return;
      }
      setForPurpose("edit");
      setSelectedProject(project);
      setAddITProject(true);
      return;
    }

    const permissions = isLiveProject ? liveProjectPermissions : trainingProjectPermissions;

    if (!permissions.canEdit) {
      addToast({
        title: "Access Denied",
        description: `You don't have permission to edit ${isLiveProject ? 'live' : 'training'} projects`,
        color: "danger",
      });
      return;
    }

    setForPurpose("edit");
    setSelectedProject(project);
    if (isLiveProject) {
      setAddProjectModal(true);
    } else {
      setAddTrainingProject(true);
    }
  };

  const handleAdd = (projectType = "live") => {
    let permissions;
    if (projectType === "live") {
      permissions = liveProjectPermissions;
    } else if (projectType === "training") {
      permissions = trainingProjectPermissions;
    } else if (projectType === "it") {
      permissions = itProjectPermissions;
    } else {
      permissions = managementProjectPermissions;
    }

    if (!permissions.canAdd) {
      addToast({
        title: "Access Denied",
        description: `You don't have permission to add ${projectType} projects`,
        color: "danger",
      });
      return;
    }

    setForPurpose("add");
    if (projectType === "live") {
      setAddProjectModal(true);
    } else if (projectType === "training") {
      setAddTrainingProject(true);
    } else if (projectType === "it") {
      setAddITProject(true);
    } else {
      setAddManagementProject(true);
    }
  };

  const handleSearchChange = (value) => {
    setSearchDebounce(value);
  };

  const handleFilterChange = (status) => {
    setFilterStatus(status);
    setCurrentPage(1);
  };

  const handleItemsPerPageChange = (keys) => {
    const value = Array.from(keys);
    if (value.length > 0) {
      setItemsPerPage(parseInt(value));
      setCurrentPage(1);
    }
  };

  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  const handleViewModeChange = (mode) => {
    setViewMode(mode);
    if (mode === 'grouped' && !groupBy) {
      setGroupBy('client');
    }
    setCurrentPage(1);
  };

  const handleGroupByChange = (group) => {
    setGroupBy(group);
    setCurrentPage(1);
  };

  const handleSelection = (tabKey) => {
    let targetPermissions;
    if (tabKey === "LIVE_PROJECT") {
      targetPermissions = liveProjectPermissions;
    } else if (tabKey === "TRAINING_PROJECT") {
      targetPermissions = trainingProjectPermissions;
    } else if (tabKey === "IT_PROJECT" || tabKey === "DEV_PROJECT") {
      targetPermissions = itProjectPermissions;
    } else {
      targetPermissions = managementProjectPermissions;
    }

    if (!targetPermissions.canView) {
      addToast({
        title: "Access Denied",
        description: `You don't have permission to view these projects`,
        color: "danger",
      });
      return;
    }

    setCurrentTab(tabKey);
    setSearchDebounce("");
    setSearchTerm("");
    setFilterStatus("active");
    setGroupBy("");
    setViewMode("list");
    setCurrentPage(1);
    setProjectList([]);
    setTrainingProjectList([]);
    setManagementProjectList([]);
    setITProjectList([]);
    setGroupedData([]);
  };

  // Stats calculation
  const stats = {
    total: totalItems,
    live: projectList.filter(p => !p.isDeleted).length,
    training: trainingProjectList.length,
  };

  let TabsData = [
    { label: "Live Projects", key: "LIVE_PROJECT", canView: liveProjectPermissions.canView, icon: Briefcase },
    { label: "Training Projects", key: "TRAINING_PROJECT", canView: trainingProjectPermissions.canView, icon: BookOpen },
    { label: "Project Management", key: "MANAGEMENT_PROJECT", canView: managementProjectPermissions.canView, icon: Settings },
    { label: "IT Support", key: "IT_PROJECT", canView: itProjectPermissions.canView, icon: FolderKanban },
    { label: "Development", key: "DEV_PROJECT", canView: itProjectPermissions.canView, icon: FolderKanban },
  ].filter(tab => tab.canView);

  const itProjectColumns = [
    ...(itProjectPermissions.canEdit || itProjectPermissions.canDelete ? [{ name: "Actions", key: "actions", align: "center" }] : []),
    { name: "Project Name", key: "projectName", isBold: true },
    { name: "Description", key: "description" },
    { name: "Category", key: "category" },
    { name: "Created By", key: "createdByName" },
  ];

  const formattedITProjectData = itProjectList.map((item) => ({
    id: item._id,
    projectName: item.projectName,
    description: item.description || "-",
    category: item.category || "General",
    createdByName: item.createdBy ? `${item.createdBy.firstName} ${item.createdBy.lastName}` : "-",
    createdAt: item.createdAt,
    isDeleted: item.isDeleted,
    originalData: item,
  }));

  const liveProjectColumns = [
    ...(liveProjectPermissions.canEdit || liveProjectPermissions.canDelete ? [{ name: "Actions", key: "actions", align: "center" }] : []),
    { name: "Project Number", key: "projectNumber", isBold: true },
    { name: "Project Name", key: "projectName" },
    { name: "Client Name", key: "clientName" },
    { name: "Department", key: "clientDepartment" },
    { name: "Project Type", key: "projectType" },
    { name: "Project Date", key: "projectDate" },
    { name: "Created By", key: "createdByName" },
    { name: "Status", key: "status", align: "center" },
  ];

  const trainingProjectColumns = [
    ...((trainingProjectPermissions.canEdit || trainingProjectPermissions.canDelete) ? [{ name: "Actions", key: "actions", align: "center" }] : []),
    { name: "Client Name", key: "clientName", isBold: true },
    { name: "Project Name", key: "projectName" },
    { name: "Created By", key: "createdByName" },
  ];

  const formattedLiveProjectData = projectList.map((item) => ({
    id: item._id,
    projectNumber: item.projectNumber,
    projectName: item.projectName,
    clientName: item.clientName,
    clientDepartment: item.clientDepartment,
    projectType: item.projectType,
    projectDate: moment(item.projectDate).format("MMMM DD, YYYY"),
    createdByName: item.createdBy ? `${item.createdBy.firstName} ${item.createdBy.lastName}` : "-",
    createdAt: item.createdAt,
    status: null,
    isDeleted: item.isDeleted,
    originalData: item,
  }));

  const formattedTrainingProjectData = trainingProjectList.map((item) => ({
    id: item._id,
    clientName: item.clientName,
    projectName: item.projectName,
    createdByName: item.createdBy ? `${item.createdBy.firstName} ${item.createdBy.lastName}` : "-",
    createdAt: item.createdAt,
    isDeleted: item.isDeleted,
    originalData: item,
  }));

  const managementProjectColumns = [
    ...(managementProjectPermissions.canEdit || managementProjectPermissions.canDelete ? [{ name: "Actions", key: "actions", align: "center" }] : []),
    { name: "Project Name", key: "projectName", isBold: true },
    { name: "Description", key: "description" },
    { name: "Category", key: "category" },
    { name: "Created By", key: "createdByName" },
  ];

  const formattedManagementProjectData = managementProjectList.map((item) => ({
    id: item._id,
    projectName: item.projectName,
    description: item.description || "-",
    category: item.category || "General",
    createdByName: item.createdBy ? `${item.createdBy.firstName} ${item.createdBy.lastName}` : "-",
    createdAt: item.createdAt,
    isDeleted: item.isDeleted,
    originalData: item,
  }));

  const renderLiveProjectRow = (item, index, tableStyles) => (
    <tr key={index} className={tableStyles.tr}>
      {(liveProjectPermissions.canEdit || liveProjectPermissions.canDelete) && (
        <td className="whitespace-nowrap text-sm font-medium">
          <div className="flex gap-2 items-center justify-center">
            {liveProjectPermissions.canEdit && (
              <Tooltip content="Edit">
                <EditIcon
                  height="15px"
                  width="15px"
                  className="cursor-pointer hover:text-blue-600 transition-colors"
                  onClick={() => handleEdit(item.originalData, true)}
                />
              </Tooltip>
            )}
            <Tooltip content="View Details">
              <Eye
                size={15}
                className="cursor-pointer hover:text-purple-600 transition-colors text-gray-500"
                onClick={() => {
                  setDetailsProject(item.originalData);
                  setDetailsModal(true);
                }}
              />
            </Tooltip>
            {liveProjectPermissions.canDelete && (
              <Tooltip content="Delete">
                <DeleteIcon
                  height="15px"
                  width="15px"
                  className="cursor-pointer hover:text-red-600 transition-colors"
                  onClick={() => {
                    setDeleteModal(true);
                    setSelectedProject(item.originalData);
                  }}
                />
              </Tooltip>
            )}
          </div>
        </td>
      )}
      <td className={tableStyles.tdBold}>{item.projectNumber}</td>
      <td className={tableStyles.td}>{item.projectName}</td>
      <td className={tableStyles.td}>{item.clientName}</td>
      <td className={tableStyles.td}>{item.clientDepartment}</td>
      <td className={tableStyles.td}>{item.projectType}</td>
      <td className={tableStyles.td}>{item.projectDate}</td>
      <td className={tableStyles.td} title={item.createdAt ? moment(item.createdAt).format("MMM DD, YYYY HH:mm") : ""}>
        {item.createdByName}
      </td>
      <td className={`${tableStyles.td} text-center`}>
        {item.isDeleted ? (
          <Chip size="sm" color="danger" variant="flat">Deleted</Chip>
        ) : (
          <Chip size="sm" color="success" variant="flat">Active</Chip>
        )}
      </td>
    </tr>
  );

  const renderTrainingProjectRow = (item, index, tableStyles) => (
    <tr key={index} className={tableStyles.tr}>
      {(trainingProjectPermissions.canEdit || trainingProjectPermissions.canDelete) && (
        <td className="whitespace-nowrap text-sm font-medium">
          <div className="flex gap-2 items-center justify-center">
            {trainingProjectPermissions.canEdit && (
              <Tooltip content="Edit">
                <EditIcon
                  height="15px"
                  width="15px"
                  className="cursor-pointer hover:text-blue-600 transition-colors"
                  onClick={() => handleEdit(item.originalData, false)}
                />
              </Tooltip>
            )}
            {trainingProjectPermissions.canDelete && (
              <Tooltip content="Delete">
                <DeleteIcon
                  height="15px"
                  width="15px"
                  className="cursor-pointer hover:text-red-600 transition-colors"
                  onClick={() => {
                    setDeleteModal(true);
                    setSelectedProject(item.originalData);
                  }}
                />
              </Tooltip>
            )}
          </div>
        </td>
      )}
      <td className={tableStyles.tdBold}>{item.clientName}</td>
      <td className={tableStyles.td}>{item.projectName}</td>
      <td className={tableStyles.td} title={item.createdAt ? moment(item.createdAt).format("MMM DD, YYYY HH:mm") : ""}>
        {item.createdByName}
      </td>
    </tr>
  );

  const renderManagementProjectRow = (item, index, tableStyles) => (
    <tr key={index} className={tableStyles.tr}>
      {(managementProjectPermissions.canEdit || managementProjectPermissions.canDelete) && (
        <td className="whitespace-nowrap text-sm font-medium">
          <div className="flex gap-2 items-center justify-center">
            {managementProjectPermissions.canEdit && (
              <Tooltip content="Edit">
                <EditIcon
                  height="15px"
                  width="15px"
                  className="cursor-pointer hover:text-blue-600 transition-colors"
                  onClick={() => {
                    setForPurpose("edit");
                    setSelectedProject(item.originalData);
                    setAddManagementProject(true);
                  }}
                />
              </Tooltip>
            )}
            {managementProjectPermissions.canDelete && (
              <Tooltip content="Delete">
                <DeleteIcon
                  height="15px"
                  width="15px"
                  className="cursor-pointer hover:text-red-600 transition-colors"
                  onClick={() => {
                    setDeleteModal(true);
                    setSelectedProject(item.originalData);
                  }}
                />
              </Tooltip>
            )}
          </div>
        </td>
      )}
      <td className={tableStyles.tdBold}>{item.projectName}</td>
      <td className={tableStyles.td}>{item.description}</td>
      <td className={tableStyles.td}>
        <Chip size="sm" variant="flat" color="secondary">{item.category}</Chip>
      </td>
      <td className={tableStyles.td} title={item.createdAt ? moment(item.createdAt).format("MMM DD, YYYY HH:mm") : ""}>
        {item.createdByName}
      </td>
    </tr>
  );

  const renderITProjectRow = (item, index, tableStyles) => (
    <tr key={index} className={tableStyles.tr}>
      {(itProjectPermissions.canEdit || itProjectPermissions.canDelete) && (
        <td className="whitespace-nowrap text-sm font-medium">
          <div className="flex gap-2 items-center justify-center">
            {itProjectPermissions.canEdit && (
              <Tooltip content="Edit">
                <EditIcon
                  height="15px"
                  width="15px"
                  className="cursor-pointer hover:text-blue-600 transition-colors"
                  onClick={() => {
                    setForPurpose("edit");
                    setSelectedProject(item.originalData);
                    setAddITProject(true);
                  }}
                />
              </Tooltip>
            )}
            {itProjectPermissions.canDelete && (
              <Tooltip content="Delete">
                <DeleteIcon
                  height="15px"
                  width="15px"
                  className="cursor-pointer hover:text-red-600 transition-colors"
                  onClick={() => {
                    setDeleteModal(true);
                    setSelectedProject(item.originalData);
                  }}
                />
              </Tooltip>
            )}
          </div>
        </td>
      )}
      <td className={tableStyles.tdBold}>{item.projectName}</td>
      <td className={tableStyles.td}>{item.description}</td>
      <td className={tableStyles.td}>
        <Chip size="sm" variant="flat" color="warning">{item.category}</Chip>
      </td>
      <td className={tableStyles.td} title={item.createdAt ? moment(item.createdAt).format("MMM DD, YYYY HH:mm") : ""}>
        {item.createdByName}
      </td>
    </tr>
  );

  // Render grouped view with glass effect
  const renderGroupedView = () => {
    const isLiveProject = currentTab === "LIVE_PROJECT";
    const permissions = isLiveProject ? liveProjectPermissions : trainingProjectPermissions;

    return (
      <div className="space-y-4">
        {groupedData.map((group, index) => (
          <Card key={index} style={glassStyle} className="border-0">
            <CardHeader className="pb-2">
              <div className="flex justify-between items-center w-full">
                <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  {getGroupByDisplayText()}: {group.groupName}
                </h3>
                <Chip size="sm" variant="flat" style={{ backgroundColor: `${primaryColor}20`, color: primaryColor }}>
                  {group.count} project{group.count !== 1 ? 's' : ''}
                </Chip>
              </div>
            </CardHeader>
            <CardBody>
              <div className="space-y-2">
                {group.projects.map((project, projectIndex) => (
                  <div
                    key={projectIndex}
                    className="flex items-center justify-between p-3 rounded-lg"
                    style={{
                      background: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.02)",
                      border: isDark ? "1px solid rgba(255, 255, 255, 0.08)" : "1px solid rgba(0, 0, 0, 0.05)"
                    }}
                  >
                    <div className="flex-1">
                      {isLiveProject ? (
                        <div>
                          <p className={`font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>{project.projectNumber}</p>
                          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{project.projectName}</p>
                          <div className={`flex gap-4 text-xs mt-1 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                            <span>{project.clientName}</span>
                            <span>{project.clientDepartment}</span>
                            <span>{project.projectType}</span>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <p className={`font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>{project.clientName}</p>
                          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{project.projectName}</p>
                          <p className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>{project.recordOwnerName}</p>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center space-x-2">
                      {isLiveProject && (
                        <Chip
                          size="sm"
                          color={project.isDeleted ? "danger" : "success"}
                          variant="flat"
                        >
                          {project.isDeleted ? "Deleted" : "Active"}
                        </Chip>
                      )}
                      {(permissions.canEdit || (isLiveProject && permissions.canDelete)) && (
                        <div className="flex gap-2">
                          {permissions.canEdit && (
                            <EditIcon
                              height="15px"
                              width="15px"
                              className="cursor-pointer hover:text-blue-600 transition-colors"
                              onClick={() => handleEdit(project, isLiveProject)}
                            />
                          )}
                          {isLiveProject && permissions.canDelete && (
                            <DeleteIcon
                              height="15px"
                              width="15px"
                              className="cursor-pointer hover:text-red-600 transition-colors"
                              onClick={() => {
                                setDeleteModal(true);
                                setSelectedProject(project);
                              }}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
    );
  };

  const getFilterDisplayText = () => {
    switch (filterStatus) {
      case 'active': return 'Active Only';
      case 'deleted': return 'Deleted Only';
      case 'all': return 'All Projects';
      default: return 'All Projects';
    }
  };

  const getSortDisplayText = () => {
    const sortMap = {
      'projectNumber-asc': 'Project Number (A-Z)',
      'projectNumber-desc': 'Project Number (Z-A)',
      'projectName-asc': 'Project Name (A-Z)',
      'projectName-desc': 'Project Name (Z-A)',
      'clientName-asc': 'Client Name (A-Z)',
      'clientName-desc': 'Client Name (Z-A)',
      'projectDate-asc': 'Date (Oldest First)',
      'projectDate-desc': 'Date (Newest First)',
    };
    return sortMap[`${sortBy}-${sortOrder}`] || 'Sort By';
  };

  const getGroupByDisplayText = () => {
    if (currentTab === "TRAINING_PROJECT") {
      switch (groupBy) {
        case 'client': return 'Client';
        case 'recordOwner': return 'Record Owner';
        default: return 'Select Grouping';
      }
    } else {
      switch (groupBy) {
        case 'client': return 'Client';
        case 'department': return 'Department';
        case 'projectType': return 'Project Type';
        case 'taskOwner': return 'Task Owner';
        default: return 'Select Grouping';
      }
    }
  };

  const LiveProject = () => (
    <div
      className={`min-h-[400px] rounded-xl overflow-hidden ${viewMode === 'list' ? '' : ''}`}
      style={viewMode === 'list' ? glassStyle : {}}
    >
      {loading ? (
        <div className="flex justify-center items-center py-16">
          <Spinner size="lg" color="primary" />
        </div>
      ) : viewMode === 'grouped' ? (
        renderGroupedView()
      ) : (
        <CustomTable
          columns={liveProjectColumns}
          data={formattedLiveProjectData}
          loading={loading}
          renderRow={renderLiveProjectRow}
          theme={theme}
        />
      )}
    </div>
  );

  const TrainingProject = () => (
    <div
      className={`min-h-[400px] rounded-xl overflow-hidden`}
      style={viewMode === 'list' ? glassStyle : {}}
    >
      {loading ? (
        <div className="flex justify-center items-center py-16">
          <Spinner size="lg" color="primary" />
        </div>
      ) : viewMode === 'grouped' ? (
        renderGroupedView()
      ) : (
        <CustomTable
          columns={trainingProjectColumns}
          data={formattedTrainingProjectData}
          loading={loading}
          renderRow={renderTrainingProjectRow}
          theme={theme}
        />
      )}
    </div>
  );

  const ManagementProject = () => (
    <div
      className={`min-h-[400px] rounded-xl overflow-hidden`}
      style={viewMode === 'list' ? glassStyle : {}}
    >
      {loading ? (
        <div className="flex justify-center items-center py-16">
          <Spinner size="lg" color="primary" />
        </div>
      ) : viewMode === 'grouped' ? (
        renderGroupedView()
      ) : (
        <CustomTable
          columns={managementProjectColumns}
          data={formattedManagementProjectData}
          loading={loading}
          renderRow={renderManagementProjectRow}
          theme={theme}
        />
      )}
    </div>
  );

  const ITProject = () => (
    <div
      className={`min-h-[400px] rounded-xl overflow-hidden`}
      style={viewMode === 'list' ? glassStyle : {}}
    >
      {loading ? (
        <div className="flex justify-center items-center py-16">
          <Spinner size="lg" color="primary" />
        </div>
      ) : viewMode === 'grouped' ? (
        renderGroupedView()
      ) : (
        <CustomTable
          columns={itProjectColumns}
          data={formattedITProjectData}
          loading={loading}
          renderRow={renderITProjectRow}
          theme={theme}
        />
      )}
    </div>
  );

  return (
    <>
      <div className="flex flex-col p-4 gap-4 w-full rounded-2xl min-h-screen relative overflow-hidden">
        {/* Background gradient decoration */}
        <div
          className="absolute bottom-0 left-0 right-0 h-64 pointer-events-none"
          style={{
            background: `linear-gradient(180deg, transparent 0%, ${primaryColor}15 50%, ${secondaryColor}25 100%)`,
            borderRadius: "50% 50% 0 0",
            transform: "scaleX(1.5)"
          }}
        />

        {/* Header with Stats */}
        <div
          className="relative rounded-2xl p-6 overflow-hidden"
          style={{
            background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`
          }}
        >
          <div className="absolute inset-0 opacity-10">
            <div className="absolute top-0 right-0 w-64 h-64 bg-white rounded-full -translate-y-1/2 translate-x-1/2" />
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-white rounded-full translate-y-1/2 -translate-x-1/2" />
          </div>

          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-white/20 backdrop-blur-sm rounded-xl">
                <FolderKanban className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white">Project Directory</h1>
                <p className="text-white/80 text-sm">Manage your organization's projects</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-4">
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                <p className="text-3xl font-bold text-white">{stats.total}</p>
                <p className="text-white/70 text-xs">Total Projects</p>
              </div>
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                <p className="text-3xl font-bold text-white">{projectList.length}</p>
                <p className="text-white/70 text-xs">Live Projects</p>
              </div>
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                <p className="text-3xl font-bold text-white">{trainingProjectList.length}</p>
                <p className="text-white/70 text-xs">Training Projects</p>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs with Glass Effect */}
        <div
          className="flex p-1 rounded-xl relative z-10"
          style={glassStyle}
        >
          {TabsData.map((tab, index) => {
            const Icon = tab.icon;
            return (
              <button
                key={index}
                onClick={() => handleSelection(tab.key)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${currentTab === tab.key
                  ? "text-white shadow-lg"
                  : isDark ? "text-gray-400 hover:text-white" : "text-gray-600 hover:text-gray-900"
                  }`}
                style={{
                  background: currentTab === tab.key
                    ? `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`
                    : "transparent"
                }}
              >
                <Icon size={16} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Toolbar with Glass Effect */}
        <div
          className="flex flex-col md:flex-row justify-between items-center gap-3 p-4 rounded-xl relative z-10"
          style={glassStyle}
        >
          <div className="flex-1 w-full md:w-auto relative">
            <Input
              placeholder={`Search ${currentTab === "LIVE_PROJECT" ? "live" : "training"} projects...`}
              value={searchDebounce}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full"
              startContent={<Search className="w-4 h-4 text-gray-400" />}
              size="md"
              classNames={{
                inputWrapper: isDark
                  ? "bg-white/5 border-white/10 shadow-sm"
                  : "bg-black/5 border-gray-200/50 shadow-sm"
              }}
            />
          </div>

          <div className="flex gap-2 w-full md:w-auto flex-wrap">
            {/* View Mode Toggle */}
            <div
              className="flex rounded-lg overflow-hidden"
              style={{
                border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(0, 0, 0, 0.08)"
              }}
            >
              <Button
                size="sm"
                variant={viewMode === 'list' ? 'solid' : 'light'}
                className={viewMode === 'list' ? "text-white" : ""}
                style={{ background: viewMode === 'list' ? primaryColor : "transparent" }}
                onClick={() => handleViewModeChange('list')}
                startContent={<List size={14} />}
              >
                List
              </Button>
              <Button
                size="sm"
                variant={viewMode === 'grouped' ? 'solid' : 'light'}
                className={viewMode === 'grouped' ? "text-white" : ""}
                style={{ background: viewMode === 'grouped' ? primaryColor : "transparent" }}
                onClick={() => handleViewModeChange('grouped')}
                startContent={<LayoutGrid size={14} />}
              >
                Grouped
              </Button>
            </div>

            {/* Group By Dropdown */}
            {viewMode === 'grouped' && (
              <Dropdown>
                <DropdownTrigger>
                  <Button
                    variant="flat"
                    size="sm"
                    endContent={<ChevronDown size={14} />}
                    style={{
                      background: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.02)",
                      border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(0, 0, 0, 0.08)"
                    }}
                  >
                    Group: {getGroupByDisplayText()}
                  </Button>
                </DropdownTrigger>
                <DropdownMenu
                  aria-label="Group by options"
                  onAction={(key) => handleGroupByChange(key)}
                  selectedKeys={[groupBy]}
                >
                  <DropdownItem key="client">Client</DropdownItem>
                  {currentTab === "LIVE_PROJECT" ? (
                    <>
                      <DropdownItem key="department">Department</DropdownItem>
                      <DropdownItem key="projectType">Project Type</DropdownItem>
                      <DropdownItem key="taskOwner">Task Owner</DropdownItem>
                    </>
                  ) : (
                    <DropdownItem key="recordOwner">Record Owner</DropdownItem>
                  )}
                </DropdownMenu>
              </Dropdown>
            )}

            {/* Filter Dropdown */}
            {currentTab === "LIVE_PROJECT" && (
              <Dropdown>
                <DropdownTrigger>
                  <Button
                    variant="flat"
                    size="sm"
                    startContent={<Filter size={14} />}
                    style={{
                      background: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.02)",
                      border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(0, 0, 0, 0.08)"
                    }}
                  >
                    {getFilterDisplayText()}
                  </Button>
                </DropdownTrigger>
                <DropdownMenu
                  aria-label="Filter projects"
                  onAction={(key) => handleFilterChange(key)}
                  selectedKeys={[filterStatus]}
                >
                  <DropdownItem key="all">All Projects</DropdownItem>
                  <DropdownItem key="active">Active Only</DropdownItem>
                  <DropdownItem key="deleted">Deleted Only</DropdownItem>
                </DropdownMenu>
              </Dropdown>
            )}

            {/* Client Filter Dropdown */}
            {currentTab === "LIVE_PROJECT" && viewMode === 'list' && (
              <Dropdown>
                <DropdownTrigger>
                  <Button
                    variant="flat"
                    size="sm"
                    endContent={<ChevronDown size={14} />}
                    style={{
                      background: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.02)",
                      border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(0, 0, 0, 0.08)"
                    }}
                  >
                    {clientFilter || "All Clients"}
                  </Button>
                </DropdownTrigger>
                <DropdownMenu
                  aria-label="Filter by client"
                  onAction={(key) => {
                    setClientFilter(key === "all" ? "" : key);
                    setCurrentPage(1);
                  }}
                  selectedKeys={[clientFilter || "all"]}
                >
                  <DropdownItem key="all">All Clients</DropdownItem>
                  {clientList.map((client) => (
                    <DropdownItem key={client.name}>{client.name}</DropdownItem>
                  ))}
                </DropdownMenu>
              </Dropdown>
            )}


            {/* Sort Dropdown */}
            {currentTab === "LIVE_PROJECT" && viewMode === 'list' && (
              <Dropdown>
                <DropdownTrigger>
                  <Button
                    variant="flat"
                    size="sm"
                    endContent={<ChevronDown size={14} />}
                    style={{
                      background: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.02)",
                      border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(0, 0, 0, 0.08)"
                    }}
                  >
                    {getSortDisplayText()}
                  </Button>
                </DropdownTrigger>
                <DropdownMenu
                  aria-label="Sort projects"
                  onAction={(key) => {
                    const [field, order] = key.split('-');
                    setSortBy(field);
                    setSortOrder(order);
                    setCurrentPage(1);
                  }}
                  selectedKeys={[`${sortBy}-${sortOrder}`]}
                >
                  <DropdownItem key="projectNumber-asc">Project Number (A-Z)</DropdownItem >
                  <DropdownItem key="projectNumber-desc">Project Number (Z-A)</DropdownItem>
                  < DropdownItem key="projectName-asc">Project Name (A-Z)</DropdownItem>
                  < DropdownItem key="projectName-desc">Project Name (Z-A)</DropdownItem >
                  < DropdownItem key="clientName-asc">Client Name (A-Z)</DropdownItem>
                  < DropdownItem key="clientName-desc">Client Name (Z-A)</DropdownItem>
                  < DropdownItem key="projectDate-asc">Date (Oldest First)</DropdownItem>
                  < DropdownItem key="projectDate-desc">Date (Newest First)</DropdownItem>
                </DropdownMenu >
              </Dropdown >
            )
            }

            {/* Items per page */}
            {
              viewMode === 'list' && (
                <Select
                  size="sm"
                  placeholder="Per Page"
                  className="w-28"
                  selectedKeys={[itemsPerPage.toString()]}
                  onSelectionChange={handleItemsPerPageChange}
                  classNames={{
                    trigger: isDark
                      ? "bg-white/5 border-white/10"
                      : "bg-black/5 border-gray-200/50"
                  }}
                >
                  <SelectItem key="5" value="5">5 / page</SelectItem>
                  <SelectItem key="10" value="10">10 / page</SelectItem>
                  <SelectItem key="25" value="25">25 / page</SelectItem>
                  <SelectItem key="50" value="50">50 / page</SelectItem>
                  <SelectItem key="100" value="100">100 / page</SelectItem>
                </Select>
              )
            }

            {/* Add Button */}
            {
              currentTab === "LIVE_PROJECT" && liveProjectPermissions.canAdd && (
                <Button
                  size="sm"
                  onPress={() => handleAdd("live")}
                  startContent={<Plus size={14} />}
                  className="text-white font-medium shadow-lg"
                  style={{ background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})` }}
                >
                  Add Project
                </Button>
              )
            }
            {
              currentTab === "TRAINING_PROJECT" && trainingProjectPermissions.canAdd && (
                <Button
                  size="sm"
                  onPress={() => handleAdd("training")}
                  startContent={<Plus size={14} />}
                  className="text-white font-medium shadow-lg"
                  style={{ background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})` }}
                >
                  Add Training
                </Button>
              )
            }
            {
              currentTab === "MANAGEMENT_PROJECT" && managementProjectPermissions.canAdd && (
                <Button
                  size="sm"
                  onPress={() => handleAdd("management")}
                  startContent={<Plus size={14} />}
                  className="text-white font-medium shadow-lg"
                  style={{ background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})` }}
                >
                  Add Project
                </Button>
              )
            }
            {
              isItTab && itProjectPermissions.canAdd && (
                <Button
                  size="sm"
                  onPress={() => handleAdd("it")}
                  startContent={<Plus size={14} />}
                  className="text-white font-medium shadow-lg"
                  style={{ background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})` }}
                >
                  Add Project
                </Button>
              )
            }
          </div >
        </div >

        {/* Content */}
        < div className="relative z-10" >
          {currentTab === "LIVE_PROJECT" && <LiveProject />}
          {currentTab === "TRAINING_PROJECT" && <TrainingProject />}
          {currentTab === "MANAGEMENT_PROJECT" && <ManagementProject />}
          {isItTab && <ITProject />}
        </div >

        {/* Pagination */}
        {
          viewMode === 'list' && totalPages > 1 && (
            <div
              className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl relative z-10"
              style={glassStyle}
            >
              <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, totalItems)} of {totalItems}
              </div>

              <Pagination
                total={totalPages}
                initialPage={1}
                page={currentPage}
                onChange={handlePageChange}
                size="sm"
                showControls
                color="primary"
                classNames={{
                  wrapper: isDark ? "bg-gray-800/50 rounded-xl" : "bg-white/70 rounded-xl backdrop-blur-md",
                }}
              />
            </div>
          )
        }

        {/* No Data State */}
        {
          !loading && ((viewMode === 'list' && ((currentTab === 'LIVE_PROJECT' && projectList.length === 0) || (currentTab === 'TRAINING_PROJECT' && trainingProjectList.length === 0))) || (viewMode === 'grouped' && groupedData.length === 0)) && (
            <div
              className="flex flex-col items-center justify-center py-20 rounded-xl relative z-10"
              style={glassStyle}
            >
              <FolderKanban className={`w-16 h-16 ${isDark ? 'text-gray-500' : 'text-gray-400'} mb-4`} />
              <p className={`font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>No projects found</p>
              <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>Try adjusting your search or filters</p>
            </div>
          )
        }

        {/* Results Summary */}
        {
          !loading && totalItems > 0 && (
            <div className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} text-center py-2 relative z-10`}>
              {searchTerm && `Search results for "${searchTerm}" • `}
              {currentTab === "LIVE_PROJECT" && filterStatus !== 'all' && `Filtered by ${getFilterDisplayText()} • `}
              {currentTab === "LIVE_PROJECT" && clientFilter && `Client: ${clientFilter} • `}
              {currentTab === "LIVE_PROJECT" && viewMode === 'list' && `Sorted by ${getSortDisplayText()} • `}
              {viewMode === 'grouped' && `Grouped by ${getGroupByDisplayText()} • `}
              Total: {totalItems} project{totalItems !== 1 ? 's' : ''}
            </div>
          )
        }
      </div >

      {/* Delete Modal */}
      {
        liveProjectPermissions.canDelete && (
          <DeleteConfirm
            isOpen={deleteModal}
            onClose={() => setDeleteModal(false)}
            handelDelete={() => handelDelete(selectedProject?._id)}
            deleteLoading={deleteLoading}
          />
        )
      }

      {/* Add/Edit Live Project Modal */}
      {
        (liveProjectPermissions.canAdd || liveProjectPermissions.canEdit) && addProjectModal && (
          <AddProject
            For={forPurpose}
            selectedProject={selectedProject}
            isOpen={addProjectModal}
            setSelectedProject={setSelectedProject}
            onClose={() => setAddProjectModal(false)}
            reLoad={() => {
              getProject();
            }}
            readOnly={forPurpose === 'edit' && !liveProjectPermissions.canEdit}
          />
        )
      }

      {/* Add/Edit Training Project Modal */}
      {
        (trainingProjectPermissions.canAdd || trainingProjectPermissions.canEdit) && addTrainingProject && (
          <AddTrainingProject
            For={forPurpose}
            selectedProject={selectedProject}
            isOpen={addTrainingProject}
            setSelectedProject={setSelectedProject}
            onClose={() => setAddTrainingProject(false)}
            reLoad={() => {
              getTrainingProject();
            }}
            readOnly={forPurpose === 'edit' && !trainingProjectPermissions.canEdit}
          />
        )
      }

      {/* Add/Edit Management Project Modal */}
      {
        (managementProjectPermissions.canAdd || managementProjectPermissions.canEdit) && addManagementProject && (
          <AddManagementProject
            isOpen={addManagementProject}
            onClose={() => {
              setAddManagementProject(false);
              setSelectedProject(null);
            }}
            forPurpose={forPurpose}
            selectedProject={selectedProject}
            onSuccess={() => {
              getManagementProject();
            }}
          />
        )
      }

      {/* Add/Edit IT Project Modal */}
      {
        (itProjectPermissions.canAdd || itProjectPermissions.canEdit) && addITProject && (
          <AddITProject
            isOpen={addITProject}
            onClose={() => {
              setAddITProject(false);
              setSelectedProject(null);
            }}
            forPurpose={forPurpose}
            kind={itKind}
            selectedProject={selectedProject}
            onSuccess={() => {
              getITProject();
            }}
          />
        )
      }

      {/* Project Details Modal */}
      <ProjectDetailsModal
        isOpen={detailsModal}
        onClose={() => {
          setDetailsModal(false);
          setDetailsProject(null);
        }}
        project={detailsProject}
      />
    </>
  );
}
