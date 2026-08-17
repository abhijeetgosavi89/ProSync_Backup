"use client";
import { DeleteCall, GetCall, PostCall } from "@/app/assets/apicall";
import { Button } from "@heroui/button";
import { Chip, Pagination, Select, SelectItem } from "@heroui/react";
import moment from "moment";
import React, { useEffect, useState, useCallback } from "react";
import AddVaccancy from "./AddVaccancy";
import { useSelector } from "react-redux";
import DeleteConfirm from "@/app/components/DeleteConfirm";
import { addToast } from "@heroui/toast";
import CustomTable from "@/app/components/CustomTable";
import { Delete, Edit, Eye, Users } from "lucide-react";
import { DeleteIcon, EditIcon, EyeIcon } from "@/app/utilities/icons";
import { Input } from "@heroui/input";
import {
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
} from "@heroui/dropdown";

export default function Vacancy() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isAddJobModalOpen, setIsAddJobModalOpen] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [selectedJob, setSelectedJob] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [forPurpose, setForPurpose] = useState("add");
  const [theme, setTheme] = useState("light");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("active");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Debounce search
  const [searchDebounce, setSearchDebounce] = useState("");

  const user = useSelector((state) => state.user.user);

  // Debounce search effect
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchTerm(searchDebounce);
      setCurrentPage(1);
    }, 500);

    return () => clearTimeout(timer);
  }, [searchDebounce]);

  useEffect(() => {
    getJobs();
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme) {
      setTheme(savedTheme);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, itemsPerPage, searchTerm, filterStatus]);

  const getJobs = async () => {
    setLoading(true);
    try {
      const requestBody = {
        page: currentPage,
        limit: itemsPerPage,
        search: searchTerm,
        filter: filterStatus
      };

      const res = await PostCall("jobs/get-all-jobs", requestBody, user.token);
      
      if (res.status === 200) {
        setJobs(res.data.jobs || []);
        setTotalPages(res.data.pagination?.totalPages || 1);
        setTotalItems(res.data.pagination?.totalItems || 0);
      }else if(res.status === 204){
        addToast({
        title: "No Vaccncy Found",
        description: "No Vaccancy to fetch",
        color: "danger",
      });
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: "Failed to fetch job vacancies",
        color: "danger",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    setDeleteLoading(true);
    try {
      if (!id) return;
      const res = await DeleteCall("jobs", { id: id }, user.token);
      if (res.status == 200) {
        addToast({
          title: "Success",
          description: "Job vacancy deleted successfully",
          color: "success",
        });
        getJobs();
        setSelectedJob(null);
        setDeleteModal(false);
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: "Failed to delete job vacancy",
        color: "danger",
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleToggleStatus = async (job) => {
    try {
      const res = await PostCall("jobs/toggle-status", { 
        jobId: job._id, 
        isActive: !job.isActive 
      }, user.token);
      
      if (res.status === 200) {
        addToast({
          title: "Success",
          description: `Job ${!job.isActive ? 'activated' : 'deactivated'} successfully`,
          color: "success",
        });
        getJobs();
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: "Failed to update job status",
        color: "danger",
      });
    }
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

  // Define columns for the table
  const columns = [
    { name: "Actions", key: "actions", align: "center" },
    { name: "Job Title", key: "title", isBold: true },
    { name: "Department", key: "department" },
    { name: "Location", key: "location" },
    { name: "Job Type", key: "jobType" },
    { name: "Experience", key: "experience" },
    { name: "Applications", key: "applications", align: "center" },
    { name: "Deadline", key: "deadline" },
    { name: "Status", key: "status", align: "center" },
  ];

  // Format data for the table
  const formattedData = jobs.map((item) => ({
    id: item._id,
    title: item.title,
    department: item.department,
    location: item.location,
    jobType: item.jobType,
    experience: item.experience,
    applications: item.applicationCount || 0,
    deadline: moment(item.applicationDeadline).format("MMM DD, YYYY"),
    status: null,
    isActive: item.isActive,
    isExpired: moment().isAfter(moment(item.applicationDeadline)),
    originalData: item,
  }));

  // Custom row rendering
  const renderJobRow = (item, index, styles) => (
    <tr key={index} className={styles.tr}>
      <td className="whitespace-nowrap text-right text-sm font-medium">
        <div className="flex gap-2 items-center justify-center">
          <button
            className="p-1 hover:bg-gray-100 rounded"
            onClick={() => {
              // Navigate to applications view
              window.location.href = `/admin/applications?jobId=${item.id}`;
            }}
            title="View Applications"
          >
            <Users size={15} className="text-blue-600" />
          </button>
          <EditIcon
            height="15px"
            width="15px"
            className="cursor-pointer hover:text-blue-600 transition-colors"
            onClick={() => {
              setForPurpose("edit");
              setSelectedJob(item.originalData);
              setIsAddJobModalOpen(true);
            }}
          />
          <DeleteIcon
            height="15px"
            width="15px"
            className="cursor-pointer hover:text-red-600 transition-colors"
            onClick={() => {
              setDeleteModal(true);
              setSelectedJob(item.originalData);
            }}
          />
        </div>
      </td>
      <td className={styles.tdBold}>{item.title}</td>
      <td className={styles.td}>{item.department}</td>
      <td className={styles.td}>{item.location}</td>
      <td className={styles.td}>
        <Chip size="sm" color="default" variant="flat">
          {item.jobType}
        </Chip>
      </td>
      <td className={styles.td}>{item.experience}</td>
      <td className={`${styles.td} text-center`}>
        <Chip 
          size="sm" 
          color={item.applications > 0 ? "primary" : "default"} 
          variant="flat"
        >
          {item.applications}
        </Chip>
      </td>
      <td className={styles.td}>
        <span className={item.isExpired ? "text-red-500 font-medium" : ""}>
          {item.deadline}
        </span>
      </td>
      <td className={`${styles.td} text-center`}>
        <div className="flex flex-col gap-1 items-center">
          {item.isExpired ? (
            <Chip size="sm" color="warning" variant="faded">
              Expired
            </Chip>
          ) : item.isActive ? (
            <Chip 
              size="sm" 
              color="success" 
              variant="faded"
              className="cursor-pointer"
              onClick={() => handleToggleStatus(item.originalData)}
            >
              Active
            </Chip>
          ) : (
            <Chip 
              size="sm" 
              color="danger" 
              variant="faded"
              className="cursor-pointer"
              onClick={() => handleToggleStatus(item.originalData)}
            >
              Inactive
            </Chip>
          )}
        </div>
      </td>
    </tr>
  );

  // Get display text for filter button
  const getFilterDisplayText = () => {
    switch (filterStatus) {
      case 'active':
        return 'Active Only';
      case 'inactive':
        return 'Inactive Only';
      case 'expired':
        return 'Expired Only';
      case 'all':
        return 'All Jobs';
      default:
        return 'All Jobs';
    }
  };

  return (
    <>
      <div className="flex flex-col p-2 gap-2 w-[100%] rounded-lg bg-white dark:bg-gray-800">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
          <div className="flex gap-2">
            <Button
              color="primary"
              onPress={() => {
                setForPurpose("add");
                setIsAddJobModalOpen(true);
              }}
            >
              Create Job Vacancy
            </Button>
            <Button
              color="secondary"
              variant="flat"
              onPress={() => {
                window.location.href = '/admin/applications';
              }}
            >
              View All Applications
            </Button>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-end flex-1 w-full sm:w-auto">
            <Input
              placeholder="Search job vacancies..."
              value={searchDebounce}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full sm:max-w-md"
              size="sm"
            />
            
            <div className="flex gap-2 items-center">
              <Dropdown>
                <DropdownTrigger>
                  <Button variant="bordered" size="sm">
                    Filter: {getFilterDisplayText()}
                  </Button>
                </DropdownTrigger>
                <DropdownMenu
                  aria-label="Filter jobs"
                  onAction={(key) => handleFilterChange(key)}
                  selectedKeys={[filterStatus]}
                >
                  <DropdownItem key="all">All Jobs</DropdownItem>
                  <DropdownItem key="active">Active Only</DropdownItem>
                  <DropdownItem key="inactive">Inactive Only</DropdownItem>
                  <DropdownItem key="expired">Expired Only</DropdownItem>
                </DropdownMenu>
              </Dropdown>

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
            </div>
          </div>
        </div>

        {/* Table Section */}
        <div className="min-h-[400px]">
          <CustomTable
            columns={columns}
            data={formattedData}
            loading={loading}
            renderRow={renderJobRow}
            theme={theme}
          />
        </div>

        {/* Pagination Section */}
        {totalPages > 1 && (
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
        {!loading && jobs.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-gray-500 dark:text-gray-400">
            <p className="text-lg font-medium">No job vacancies found</p>
            <p className="text-sm">Try adjusting your search or filter criteria</p>
          </div>
        )}

        {/* Results Summary */}
        {!loading && jobs.length > 0 && (
          <div className="text-xs text-gray-500 dark:text-gray-400 text-center py-2">
            {searchTerm && `Search results for "${searchTerm}" • `}
            {filterStatus !== 'all' && `Filtered by ${getFilterDisplayText()} • `}
            Total: {totalItems} job{totalItems !== 1 ? 's' : ''}
          </div>
        )}
      </div>

      <DeleteConfirm
        isOpen={deleteModal}
        onClose={() => setDeleteModal(false)}
        handelDelete={() => handleDelete(selectedJob?._id)}
        deleteLoading={deleteLoading}
        title="Delete Job Vacancy"
        message="Are you sure you want to delete this job vacancy? This action cannot be undone and will also remove all associated applications."
      />

      <AddVaccancy
        For={forPurpose}
        job={selectedJob}
        isOpen={isAddJobModalOpen}
        setSelectedJob={setSelectedJob}
        onClose={() => setIsAddJobModalOpen(false)}
        reLoad={() => {
          getJobs();
        }}
      />
    </>
  );
}
