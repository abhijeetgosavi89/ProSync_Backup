"use client";
import { DeleteCall, GetCall, PatchCall, PostCall } from "@/app/assets/apicall";
import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader, Chip, Input, Pagination, Select, SelectItem } from "@heroui/react";
import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import AddError from "./AddError";
import DeleteConfirm from "@/app/components/DeleteConfirm";
import CustomTable from "@/app/components/CustomTable";
import { addToast } from "@heroui/toast";
import { DeleteIcon, EditIcon } from "@/app/utilities/icons";
import { getPermissions } from "@/app/utilities/permissions"; // Import from utilities
import { canManageRestricted } from "@/app/utilities/restrictedAdmins";
import {
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  Accordion,
  AccordionItem
} from "@heroui/dropdown";
import { ChevronDown, Group, List } from "lucide-react";

export default function Error({ externalAddTrigger = false, onAddTriggered = null }) {
  const [errorList, setErrorList] = useState([]);
  const [groupedData, setGroupedData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [selectedError, setSelectedError] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [addErrorModal, setAddErrorModal] = useState(false);
  const [forPurpose, setForPurpose] = useState("add");
  const [theme, setTheme] = useState("light");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("active");
  const [groupBy, setGroupBy] = useState(""); // '', 'errorCode', 'category'
  const [viewMode, setViewMode] = useState("list"); // 'list', 'grouped'

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Debounce search
  const [searchDebounce, setSearchDebounce] = useState("");

  const user = useSelector((state) => state.user.user);

  // Get permissions for current user
  const userPermissions = getPermissions(user?.userRole, 'errors');

  // External trigger: parent header's "Add Error Code" button opens the modal
  useEffect(() => {
    if (externalAddTrigger && userPermissions.canAdd) {
      setForPurpose("add");
      setAddErrorModal(true);
      if (onAddTriggered) onAddTriggered();
    }
  }, [externalAddTrigger]);

  // Check if user can view this component at all
  if (!userPermissions.canView) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-gray-500 dark:text-gray-400">
        <p className="text-lg font-medium">Access Denied</p>
        <p className="text-sm">You don't have permission to view this page</p>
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

  useEffect(() => {
    getErrorList();
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme) {
      setTheme(savedTheme);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, itemsPerPage, searchTerm, filterStatus, groupBy]);

  const getErrorList = async () => {
    setLoading(true);
    try {
      const requestBody = {
        page: currentPage,
        limit: itemsPerPage,
        search: searchTerm,
        filter: filterStatus,
        groupBy: viewMode === 'grouped' ? groupBy : ''
      };

      const res = await PostCall("error/get-all-errors-v2", requestBody, user.token);

      if (res.status === 200 && res.data.success) {
        if (res.data.grouped) {
          setGroupedData(res.data.data || []);
          setTotalItems(res.data.pagination?.totalItems || 0);
        } else {
          setErrorList(res.data.errors || []);
          setTotalPages(res.data.pagination?.totalPages || 1);
          setTotalItems(res.data.pagination?.totalItems || 0);
        }
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: "Failed to fetch error codes",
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
        description: "You don't have permission to delete error codes",
        color: "danger",
      });
      return;
    }

    setDeleteLoading(true);
    try {
      if (!id) return;
      const res = await DeleteCall("error", { id: id, updatedBy: user._id }, user.token);
      if (res.status == 200) {
        addToast({
          title: "Success",
          description: "Error Code Deleted successfully",
          color: "success",
        });
        getErrorList();
        setSelectedError(null);
        setDeleteModal(false);
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: "Failed to delete error code",
        color: "danger",
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  // Disable / enable one error: it stops being offered on new tasks; errors already added, reports and stats are untouched
  const handleToggleActive = async (error) => {
    if (!canManageRestricted(user)) {
      addToast({ title: "Access Denied", description: "You don't have permission to change error codes", color: "danger" });
      return;
    }
    const turnOn = error.isActive === false;
    try {
      const res = await PatchCall(`error/${error._id}/status`, { isActive: turnOn }, user.token);
      if (res?.status === 200) {
        addToast({ title: "Success", description: turnOn ? `${error.errorTypeId} enabled` : `${error.errorTypeId} disabled: hidden when adding errors, old data unchanged`, color: "success" });
        getErrorList();
      }
    } catch (e) {
      addToast({ title: "Error", description: "Could not change the error status", color: "danger" });
    }
  };

  const handleEdit = (error) => {
    if (!userPermissions.canEdit) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to edit error codes",
        color: "danger",
      });
      return;
    }

    setForPurpose("edit");
    setSelectedError(error);
    setAddErrorModal(true);
  };

  const handleAdd = () => {
    if (!userPermissions.canAdd) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to add error codes",
        color: "danger",
      });
      return;
    }

    setForPurpose("add");
    setAddErrorModal(true);
  };

  // Handle search input with debounce
  const handleSearchChange = (value) => {
    setSearchDebounce(value);
  };

  // Handle filter change
  const handleFilterChange = (status) => {
    setFilterStatus(status);
    setCurrentPage(1);
  };

  // Handle items per page change
  const handleItemsPerPageChange = (keys) => {
    const value = Array.from(keys);
    if (value.length > 0) {
      setItemsPerPage(parseInt(value));
      setCurrentPage(1);
    }
  };

  // Handle page change
  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  // Handle view mode change
  const handleViewModeChange = (mode) => {
    setViewMode(mode);
    if (mode === 'grouped' && !groupBy) {
      setGroupBy('errorCode'); // Default grouping
    }
    setCurrentPage(1);
  };

  // Handle group by change
  const handleGroupByChange = (group) => {
    setGroupBy(group);
    setCurrentPage(1);
  };

  const errorColumns = [
    ...(userPermissions.canEdit || userPermissions.canDelete ? [{ name: "Actions", key: "actions", align: "center" }] : []),
    { name: "Error Code", key: "errorTypeId" },
    { name: "Description", key: "description", isBold: true },
    { name: "Category", key: "categoryName" },
    { name: "Current Status", key: "status", align: "center" },
    { name: "Color Code", key: "colorCode", align: "center" },
  ];

  const formattedErrorData = errorList.map((item) => ({
    id: item._id,
    description: item.description,
    errorTypeId: item.errorTypeId,
    categoryName: item.category?.name || "Uncategorized",
    categoryColor: item.category?.color || "#6B7280",
    status: null,
    colorCode: null,
    isDeleted: item.isDeleted,
    isActive: item.isActive !== false,
    textColor: item.textColor,
    originalData: item,
  }));

  const renderErrorRow = (item, index, styles) => (
    <tr key={index} className={styles.tr}>
      {/* Actions column - only show if user has edit or delete permissions */}
      {(userPermissions.canEdit || userPermissions.canDelete) && (
        <td className="whitespace-nowrap text-sm font-medium">
          <div className="flex gap-2 items-center justify-center">
            {userPermissions.canEdit && (
              <EditIcon
                height="15px"
                width="15px"
                className="cursor-pointer hover:text-blue-600 transition-colors"
                onClick={() => handleEdit(item.originalData)}
              />
            )}
            {canManageRestricted(user) && !item.isDeleted && (
              <button type="button" onClick={() => handleToggleActive(item.originalData)} className={`text-[11px] font-semibold hover:underline ${item.isActive ? "text-amber-700" : "text-emerald-700"}`} title={item.isActive ? "Hide from new tasks (old data stays)" : "Offer again on new tasks"}>
                {item.isActive ? "Disable" : "Enable"}
              </button>
            )}
            {userPermissions.canDelete && (
              <DeleteIcon
                height="15px"
                width="15px"
                className="cursor-pointer hover:text-red-600 transition-colors"
                onClick={() => {
                  setDeleteModal(true);
                  setSelectedError(item.originalData);
                }}
              />
            )}
          </div>
        </td>
      )}
      <td className={styles.td}>{item.errorTypeId}</td>
      <td className={styles.tdBold}>{item.description}</td>
      <td className={styles.td}>
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: item.categoryColor }}
          />
          {item.categoryName}
        </div>
      </td>
      <td className={`${styles.td} text-center`}>
        {item.isDeleted ? (
          <Chip size="sm" color="danger" variant="faded">
            Deleted
          </Chip>
        ) : !item.isActive ? (
          <Chip size="sm" color="warning" variant="faded">
            Disabled
          </Chip>
        ) : (
          <Chip size="sm" color="success" variant="faded">
            Present
          </Chip>
        )}
      </td>
      <td className={`${styles.td} text-center`}>
        <Chip
          size="sm"
          style={{
            backgroundColor: item.textColor,
            width: "20px",
            height: "20px",
            minWidth: "20px",
          }}
        />
      </td>
    </tr>
  );

  // Render grouped view
  const renderGroupedView = () => {
    return (
      <div className="space-y-4">
        {groupedData.map((group, index) => (
          <Card key={index}>
            <CardHeader className="pb-2">
              <div className="flex justify-between items-center w-full">
                <div className="flex items-center gap-3">
                  {group.categoryColor && (
                    <span
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: group.categoryColor }}
                    />
                  )}
                  <h3 className="text-lg font-semibold">
                    {group.groupName}
                  </h3>
                </div>
                <Chip size="sm" color="primary" variant="flat">
                  {group.count} error{group.count !== 1 ? 's' : ''}
                </Chip>
              </div>
            </CardHeader>
            <CardBody>
              <div className="space-y-2">
                {group.errors.map((error, errorIndex) => (
                  <div key={errorIndex} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                    <div className="flex items-center space-x-4">
                      <div
                        className="w-4 h-4 rounded-full"
                        style={{ backgroundColor: error.textColor }}
                      />
                      <div>
                        <p className="font-medium">{error.errorTypeId}</p>
                        <p className="text-sm text-gray-600 dark:text-gray-300">{error.description}</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Chip
                        size="sm"
                        color={error.isDeleted ? "danger" : error.isActive === false ? "warning" : "success"}
                        variant="faded"
                      >
                        {error.isDeleted ? "Deleted" : error.isActive === false ? "Disabled" : "Present"}
                      </Chip>
                      {/* Actions for grouped view - only show if user has permissions */}
                      {(userPermissions.canEdit || userPermissions.canDelete) && (
                        <div className="flex gap-2">
                          {userPermissions.canEdit && (
                            <EditIcon
                              height="15px"
                              width="15px"
                              className="cursor-pointer hover:text-blue-600 transition-colors"
                              onClick={() => handleEdit(error)}
                            />
                          )}
                          {canManageRestricted(user) && !error.isDeleted && (
                            <button type="button" onClick={() => handleToggleActive(error)} className={`text-[11px] font-semibold hover:underline ${error.isActive === false ? "text-emerald-700" : "text-amber-700"}`}>
                              {error.isActive === false ? "Enable" : "Disable"}
                            </button>
                          )}
                          {userPermissions.canDelete && (
                            <DeleteIcon
                              height="15px"
                              width="15px"
                              className="cursor-pointer hover:text-red-600 transition-colors"
                              onClick={() => {
                                setDeleteModal(true);
                                setSelectedError(error);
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

  // Get display text for filter button
  const getFilterDisplayText = () => {
    switch (filterStatus) {
      case 'active':
        return 'Active Only';
      case 'deleted':
        return 'Deleted Only';
      case 'all':
        return 'All Errors';
      default:
        return 'All Errors';
    }
  };

  const getGroupByDisplayText = () => {
    switch (groupBy) {
      case 'errorCode':
        return 'Error Code';
      case 'category':
        return 'Category';
      default:
        return 'Select Grouping';
    }
  };

  return (
    <>
      <div className="flex flex-col p-2 gap-2 w-full rounded-lg bg-white dark:bg-gray-800">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
          {/* Add Error Button - only show if user can add */}
          {userPermissions.canAdd && (
            <Button
              size="sm"
              onPress={handleAdd}
              color="success"
            >
              Add Error Code
            </Button>
          )}

          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-end flex-1 w-full sm:w-auto">
            <Input
              placeholder="Search errors..."
              value={searchDebounce}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full sm:max-w-md"
              size="sm"
              variant="bordered"
            />

            <div className="flex gap-2 items-center flex-wrap">
              {/* View Mode Toggle */}
              <div className="flex border rounded-lg overflow-hidden">
                <Button
                  size="sm"
                  color={viewMode === 'list' ? 'primary' : 'default'}
                  variant={viewMode === 'list' ? 'solid' : 'light'}
                  onClick={() => handleViewModeChange('list')}
                  startContent={<List size={16} />}
                >
                  List
                </Button>
                <Button
                  size="sm"
                  color={viewMode === 'grouped' ? 'primary' : 'default'}
                  variant={viewMode === 'grouped' ? 'solid' : 'light'}
                  onClick={() => handleViewModeChange('grouped')}
                  startContent={<Group size={16} />}
                >
                  Grouped
                </Button>
              </div>

              {/* Group By Dropdown (only show in grouped mode) */}
              {viewMode === 'grouped' && (
                <Dropdown>
                  <DropdownTrigger>
                    <Button variant="bordered" size="sm" endContent={<ChevronDown size={16} />}>
                      Group by: {getGroupByDisplayText()}
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu
                    aria-label="Group by options"
                    onAction={(key) => handleGroupByChange(key)}
                    selectedKeys={[groupBy]}
                  >
                    <DropdownItem key="errorCode">Error Code</DropdownItem>
                    <DropdownItem key="category">Category</DropdownItem>
                  </DropdownMenu>
                </Dropdown>
              )}

              {/* Filter Dropdown */}
              <Dropdown>
                <DropdownTrigger>
                  <Button variant="bordered" size="sm" endContent={<ChevronDown size={16} />}>
                    Filter: {getFilterDisplayText()}
                  </Button>
                </DropdownTrigger>
                <DropdownMenu
                  aria-label="Filter errors"
                  onAction={(key) => handleFilterChange(key)}
                  selectedKeys={[filterStatus]}
                >
                  <DropdownItem key="all">All Errors</DropdownItem>
                  <DropdownItem key="active">Active Only</DropdownItem>
                  <DropdownItem key="deleted">Deleted Only</DropdownItem>
                </DropdownMenu>
              </Dropdown>

              {/* Items per page (only show in list mode) */}
              {viewMode === 'list' && (
                <Select
                  size="sm"
                  placeholder="Per Page"
                  className="w-24"
                  selectedKeys={[itemsPerPage.toString()]}
                  onSelectionChange={handleItemsPerPageChange}
                >
                  <SelectItem key="5" value="5">5</SelectItem>
                  <SelectItem key="10" value="10">10</SelectItem>
                  <SelectItem key="25" value="25">25</SelectItem>
                  <SelectItem key="50" value="50">50</SelectItem>
                  <SelectItem key="100" value="100">100</SelectItem>
                </Select>
              )}
            </div>
          </div>
        </div>

        {/* Content Section */}
        <div className="min-h-[400px]">
          {loading ? (
            <div className="flex justify-center items-center py-8">
              <div>Loading...</div>
            </div>
          ) : viewMode === 'grouped' ? (
            renderGroupedView()
          ) : (
            <CustomTable
              columns={errorColumns}
              data={formattedErrorData}
              loading={loading}
              renderRow={renderErrorRow}
              theme={theme}
            />
          )}
        </div>

        {/* Pagination Section (only for list view) */}
        {viewMode === 'list' && totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-4 p-2">
            <div className="text-sm text-gray-600 dark:text-gray-400">
              Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, totalItems)} of {totalItems} entries
            </div>

            <Pagination
              total={totalPages}
              initialPage={1}
              page={currentPage}
              onChange={handlePageChange}
              size="sm"
              showControls
              showShadow
              color="primary"
              classNames={{
                wrapper: "gap-0 overflow-visible h-8 rounded border border-divider",
                item: "w-8 h-8 text-small rounded-none bg-transparent",
                cursor: "bg-gradient-to-b shadow-lg from-default-500 to-default-800 dark:from-default-300 dark:to-default-100 text-white font-bold",
              }}
            />
          </div>
        )}

        {/* No Data State */}
        {!loading && ((viewMode === 'list' && errorList.length === 0) || (viewMode === 'grouped' && groupedData.length === 0)) && (
          <div className="flex flex-col items-center justify-center py-8 text-gray-500 dark:text-gray-400">
            <p className="text-lg font-medium">No error codes found</p>
            <p className="text-sm">Try adjusting your search or filter criteria</p>
          </div>
        )}

        {/* Results Summary */}
        {!loading && totalItems > 0 && (
          <div className="text-xs text-gray-500 dark:text-gray-400 text-center py-2">
            {searchTerm && `Search results for "${searchTerm}" • `}
            {filterStatus !== 'all' && `Filtered by ${getFilterDisplayText()} • `}
            {viewMode === 'grouped' && `Grouped by ${getGroupByDisplayText()} • `}
            Total: {totalItems} error code{totalItems !== 1 ? 's' : ''}
          </div>
        )}
      </div>

      {/* Delete Modal - only show if user can delete */}
      {userPermissions.canDelete && (
        <DeleteConfirm
          isOpen={deleteModal}
          onClose={() => setDeleteModal(false)}
          handelDelete={() => handelDelete(selectedError?._id)}
          deleteLoading={deleteLoading}
        />
      )}

      {/* Add/Edit Modal - only show if user can add or edit */}
      {(userPermissions.canAdd || userPermissions.canEdit) && addErrorModal && (
        <AddError
          For={forPurpose}
          selectedError={selectedError}
          isOpen={addErrorModal}
          setSelectedError={setSelectedError}
          onClose={() => setAddErrorModal(false)}
          reLoad={() => {
            getErrorList();
          }}
          readOnly={forPurpose === 'edit' && !userPermissions.canEdit}
        />
      )}
    </>
  );
}
