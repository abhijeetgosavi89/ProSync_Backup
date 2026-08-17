"use client";
import { DeleteCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Button } from "@heroui/button";
import { Select, SelectItem, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Pagination } from "@heroui/react";
import moment from "moment";
import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import DeleteConfirm from "@/app/components/DeleteConfirm";
import { addToast } from "@heroui/toast";
import CustomTable from "@/app/components/CustomTable";
import { DeleteIcon, EditIcon } from "@/app/utilities/icons";
import { ListFilter, X, Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Input } from "@heroui/input";
import AddCoordinatorModal from "./AddCoordinatorModal";
import { getPermissions } from "@/app/utilities/permissions"; // Import from utilities

export default function Coordinator() {
  const [coordinators, setCoordinators] = useState([]);
  const [loading, setLoading] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [selectedCoordinator, setSelectedCoordinator] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // search with debounce
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // add modal
  const [addModal, setAddModal] = useState(false);
  const [newCoordinatorName, setNewCoordinatorName] = useState("");
  const [addLoading, setAddLoading] = useState(false);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Sorting & Filtering
  const [sortConfig, setSortConfig] = useState(null); // { key: 'createdAt', direction: 'desc' }
  const [filterConfig, setFilterConfig] = useState({
    clientId: "",
    createdBy: "",
    dateRange: null // { from: Date, to: Date }
  });
  const [clients, setClients] = useState([]);

  const user = useSelector((state) => state.user.user);

  // Get permissions for current user
  const userPermissions = getPermissions(user?.userRole, 'coordinators');

  // Check if user can view this component at all
  if (!userPermissions.canView) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-gray-500 dark:text-gray-400">
        <p className="text-lg font-medium">Access Denied</p>
        <p className="text-sm">You don't have permission to view this page</p>
      </div>
    );
  }

  // debounce effect
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setCurrentPage(1);
    }, 500); // 500ms debounce
    return () => {
      clearTimeout(handler);
    };
  }, [searchTerm]);

  useEffect(() => {
    getCoordinators();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, itemsPerPage, debouncedSearch, sortConfig, filterConfig]); // Added filterConfig for real-time updates

  // Fetch clients for filter
  useEffect(() => {
    const fetchClients = async () => {
      try {
        const res = await PostCall('/client/get-all-clients-v2', { limit: 1000, filter: "all" }, user.token);
        if (res?.data?.clients) setClients(res.data.clients);
        else if (res?.data?.data) setClients(res.data.data);
      } catch (err) {
        console.error("Failed to fetch clients for filter", err);
      }
    };
    fetchClients();
  }, [user.token]);

  const getCoordinators = async () => {
    setLoading(true);
    try {
      const requestBody = {
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearch,
        sort: sortConfig,
        filters: {
          clientId: filterConfig.clientId,
          createdBy: filterConfig.createdBy,
          // Date range removed as per request
        }
      };

      const res = await PostCall("coordinator/list", requestBody, user.token, { suppressErrorToast: true });

      if (res.status === 200) {
        setCoordinators(res.data.data || []);
        setTotalPages(res.data.pagination?.totalPages || 1);
        setTotalItems(res.data.pagination?.totalItems || 0);
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Couldn't load coordinators",
        description: error?.userMessage || "Please try again.",
        color: "danger",
        timeout: 8000,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const handleAdd = () => {
    if (!userPermissions.canAdd) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to add coordinators",
        color: "danger",
      });
      return;
    }
    setAddModal(true);
    setSelectedCoordinator(null); // Reset selection
  };

  const handleEdit = (coordinator) => {
    if (!userPermissions.canEdit) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to edit coordinators",
        color: "danger",
      });
      return;
    }
    setSelectedCoordinator(coordinator);
    setAddModal(true);
  };

  const handleAddCoordinator = async () => {
    if (!userPermissions.canAdd) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to add coordinators",
        color: "danger",
      });
      return;
    }

    if (!newCoordinatorName.trim()) {
      addToast({ title: "Validation", description: "Name is required", color: "warning" });
      return;
    }

    setAddLoading(true);
    try {
      const res = await PostCall("coordinator", { fullName: newCoordinatorName }, user.token, { suppressErrorToast: true });
      if (res.status === 201) {
        addToast({ title: "Success", description: "Coordinator added successfully", color: "success" });
        setAddModal(false);
        setNewCoordinatorName("");
        getCoordinators();
      }
    } catch (error) {
      console.error("Error adding coordinator:", error);
      toastApiError(error, "Couldn't add coordinator");
    } finally {
      setAddLoading(false);
    }
  };

  const handelDelete = async (id) => {
    if (!userPermissions.canDelete) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to delete coordinators",
        color: "danger",
      });
      return;
    }

    setDeleteLoading(true);
    try {
      if (!id) return;
      const res = await DeleteCall("coordinator", { id }, user.token, { suppressErrorToast: true });
      if (res.status === 200) {
        addToast({
          title: "Success",
          description: "Coordinator deleted successfully",
          color: "success",
        });
        getCoordinators();
        setSelectedCoordinator(null);
        setDeleteModal(false);
      }
    } catch (error) {
      console.error("Error deleting coordinator:", error);
      toastApiError(error, "Couldn't delete coordinator");
    } finally {
      setDeleteLoading(false);
    }
  };

  // Columns for Coordinators table
  const columns = [
    ...(userPermissions.canEdit || userPermissions.canDelete ? [{ name: "Actions", key: "actions", align: "center" }] : []),
    { name: "Full Name", key: "fullName", isBold: true },
    { name: "Client", key: "client" },
    { name: "Created At", key: "createdAt" },
    { name: "Created By", key: "createdBy" },
    // { name: "Updated At", key: "updatedAt" },
    // { name: "Updated By", key: "updatedBy" },
  ];

  const formattedData = coordinators.map((item) => ({
    id: item._id,
    fullName: item.fullName,
    client: item.client?.name || '-',
    createdAt: moment(item.createdAt).format("MMM DD, YYYY"),
    createdBy: item.createdBy?.firstName ? `${item.createdBy.firstName} ${item.createdBy.lastName}`.trim() : item.createdBy || '-',
    updatedAt: moment(item.updatedAt).format("MMM DD, YYYY"),
    updatedBy: item.updatedBy,
    originalData: item,
  }));


  const renderCoordinatorRow = (item, index, styles) => (
    <tr key={index} className={styles.tr}>
      {/* Actions column - only show if user has edit or delete permissions */}
      {(userPermissions.canEdit || userPermissions.canDelete) && (
        <td className="whitespace-nowrap text-right text-sm font-medium">
          <div className="flex gap-2 items-center justify-center">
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
                  setSelectedCoordinator(item.originalData);
                }}
              />
            )}
          </div>
        </td>
      )}
      <td className={styles.tdBold}>{item.fullName}</td>
      <td className={styles.td}>{item.client}</td>
      <td className={styles.td}>{item.createdAt}</td>
      <td className={styles.td}>{item.createdBy}</td>
      {/* <td className={styles.td}>{item.updatedAt}</td> */}
      {/* <td className={styles.td}>{item.updatedBy}</td> */}
    </tr>
  );

  return (
    <>
      <div className="flex flex-col p-2 gap-2 w-[100%] rounded-lg bg-white dark:bg-gray-800">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
          {/* Add Coordinator Button - only show if user can add */}
          {userPermissions.canAdd && (
            <Button color="primary" onPress={handleAdd}>
              Add Coordinator
            </Button>
          )}

          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-end flex-1 w-full sm:w-auto">
            {/* Filter: Client */}
            <Select
              className="w-40"
              size="sm"
              placeholder="Filter Client"
              selectedKeys={filterConfig.clientId ? [filterConfig.clientId] : []}
              onChange={(e) => setFilterConfig(prev => ({ ...prev, clientId: e.target.value }))}
            >
              {clients.map((c) => <SelectItem key={c._id} value={c._id}>{c.name}</SelectItem>)}
            </Select>

            {/* Filter: Created By */}
            <Input
              className="w-40"
              size="sm"
              placeholder="Created By (ID)"
              value={filterConfig.createdBy}
              onChange={(e) => setFilterConfig(prev => ({ ...prev, createdBy: e.target.value }))}
            />
            {/* Clear Filters Button (only shows if filters active) */}
            {(filterConfig.clientId || filterConfig.createdBy) && (
              <Button
                size="sm"
                isIconOnly
                color="danger"
                variant="flat"
                onPress={() => setFilterConfig({ clientId: "", createdBy: "", dateRange: null })}
                title="Clear Filters"
              >
                <X className="h-4 w-4" />
              </Button>
            )}

            <Input
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full sm:max-w-xs"
              size="sm"
            />

            <Select
              size="sm"
              placeholder="Pages"
              className="w-20"
              selectedKeys={[itemsPerPage.toString()]}
              onSelectionChange={(keys) => {
                const value = Array.from(keys);
                if (value.length > 0) {
                  setItemsPerPage(parseInt(value[0]));
                  setCurrentPage(1);
                }
              }}
            >
              <SelectItem key="5" value="5">5</SelectItem>
              <SelectItem key="10" value="10">10</SelectItem>
              <SelectItem key="25" value="25">25</SelectItem>
              <SelectItem key="50" value="50">50</SelectItem>
              <SelectItem key="100" value="100">100</SelectItem>
            </Select>
          </div>
        </div>

        {/* Table Section */}
        <div className="min-h-[400px]">
          <CustomTable
            columns={columns}
            data={formattedData}
            loading={loading}
            renderRow={renderCoordinatorRow}
            theme="light"
            onSort={handleSort}
            sortConfig={sortConfig}
          />
        </div>

        {/* Pagination Section */}
        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-4 p-2">
            <div className="text-sm text-gray-600 dark:text-gray-400">
              Showing {(currentPage - 1) * itemsPerPage + 1} to{" "}
              {Math.min(currentPage * itemsPerPage, totalItems)} of {totalItems} entries
            </div>

            <Pagination
              total={totalPages}
              initialPage={1}
              page={currentPage}
              onChange={setCurrentPage}
              size="sm"
              showControls
              showShadow
              color="primary"
            />
          </div>
        )}

        {/* No Data State */}
        {!loading && coordinators.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-gray-500 dark:text-gray-400">
            <p className="text-lg font-medium">No coordinators found</p>
            <p className="text-sm">Try adjusting your search or filter criteria</p>
          </div>
        )}
      </div>

      {/* Delete Modal - only show if user can delete */}
      {userPermissions.canDelete && (
        <DeleteConfirm
          isOpen={deleteModal}
          onClose={() => setDeleteModal(false)}
          handelDelete={() => handelDelete(selectedCoordinator?._id)}
          deleteLoading={deleteLoading}
        />
      )}

      {/* Add/Edit Modal - only show if user can add */}
      {userPermissions.canAdd && (
        <AddCoordinatorModal
          isOpen={addModal}
          onClose={() => {
            setAddModal(false);
            setSelectedCoordinator(null);
          }}
          reLoad={() => getCoordinators()}
          initialData={selectedCoordinator}
        />
      )}
    </>
  );
}
