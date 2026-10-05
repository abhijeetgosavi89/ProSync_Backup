"use client";
import { DeleteCall, GetCall, PostCall } from "@/app/assets/apicall";
import { Button } from "@heroui/button";
import { Chip, Input, Pagination, Select, SelectItem, Spinner, Tooltip } from "@heroui/react";
import { PatchCall } from "@/app/assets/apicall";
import moment from "moment";
import React, { useEffect, useState } from "react";
import AddClientModal from "./AddClientModal";
import ClientAnalyticsModal from "./ClientAnalyticsModal";
import { useSelector } from "react-redux";
import DeleteConfirm from "@/app/components/DeleteConfirm";
import { addToast } from "@heroui/toast";
import CustomTable from "@/app/components/CustomTable";
import { DeleteIcon, EditIcon } from "@/app/utilities/icons";
import {
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
} from "@heroui/dropdown";
import { getPermissions } from "@/app/utilities/permissions";
import { BarChart3, Building2, Search, Filter, Plus, Users, TrendingUp, UserCheck, UserX, ClipboardCheck } from "lucide-react";
import { useTheme } from "@/app/components/ThemeProvider";

/** Task Review Form mode per client. Default is Optional; clients switched on before this existed stay Mandatory. */
const REVIEW_MODES = {
  mandatory: { label: "Mandatory", hint: "Must be filled before a task can be saved as Completed", cls: "bg-red-600 text-white", badge: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" },
  optional: { label: "Optional", hint: "Shown when completing a task; can be skipped", cls: "bg-blue-600 text-white", badge: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  off: { label: "Off", hint: "Not shown for this client", cls: "bg-gray-500 text-white", badge: "bg-gray-100 text-gray-500 dark:bg-gray-700/40 dark:text-gray-400" },
};
const reviewModeOf = (c) => (REVIEW_MODES[c?.taskReviewFormMode] ? c.taskReviewFormMode : c?.taskReviewFormEnabled ? "mandatory" : "optional");

function ReviewModeControl({ mode, editable, saving, onChange, clientName }) {
  if (!editable) {
    return (
      <Tooltip content={`QC review form: ${REVIEW_MODES[mode].hint}`}>
        <span className={`inline-flex items-center gap-1 text-[10px] font-semibold rounded-full px-2 py-0.5 shrink-0 ${REVIEW_MODES[mode].badge}`}>
          <ClipboardCheck size={11} /> Review {REVIEW_MODES[mode].label.toLowerCase()}
        </span>
      </Tooltip>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 shrink-0" role="radiogroup" aria-label={`QC review form for ${clientName}`}>
      <ClipboardCheck size={13} className="text-gray-400" />
      <span className={`inline-flex rounded-lg border border-gray-200 dark:border-gray-700 p-0.5 bg-gray-50 dark:bg-gray-800/60 ${saving ? "opacity-60 pointer-events-none" : ""}`}>
        {Object.entries(REVIEW_MODES).map(([key, m]) => (
          <Tooltip key={key} content={m.hint}>
            <button
              type="button"
              role="radio"
              aria-checked={mode === key}
              onClick={() => onChange(key)}
              className={`px-2 py-0.5 text-[10px] font-semibold rounded-md transition-colors ${mode === key ? m.cls : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"}`}
            >
              {m.label}
            </button>
          </Tooltip>
        ))}
      </span>
    </span>
  );
}

export default function Client() {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isAddClientModalOpen, setIsAddClientModalOpen] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [selectedClient, setSelectedClient] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [forPurpose, setForPurpose] = useState("add");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("active");
  const [analyticsModalOpen, setAnalyticsModalOpen] = useState(false);
  const [analyticsClient, setAnalyticsClient] = useState(null);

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
  const userPermissions = getPermissions(user, 'clients');
  const [reviewSaving, setReviewSaving] = useState(null);

  // Debounce search effect
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchTerm(searchDebounce);
      setCurrentPage(1);
    }, 500);

    return () => clearTimeout(timer);
  }, [searchDebounce]);

  useEffect(() => {
    getClients();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, itemsPerPage, searchTerm, filterStatus]);

  const getClients = async () => {
    setLoading(true);
    try {
      const requestBody = {
        page: currentPage,
        limit: itemsPerPage,
        search: searchTerm,
        filter: filterStatus
      };

      const res = await PostCall("client/get-all-clients-v2", requestBody, user.token);

      if (res.status === 200 && res.data.success) {
        setClients(res.data.clients || []);
        setTotalPages(res.data.pagination?.totalPages || 1);
        setTotalItems(res.data.pagination?.totalItems || 0);
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: "Failed to fetch clients",
        color: "danger",
      });
    } finally {
      setLoading(false);
    }
  };

  const handelDelete = async (id) => {
    if (!userPermissions.canDelete) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to delete clients",
        color: "danger",
      });
      return;
    }

    setDeleteLoading(true);
    try {
      if (!id) return;
      const res = await DeleteCall("client", { id: id, userId: user._id }, user.token);
      if (res.status == 200) {
        addToast({
          title: "Success",
          description: "Client Deleted successfully",
          color: "success",
        });
        getClients();
        setSelectedClient(null);
        setDeleteModal(false);
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: "Failed to delete client",
        color: "danger",
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleEdit = (client) => {
    if (!userPermissions.canEdit) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to edit clients",
        color: "danger",
      });
      return;
    }

    setForPurpose("edit");
    setSelectedClient(client);
    setIsAddClientModalOpen(true);
  };

  const handleAdd = () => {
    if (!userPermissions.canAdd) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to add clients",
        color: "danger",
      });
      return;
    }

    setForPurpose("add");
    setIsAddClientModalOpen(true);
  };

  // 📋 Task Review Form (2nd QC – Rework Cause Verification) per client.
  const canToggleReview = ["admin", "super", "super developer"].includes(String(user?.userRole || "").toLowerCase());
  const setReviewMode = async (client, mode) => {
    const previous = reviewModeOf(client);
    if (mode === previous) return;
    setReviewSaving(client._id);
    setClients((list) => list.map((c) => (c._id === client._id ? { ...c, taskReviewFormMode: mode } : c)));
    try {
      const res = await PatchCall(`client/${client._id}/task-review-form`, { mode }, user.token, { suppressErrorToast: true });
      addToast({ title: res?.data?.message || `Review form ${REVIEW_MODES[mode].label.toLowerCase()}`, color: "success" });
    } catch (error) {
      setClients((list) => list.map((c) => (c._id === client._id ? { ...c, taskReviewFormMode: previous } : c)));
      addToast({ title: "Couldn't update the review form setting", description: error?.response?.data?.message, color: "danger" });
    } finally {
      setReviewSaving(null);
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

  // Stats calculation
  const stats = {
    total: totalItems,
    active: clients.filter(c => c.active).length,
    inactive: clients.filter(c => !c.active).length,
  };

  const columns = [
    ...(userPermissions.canEdit || userPermissions.canDelete ? [{ name: "Actions", key: "actions", align: "center" }] : []),
    { name: "Name", key: "name", isBold: true },
    { name: "Short Name", key: "shortName" },
    { name: "Email", key: "email" },
    { name: "Address", key: "address" },
    { name: "Joining Date", key: "joiningDate" },
    { name: "Modified By", key: "modifiedBy" },
    { name: "Status", key: "active", align: "center" },
  ];

  const formattedData = clients.map((item) => ({
    id: item._id,
    name: item.name,
    shortName: item.shortName || "-",
    email: item.email,
    address: item.address,
    joiningDate: moment(item.createdAt).format("MMMM DD, YYYY"),
    modifiedBy: item.ModifyBy || "N/A",
    active: item.active,
    isDeleted: item.active,
    originalData: item,
  }));

  const renderClientRow = (item, index, tableStyles) => (
    <tr key={index} className={tableStyles.tr}>
      {(userPermissions.canEdit || userPermissions.canDelete) && (
        <td className="whitespace-nowrap text-right text-sm font-medium">
          <div className="flex gap-2 items-center justify-center">
            <BarChart3
              size={15}
              className="cursor-pointer hover:text-purple-600 transition-colors text-gray-500"
              onClick={() => {
                setAnalyticsClient(item.originalData);
                setAnalyticsModalOpen(true);
              }}
              title="View Analytics"
            />
            {userPermissions.canEdit && (
              <EditIcon
                height="15px"
                width="15px"
                className="cursor-pointer hover:text-blue-600 transition-colors"
                onClick={() => handleEdit(item.originalData)}
              />
            )}
            {userPermissions.canDelete && (
              <DeleteIcon
                height="15px"
                width="15px"
                className="cursor-pointer hover:text-red-600 transition-colors"
                onClick={() => {
                  setDeleteModal(true);
                  setSelectedClient(item.originalData);
                }}
              />
            )}
          </div>
        </td>
      )}
      <td className={tableStyles.tdBold}>
        <div className="flex items-center gap-3">
          <span>{item.name}</span>
          <ReviewModeControl
            mode={reviewModeOf(item.originalData)}
            editable={canToggleReview}
            saving={reviewSaving === item.originalData._id}
            onChange={(m) => setReviewMode(item.originalData, m)}
            clientName={item.name}
          />
        </div>
      </td>
      <td className={tableStyles.td}>{item.shortName}</td>
      <td className={tableStyles.td}>{item.email}</td>
      <td className={tableStyles.td}>{item.address}</td>
      <td className={tableStyles.td}>{item.joiningDate}</td>
      <td className={tableStyles.td}>{item.modifiedBy}</td>
      <td className={`${tableStyles.td} text-center`}>
        {!item.isDeleted ? (
          <Chip size="sm" color="danger" variant="flat">Inactive</Chip>
        ) : (
          <Chip size="sm" color="success" variant="flat">Active</Chip>
        )}
      </td>
    </tr>
  );

  const getFilterDisplayText = () => {
    switch (filterStatus) {
      case 'active': return 'Active Only';
      case 'deleted': return 'Inactive Only';
      case 'all': return 'All Clients';
      default: return 'All Clients';
    }
  };

  // Check if user can view this component at all
  if (!userPermissions.canView) {
    return (
      <div
        className="flex flex-col items-center justify-center py-20 rounded-2xl"
        style={glassStyle}
      >
        <Building2 className={`w-16 h-16 ${isDark ? 'text-gray-500' : 'text-gray-400'} mb-4`} />
        <p className={`text-lg font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>Access Denied</p>
        <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>You don't have permission to view this page</p>
      </div>
    );
  }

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
                <Building2 className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white">Client Directory</h1>
                <p className="text-white/80 text-sm">Manage your organization's clients</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-4">
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                <p className="text-3xl font-bold text-white">{stats.total}</p>
                <p className="text-white/70 text-xs">Total Clients</p>
              </div>
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                <p className="text-3xl font-bold text-white">{stats.active}</p>
                <p className="text-white/70 text-xs">Active</p>
              </div>
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                <p className="text-3xl font-bold text-white">{stats.inactive}</p>
                <p className="text-white/70 text-xs">Inactive</p>
              </div>
            </div>
          </div>
        </div>

        {/* Toolbar with Glass Effect */}
        <div
          className="flex flex-col md:flex-row justify-between items-center gap-3 p-4 rounded-xl relative z-10"
          style={glassStyle}
        >
          <div className="flex-1 w-full md:w-auto relative">
            <Input
              placeholder="Search clients..."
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
            {/* Filter Dropdown */}
            <Dropdown>
              <DropdownTrigger>
                <Button
                  variant="flat"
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
                aria-label="Filter clients"
                onAction={(key) => handleFilterChange(key)}
                selectedKeys={[filterStatus]}
              >
                <DropdownItem key="all">All Clients</DropdownItem>
                <DropdownItem key="active">Active Only</DropdownItem>
                <DropdownItem key="deleted">Inactive Only</DropdownItem>
              </DropdownMenu>
            </Dropdown>

            {/* Items per page */}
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

            {/* Add Client Button */}
            {userPermissions.canAdd && (
              <Button
                onPress={handleAdd}
                startContent={<Plus className="w-4 h-4" />}
                className="text-white font-medium shadow-lg"
                style={{
                  background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`
                }}
              >
                Add Client
              </Button>
            )}
          </div>
        </div>

        {/* Table Section with Glass Effect */}
        <div
          className="min-h-[400px] rounded-xl overflow-hidden relative z-10"
          style={glassStyle}
        >
          {loading ? (
            <div className="flex justify-center py-20">
              <Spinner size="lg" color="primary" />
            </div>
          ) : clients.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20">
              <Building2 className={`w-16 h-16 ${isDark ? 'text-gray-500' : 'text-gray-400'} mb-4`} />
              <p className={`font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>No clients found</p>
              <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>Try adjusting your search or filters</p>
            </div>
          ) : (
            <CustomTable
              columns={columns}
              data={formattedData}
              loading={loading}
              renderRow={renderClientRow}
              theme={theme}
            />
          )}
        </div>

        {/* Pagination Section */}
        {totalPages > 1 && (
          <div
            className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl relative z-10"
            style={glassStyle}
          >
            <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
              Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, totalItems)} of {totalItems} entries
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
        )}

        {/* Results Summary */}
        {!loading && clients.length > 0 && (
          <div className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} text-center py-2 relative z-10`}>
            {searchTerm && `Search results for "${searchTerm}" • `}
            {filterStatus !== 'all' && `Filtered by ${getFilterDisplayText()} • `}
            Total: {totalItems} client{totalItems !== 1 ? 's' : ''}
          </div>
        )}
      </div>

      {/* Delete Modal */}
      {userPermissions.canDelete && (
        <DeleteConfirm
          isOpen={deleteModal}
          onClose={() => setDeleteModal(false)}
          handelDelete={() => handelDelete(selectedClient?._id)}
          deleteLoading={deleteLoading}
        />
      )}

      {/* Add/Edit Modal */}
      {(userPermissions.canAdd || userPermissions.canEdit) && isAddClientModalOpen && (
        <AddClientModal
          For={forPurpose}
          client={selectedClient}
          isOpen={isAddClientModalOpen}
          setSelectedClient={setSelectedClient}
          onClose={() => setIsAddClientModalOpen(false)}
          reLoad={() => {
            getClients();
          }}
          readOnly={forPurpose === 'edit' && !userPermissions.canEdit}
        />
      )}

      {/* Client Analytics Modal */}
      <ClientAnalyticsModal
        isOpen={analyticsModalOpen}
        onClose={() => {
          setAnalyticsModalOpen(false);
          setAnalyticsClient(null);
        }}
        client={analyticsClient}
      />
    </>
  );
}
