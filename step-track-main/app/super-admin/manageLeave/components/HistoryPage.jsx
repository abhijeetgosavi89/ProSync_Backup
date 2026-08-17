"use client";
import { PostCall, DeleteCall } from "@/app/assets/apicall";
import {
  Chip,
  Spinner,
  Card,
  CardHeader,
  CardBody,
  Input,
  Select,
  SelectItem,
  Button,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Pagination,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Avatar,
  Badge,
  Tooltip
} from "@heroui/react";
import moment from "moment";
import React, { useEffect, useState, useMemo } from "react";
import { useSelector } from "react-redux";
import {
  MdSearch,
  MdFilterList,
  MdDownload,
  MdVisibility,
  MdAccessTime,
  MdCalendarToday,
  MdPerson,
  MdDescription,
  MdTrendingUp,
  MdCheckCircle,
  MdCancel,
  MdPending,
  MdDelete // ✅ Added
} from "react-icons/md";
import { FiClock, FiCalendar, FiUser, FiCheckCircle, FiXCircle, FiActivity } from "react-icons/fi";
import { motion, AnimatePresence } from "framer-motion";
import { addToast } from "@heroui/toast"; // Ensure toast is imported

export default function HistoryPage() {
  const user = useSelector((state) => state.user.user);
  const darkMode = useSelector((state) => state.user.darkMode);

  const [leaveHistory, setLeaveHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  // ... existing state ...

  // ✅ Handle Delete
  const handleDelete = async (leave) => {
    if (!confirm(`Are you sure you want to delete this leave for ${leave.employeeName}?`)) return;

    try {
      const res = await DeleteCall("leave", { id: leave._id }, user.token);
      if (res.status === 200 || res.status === 201) {
        addToast({ title: "Success", description: "Leave deleted successfully", color: "success" });
        getLeaveHistory(); // Refresh
      }
    } catch (error) {
      console.error(error);
      addToast({ title: "Error", description: "Failed to delete leave", color: "danger" });
    }
  };
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Statistics state
  const [stats, setStats] = useState({
    total: 0,
    approved: 0,
    rejected: 0,
    pending: 0,
    halfDay: 0,
    shortLeave: 0,
    fullDay: 0
  });

  useEffect(() => {
    getLeaveHistory();
  }, []);

  useEffect(() => {
    // Calculate statistics whenever leaveHistory changes
    const statistics = {
      total: leaveHistory.length,
      approved: leaveHistory.filter(item => item.status === "Approved").length,
      rejected: leaveHistory.filter(item => item.status === "Rejected").length,
      pending: leaveHistory.filter(item => item.status === "Pending").length,
      halfDay: leaveHistory.filter(item => item.type === "Half Day").length,
      shortLeave: leaveHistory.filter(item => item.type === "Short Leave").length,
      fullDay: leaveHistory.filter(item => !["Half Day", "Short Leave"].includes(item.type)).length
    };
    setStats(statistics);
  }, [leaveHistory]);

  const getLeaveHistory = async () => {
    setLoading(true);
    try {
      let obj = { filter: "history" };
      const res = await PostCall("leaves-by-type", obj, user.token);
      if (res.status === 200) {
        // Backend returns { leaves: [...], noOfRecords: ... } directly
        setLeaveHistory(res?.data?.leaves || []);
      }
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  // ✅ Enhanced filtering, searching and sorting
  const filteredData = useMemo(() => {
    const filtered = leaveHistory.filter((item) => {
      const matchesSearch =
        searchTerm === "" ||
        item.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.description.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesStatus =
        statusFilter === "all" || item.status === statusFilter;

      const matchesType =
        typeFilter === "all" ||
        (typeFilter === "timeBased" && ["Half Day", "Short Leave"].includes(item.type)) ||
        (typeFilter === "fullDay" && !["Half Day", "Short Leave"].includes(item.type)) ||
        item.type === typeFilter;

      return matchesSearch && matchesStatus && matchesType;
    });

    // Sort by applied date (descending), recent leaves at the top
    return filtered.sort((a, b) => {
      const dateA = new Date(a.createdAt || a.from).getTime();
      const dateB = new Date(b.createdAt || b.from).getTime();
      return dateB - dateA;
    });
  }, [leaveHistory, searchTerm, statusFilter, typeFilter]);

  // ✅ Pagination logic
  const paginatedData = useMemo(() => {
    const startIndex = (page - 1) * rowsPerPage;
    return filteredData.slice(startIndex, startIndex + rowsPerPage);
  }, [filteredData, page, rowsPerPage]);

  const totalPages = Math.ceil(filteredData.length / rowsPerPage);

  // ✅ Status color mapping
  const getStatusColor = (status) => {
    switch (status) {
      case "Approved": return "success";
      case "Rejected": return "danger";
      case "Pending": return "warning";
      default: return "default";
    }
  };

  // ✅ Leave type color mapping
  const getTypeColor = (type) => {
    switch (type) {
      case "Half Day": return "warning";
      case "Short Leave": return "primary";
      case "Sick leave": return "danger";
      case "Personal": return "secondary";
      case "Emergency": return "danger";
      default: return "default";
    }
  };

  // ✅ Get leave duration display
  const getDurationDisplay = (leave) => {
    if (leave.type === "Half Day") return "4h 30m";
    if (leave.type === "Short Leave") return "1-2h";

    const fromDate = moment(leave.from);
    const toDate = moment(leave.to);
    const days = toDate.diff(fromDate, 'days') + 1;
    return days === 1 ? "1 day" : `${days} days`;
  };

  // ✅ Handle row click for details
  const handleRowClick = (leave) => {
    setSelectedLeave(leave);
    setIsModalOpen(true);
  };

  // ✅ Export functionality
  const handleExport = () => {
    const csvContent = "data:text/csv;charset=utf-8,"
      + "Employee Name,From,To,Type,Duration,Description,Status\n"
      + filteredData.map(row =>
        `${row.employeeName},${moment(row.from).format("YYYY-MM-DD")},${moment(row.to).format("YYYY-MM-DD")},${row.type},${getDurationDisplay(row)},${row.description},${row.status}`
      ).join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `leave_history_${moment().format("YYYY-MM-DD")}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-6 space-y-6">
      {/* ✅ Enhanced Statistics Dashboard */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <MdTrendingUp className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-default-600">Total</p>
              <p className="text-xl font-bold">{stats.total}</p>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <MdCheckCircle className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-default-600">Approved</p>
              <p className="text-xl font-bold text-green-600">{stats.approved}</p>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-100 rounded-lg">
              <MdCancel className="w-5 h-5 text-red-600" />
            </div>
            <div>
              <p className="text-sm text-default-600">Rejected</p>
              <p className="text-xl font-bold text-red-600">{stats.rejected}</p>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 rounded-lg">
              <MdPending className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <p className="text-sm text-default-600">Pending</p>
              <p className="text-xl font-bold text-amber-600">{stats.pending}</p>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-orange-100 rounded-lg">
              <FiClock className="w-5 h-5 text-orange-600" />
            </div>
            <div>
              <p className="text-sm text-default-600">Half Day</p>
              <p className="text-xl font-bold text-orange-600">{stats.halfDay}</p>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-cyan-100 rounded-lg">
              <MdAccessTime className="w-5 h-5 text-cyan-600" />
            </div>
            <div>
              <p className="text-sm text-default-600">Short Leave</p>
              <p className="text-xl font-bold text-cyan-600">{stats.shortLeave}</p>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-lg">
              <FiCalendar className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <p className="text-sm text-default-600">Full Day</p>
              <p className="text-xl font-bold text-purple-600">{stats.fullDay}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* ✅ Enhanced Filters and Actions */}
      <Card>
        <CardHeader>
          <div className="flex flex-col lg:flex-row gap-4 items-center justify-between w-full">
            <h2 className="text-2xl font-bold flex items-center gap-2">
              <MdCalendarToday className="text-primary" />
              Leave History
            </h2>
            <div className="flex flex-col md:flex-row gap-3 items-center">
              <Input
                placeholder="Search employee, type, or description..."
                startContent={<MdSearch className="text-default-400" />}
                className="w-full md:w-80"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                size="sm"
              />

              <Select
                placeholder="Status"
                className="w-32"
                selectedKeys={[statusFilter]}
                onSelectionChange={(keys) => setStatusFilter(Array.from(keys)[0])}
                size="sm"
                startContent={<MdFilterList className="text-default-400" />}
              >
                <SelectItem key="all">All Status</SelectItem>
                <SelectItem key="Approved">Approved</SelectItem>
                <SelectItem key="Rejected">Rejected</SelectItem>
                <SelectItem key="Pending">Pending</SelectItem>
              </Select>

              <Select
                placeholder="Type"
                className="w-32"
                selectedKeys={[typeFilter]}
                onSelectionChange={(keys) => setTypeFilter(Array.from(keys)[0])}
                size="sm"
              >
                <SelectItem key="all">All Types</SelectItem>
                <SelectItem key="timeBased">Time-based</SelectItem>
                <SelectItem key="fullDay">Full Day</SelectItem>
                <SelectItem key="Half Day">Half Day</SelectItem>
                <SelectItem key="Short Leave">Short Leave</SelectItem>
                <SelectItem key="Sick leave">Sick Leave</SelectItem>
                <SelectItem key="Personal">Personal</SelectItem>
              </Select>

              <Button
                color="primary"
                variant="flat"
                startContent={<MdDownload />}
                onPress={handleExport}
                size="sm"
              >
                Export
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardBody className="p-0">
          {loading ? (
            <div className="flex justify-center items-center h-64">
              <Spinner size="lg" label="Loading leave history..." />
            </div>
          ) : (
            <>
              {/* ✅ Enhanced Table */}
              <Table
                aria-label="Leave history table"
                classNames={{
                  wrapper: "min-h-[400px]",
                }}
                isStriped
              >
                <TableHeader>
                  <TableColumn>EMPLOYEE</TableColumn>
                  <TableColumn>DURATION</TableColumn>
                  <TableColumn>TYPE</TableColumn>
                  <TableColumn>DATES</TableColumn>
                  <TableColumn>DESCRIPTION</TableColumn>
                  <TableColumn>STATUS</TableColumn>
                  <TableColumn>ACTIONS</TableColumn>
                </TableHeader>
                <TableBody>
                  {paginatedData.map((item, index) => (
                    <TableRow key={item._id} className="cursor-pointer hover:bg-default-50">
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar
                            name={item.employeeName}
                            size="sm"
                            className="flex-shrink-0"
                          />
                          <div>
                            <p className="text-sm font-medium">{item.employeeName}</p>
                            <p className="text-xs text-default-500">
                              {moment(item.from).format("MMM DD, YYYY")}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center gap-2">
                          {["Half Day", "Short Leave"].includes(item.type) && (
                            <FiClock className="w-4 h-4 text-primary" />
                          )}
                          <span className="text-sm font-medium">
                            {getDurationDisplay(item)}
                          </span>
                        </div>
                      </TableCell>

                      <TableCell>
                        <Chip
                          size="sm"
                          color={getTypeColor(item.type)}
                          variant="flat"
                          className="font-medium"
                        >
                          {item.type}
                        </Chip>
                      </TableCell>

                      <TableCell>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-default-600">From:</span>
                            <span className="font-medium">
                              {moment(item.from).format("MMM DD, YYYY")}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-default-600">To:</span>
                            <span className="font-medium">
                              {moment(item.to).format("MMM DD, YYYY")}
                            </span>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <Tooltip content={item.description}>
                          <p className="text-sm max-w-32 truncate">
                            {item.description}
                          </p>
                        </Tooltip>
                      </TableCell>

                      <TableCell>
                        <Chip
                          size="sm"
                          color={getStatusColor(item.status)}
                          variant="flat"
                          className="font-medium"
                        >
                          {item.status}
                        </Chip>
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button
                            isIconOnly
                            size="sm"
                            variant="light"
                            onPress={() => handleRowClick(item)}
                          >
                            <MdVisibility className="w-4 h-4 text-default-600" />
                          </Button>
                          {/* ✅ Delete Action (Admin Only) */}
                          {user?.userRole === 'Super' || user?.userRole === 'Admin' || user?.userRole === 'Super Developer' ? (
                            <Button
                              isIconOnly
                              size="sm"
                              color="danger"
                              variant="light"
                              onPress={() => handleDelete(item)}
                            >
                              <MdDelete className="w-4 h-4" />
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* ✅ Enhanced Pagination */}
              <div className="flex flex-col md:flex-row justify-between items-center p-4 gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-default-600">Rows per page:</span>
                  <Select
                    size="sm"
                    className="w-20"
                    selectedKeys={[rowsPerPage.toString()]}
                    onSelectionChange={(keys) => {
                      setRowsPerPage(Number(Array.from(keys)[0]));
                      setPage(1);
                    }}
                  >
                    <SelectItem key="5">5</SelectItem>
                    <SelectItem key="10">10</SelectItem>
                    <SelectItem key="20">20</SelectItem>
                    <SelectItem key="50">50</SelectItem>
                  </Select>
                  <span className="text-sm text-default-600">
                    Showing {((page - 1) * rowsPerPage) + 1} to {Math.min(page * rowsPerPage, filteredData.length)} of {filteredData.length} entries
                  </span>
                </div>

                <Pagination
                  total={totalPages}
                  page={page}
                  onChange={setPage}
                  showControls
                  size="sm"
                />
              </div>
            </>
          )}
        </CardBody>
      </Card>

      {/* ✅ Enhanced Detail Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        size="lg"
        backdrop="blur"
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <FiUser className="text-primary" />
              Leave Details
            </div>
          </ModalHeader>
          <ModalBody>
            {selectedLeave && (
              <div className="space-y-6">
                {/* Employee Info */}
                <div className="flex items-center gap-4 p-4 bg-default-50 rounded-lg">
                  <Avatar
                    name={selectedLeave.employeeName}
                    size="lg"
                  />
                  <div>
                    <h3 className="text-xl font-semibold">{selectedLeave.employeeName}</h3>
                    <div className="flex items-center gap-2 mt-1">
                      <Chip
                        size="sm"
                        color={getTypeColor(selectedLeave.type)}
                        variant="flat"
                      >
                        {selectedLeave.type}
                      </Chip>
                      <Chip
                        size="sm"
                        color={getStatusColor(selectedLeave.status)}
                        variant="flat"
                      >
                        {selectedLeave.status}
                      </Chip>
                    </div>
                  </div>
                </div>

                {/* Leave Details */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm font-medium text-default-600">Duration</label>
                      <p className="text-lg flex items-center gap-2">
                        <MdAccessTime className="w-5 h-5 text-primary" />
                        {getDurationDisplay(selectedLeave)}
                      </p>
                    </div>

                    <div>
                      <label className="text-sm font-medium text-default-600">From Date</label>
                      <p className="text-lg flex items-center gap-2">
                        <MdCalendarToday className="w-5 h-5 text-primary" />
                        {moment(selectedLeave.from).format("MMMM DD, YYYY")}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="text-sm font-medium text-default-600">Status</label>
                      <p className="text-lg">
                        <Chip
                          color={getStatusColor(selectedLeave.status)}
                          variant="flat"
                          size="lg"
                        >
                          {selectedLeave.status}
                        </Chip>
                      </p>
                    </div>

                    <div>
                      <label className="text-sm font-medium text-default-600">To Date</label>
                      <p className="text-lg flex items-center gap-2">
                        <MdCalendarToday className="w-5 h-5 text-primary" />
                        {moment(selectedLeave.to).format("MMMM DD, YYYY")}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Time-based Leave Info */}
                {["Half Day", "Short Leave"].includes(selectedLeave.type) && (
                  <div className="p-4 bg-warning-50 border border-warning-200 rounded-lg">
                    <div className="flex items-center gap-2">
                      <FiClock className="text-warning-600" />
                      <span className="font-medium text-warning-800">
                        Time-based Leave
                      </span>
                    </div>
                    <p className="text-sm text-warning-700 mt-1">
                      This leave is for a specific duration within a single day.
                    </p>
                  </div>
                )}

                {/* Description */}
                {selectedLeave.description && (
                  <div>
                    <label className="text-sm font-medium text-default-600">Description</label>
                    <div className="mt-2 p-3 bg-default-100 rounded-lg">
                      <p className="text-default-800">{selectedLeave.description}</p>
                    </div>
                  </div>
                )}

                {/* ✅ Audit History Timeline */}
                <div>
                  <label className="text-sm font-medium text-default-600 mb-4 block">Audit History</label>
                  <div className="relative pl-6 space-y-6 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-[2px] before:bg-default-200">
                    {(selectedLeave.history && selectedLeave.history.length > 0 ? selectedLeave.history : [
                      {
                        action: "Applied",
                        performedByName: selectedLeave.employeeName,
                        performedAt: selectedLeave.createdAt,
                        notes: "Application submitted"
                      },
                      selectedLeave.status !== "Pending" && {
                        action: selectedLeave.status,
                        performedByName: "System/Admin",
                        performedAt: selectedLeave.modifiedAt,
                        notes: "Status updated"
                      }
                    ].filter(Boolean)).map((event, idx) => (
                      <motion.div
                        key={idx}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.1 }}
                        className="relative"
                      >
                        <div className={`absolute -left-[21px] top-1 w-4 h-4 rounded-full border-2 border-white shadow-sm flex items-center justify-center
                          ${event.action === 'Approved' ? 'bg-success-500' :
                            event.action === 'Rejected' ? 'bg-danger-500' :
                              event.action === 'Applied' ? 'bg-primary-500' : 'bg-default-500'}`}
                        >
                          <div className="w-1.5 h-1.5 rounded-full bg-white" />
                        </div>

                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span className={`text-sm font-semibold 
                              ${event.action === 'Approved' ? 'text-success-600' :
                                event.action === 'Rejected' ? 'text-danger-600' : 'text-default-900'}`}>
                              {event.action}
                            </span>
                            <span className="text-xs text-default-400">
                              {moment(event.performedAt).format("MMM DD, hh:mm A")}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-default-600">
                            <FiUser className="w-3 h-3" />
                            <span>{event.performedByName || "Unknown"}</span>
                          </div>
                          {event.notes && (
                            <p className="text-xs text-default-500 italic">"{event.notes}"</p>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </ModalBody>
          <ModalFooter>
            <Button
              color="primary"
              variant="light"
              onPress={() => setIsModalOpen(false)}
            >
              Close
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
