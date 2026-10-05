"use client";

import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { PostCall, GetCall, PutCall, DeleteCall } from "@/app/assets/apicall";
import {
    Table,
    TableHeader,
    TableColumn,
    TableBody,
    TableRow,
    TableCell,
    Button,
    Input,
    Textarea,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Spinner,
    Chip,
    Card,
    CardBody,
    CardHeader,
    Switch,
} from "@heroui/react";
import { DatePicker } from "@heroui/react";
import { addToast } from "@heroui/toast";
import { MdAdd, MdEdit, MdDelete, MdCalendarToday } from "react-icons/md";
import { FiGift, FiCalendar } from "react-icons/fi";
import moment from "moment";
import { formatDateFull, formatDateForCSV } from "@/app/utilities/dateUtils";
import { heroUiDateFormatter } from "@/app/utilities/globalFunctions";
import { parseDate } from "@internationalized/date";

/**
 * SpecialHolidays - Admin component to manage organization-wide special holidays
 * These holidays will be displayed on the Leave Calendar and can block employee leave applications
 */
export default function SpecialHolidays() {
    const user = useSelector((state) => state.user.user);
    const [applying, setApplying] = useState(false);

    // Re-apply this year's holidays (up to today) to attendance: everyone gets a
    // Holiday record; anyone who punched gets "Worked on holiday".
    const applyToAttendance = async () => {
        setApplying(true);
        try {
            const res = await PostCall("attendance/holidays/apply", { year: new Date().getFullYear() }, user.token, { suppressErrorToast: true });
            addToast({ title: "Holidays applied", description: res?.data?.message || "Attendance updated for holiday dates.", color: "success" });
        } catch (err) {
            addToast({ title: "Couldn't apply holidays", description: err?.userMessage || "Please try again.", color: "danger" });
        } finally {
            setApplying(false);
        }
    };
    const [holidays, setHolidays] = useState([]);
    const [loading, setLoading] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingHoliday, setEditingHoliday] = useState(null);
    const [formData, setFormData] = useState({
        name: "",
        date: null,
        description: "",
        isRecurring: false, // If true, repeats every year
        blocksLeave: true,  // If true, employees can't apply leave on this date
    });
    const [deleteId, setDeleteId] = useState(null);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

    useEffect(() => {
        fetchHolidays();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);


    const fetchHolidays = async () => {
        setLoading(true);
        console.log("🔍 Fetching holidays...");
        try {
            setLoading(true);
            const res = await GetCall("/special-holidays/v2/list", null, user.token);
            console.log("🔍 [Calendar] Holidays response:", res);
            if (res && res.status === 200) {
                setHolidays(res.data?.holidays || []);
                console.log("✅ [Calendar] Loaded holidays:", res.data?.holidays?.length || 0);

                // Log DB Debug Info
                if (res.data?.debug) {
                    console.table(res.data.debug);
                    console.log("📊 DB Stats:", JSON.stringify(res.data.debug, null, 2));
                }
            } else {
                console.log("⚠️ No holidays or error:", res);
            }
        } catch (error) {
            console.log("❌ Error fetching holidays:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleOpenModal = (holiday = null) => {
        if (holiday) {
            setEditingHoliday(holiday);
            // Parse date string to DatePicker format
            const dateStr = formatDateForCSV(holiday.date);
            setFormData({
                name: holiday.name,
                date: parseDate(dateStr),
                description: holiday.description || "",
                isRecurring: holiday.isRecurring || false,
                blocksLeave: holiday.blocksLeave !== false, // Default true
            });
        } else {
            setEditingHoliday(null);
            setFormData({
                name: "",
                date: null,
                description: "",
                isRecurring: false,
                blocksLeave: true,
            });
        }
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setEditingHoliday(null);
        setFormData({
            name: "",
            date: null,
            description: "",
            isRecurring: false,
            blocksLeave: true,
        });
    };

    const handleTroubleshoot = async () => {
        try {
            // Raw fetch to bypass interceptors
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/special-holidays/v2/debug`);
            const data = await response.json();
            alert(`DB DIAGNOSTICS:
Total Holidays: ${data.totalInDB}
Deleted: ${data.deletedInDB}
Query Returned: ${data.returned}
----------------
DB Name: ${data.dbName} (Verify this matches your MongoDB)
DB Host: ${data.dbHost}
DB State: ${data.dbState} (1=Connected)
Collection: ${data.collectionName}`);
        } catch (e) {
            alert("Troubleshoot failed: " + e.message);
        }
    };

    const handleSubmit = async () => {
        if (!formData.name || !formData.date) {
            addToast({
                title: "Validation Error",
                description: "Name and Date are required",
                color: "warning",
            });
            return;
        }

        try {
            setLoading(true);
            // Format date carefully to avoid timezone issues
            const dateObj = new Date(formData.date);
            const dateStr = moment(dateObj).format("YYYY-MM-DD");

            const payload = {
                name: formData.name,
                date: dateStr,
                description: formData.description,
                isRecurring: formData.isRecurring,
                blocksLeave: formData.blocksLeave,
                createdBy: user._id,
            };

            console.log("📤 Sending holiday:", payload);

            let res;
            if (editingHoliday) {
                payload.id = editingHoliday._id;
                res = await PutCall("special-holidays/v2/update", payload, user.token);
            } else {
                res = await PostCall("special-holidays/v2/add", payload, user.token);
            }

            console.log("📥 Response:", res);

            if (res && (res.status === 200 || res.status === 201 || res.status === 206)) {
                if (res.status !== 206) {
                    alert(`CRITICAL WARNING: Backend returned status ${res.status} instead of 206.\nThis means the BACKEND CODE IS STALE.\nPlease restart the backend terminal again.`);
                }

                if (res.data?.debug) {
                    alert(`WRITE DIAGNOSTICS:
Saved ID: ${res.data.debug.id}
Immediate Count: ${res.data.debug.immediateCount}`);
                }
                addToast({
                    title: "Success",
                    description: editingHoliday ? "Holiday updated successfully" : "Holiday added successfully",
                    color: "success",
                });
                handleCloseModal();
                fetchHolidays();
            } else {
                // Handle case where response exists but status is not 200/201
                console.log("⚠️ Unexpected response:", res);
                addToast({
                    title: "Warning",
                    description: res?.data?.message || "Unexpected response from server",
                    color: "warning",
                });
            }
        } catch (error) {
            console.log("❌ Error saving holiday:", error);
            addToast({
                title: "Error",
                description: error?.response?.data?.message || error?.message || "Failed to save holiday",
                color: "danger",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = (holiday) => {
        setDeleteId(holiday._id);
        setIsDeleteModalOpen(true);
    };

    const performDelete = async () => {
        if (!deleteId) return;
        try {
            setLoading(true);
            const res = await DeleteCall("special-holidays/v2/delete", { id: deleteId }, user.token);
            if (res && res.status === 200) {
                addToast({
                    title: "Success",
                    description: "Holiday deleted successfully",
                    color: "success",
                });
                fetchHolidays();
                setIsDeleteModalOpen(false);
                setDeleteId(null);
            } else {
                addToast({
                    title: "Error",
                    description: res?.data?.message || "Failed to delete holiday",
                    color: "danger",
                });
            }
        } catch (error) {
            console.log("Error deleting holiday:", error);
            addToast({
                title: "Error",
                description: "Failed to delete holiday",
                color: "danger",
            });
        } finally {
            setLoading(false);
        }
    };

    // Sort holidays by date
    const sortedHolidays = [...holidays].sort((a, b) => new Date(a.date) - new Date(b.date));

    return (
        <div className="p-4 space-y-4">
            {/* Header */}
            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <div className="flex items-center gap-2">
                        <FiGift className="text-xl text-primary" />
                        <h2 className="text-xl font-bold">Special Holidays</h2>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            color="danger"
                            variant="flat"
                            size="sm"
                            onPress={handleTroubleshoot}
                        >
                            Troubleshoot DB
                        </Button>
                        <Button
                            variant="flat"
                            size="sm"
                            isLoading={applying}
                            onPress={applyToAttendance}
                        >
                            Apply holidays to attendance
                        </Button>
                        <Button
                            color="primary"
                            startContent={<MdAdd className="text-lg" />}
                            onPress={() => handleOpenModal()}
                        >
                            Add Holiday
                        </Button>
                    </div>
                </CardHeader>
                <CardBody className="pt-0">
                    <p className="text-sm text-default-500">
                        Manage organization-wide holidays. Holidays marked as "Blocks Leave" will prevent employees from applying leave on those dates.
                    </p>
                </CardBody>
            </Card>

            {/* Holidays Table */}
            <Card>
                <CardBody>
                    <Table
                        aria-label="Special Holidays"
                        removeWrapper
                        isHeaderSticky
                    >
                        <TableHeader>
                            <TableColumn>HOLIDAY NAME</TableColumn>
                            <TableColumn>DATE</TableColumn>
                            <TableColumn>DESCRIPTION</TableColumn>
                            <TableColumn>RECURRING</TableColumn>
                            <TableColumn>BLOCKS LEAVE</TableColumn>
                            <TableColumn>ACTIONS</TableColumn>
                        </TableHeader>
                        <TableBody
                            isLoading={loading}
                            loadingContent={<Spinner />}
                            emptyContent="No holidays added yet"
                        >
                            {sortedHolidays.map((holiday) => (
                                <TableRow key={holiday._id}>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <MdCalendarToday className="text-primary" />
                                            <span className="font-medium">{holiday.name}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        {formatDateFull(holiday.date)}
                                    </TableCell>
                                    <TableCell className="max-w-xs truncate">
                                        {holiday.description || "-"}
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            size="sm"
                                            variant="flat"
                                            color={holiday.isRecurring ? "success" : "default"}
                                        >
                                            {holiday.isRecurring ? "Yearly" : "One-time"}
                                        </Chip>
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            size="sm"
                                            variant="flat"
                                            color={holiday.blocksLeave !== false ? "warning" : "default"}
                                        >
                                            {holiday.blocksLeave !== false ? "Yes" : "No"}
                                        </Chip>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex gap-2">
                                            <Button
                                                size="sm"
                                                variant="flat"
                                                color="primary"
                                                isIconOnly
                                                onPress={() => handleOpenModal(holiday)}
                                            >
                                                <MdEdit />
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="flat"
                                                color="danger"
                                                isIconOnly
                                                onPress={() => handleDelete(holiday)}
                                            >
                                                <MdDelete />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardBody>
            </Card>

            {/* Add/Edit Modal */}
            <Modal isOpen={isModalOpen} onClose={handleCloseModal} size="md">
                <ModalContent>
                    <ModalHeader>
                        <div className="flex items-center gap-2">
                            <FiCalendar className="text-primary" />
                            {editingHoliday ? "Edit Holiday" : "Add New Holiday"}
                        </div>
                    </ModalHeader>
                    <ModalBody className="space-y-4">
                        <Input
                            label="Holiday Name"
                            placeholder="e.g., Company Anniversary"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            isRequired
                        />
                        <DatePicker
                            label="Date"
                            value={formData.date}
                            onChange={(date) => setFormData({ ...formData, date })}
                            isRequired
                        />
                        <Textarea
                            label="Description (Optional)"
                            placeholder="Brief description of the holiday"
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            maxRows={3}
                        />
                        <div className="flex flex-col gap-3">
                            <Switch
                                isSelected={formData.isRecurring}
                                onValueChange={(checked) => setFormData({ ...formData, isRecurring: checked })}
                            >
                                <span className="text-sm">Recurring annually</span>
                            </Switch>
                            <Switch
                                isSelected={formData.blocksLeave}
                                onValueChange={(checked) => setFormData({ ...formData, blocksLeave: checked })}
                            >
                                <span className="text-sm">Block employee leave applications</span>
                            </Switch>
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={handleCloseModal}>
                            Cancel
                        </Button>
                        <Button color="primary" onPress={handleSubmit} isLoading={loading}>
                            {editingHoliday ? "Update" : "Add"} Holiday
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal isOpen={isDeleteModalOpen} onClose={() => { setIsDeleteModalOpen(false); setDeleteId(null); }} size="sm">
                <ModalContent>
                    <ModalHeader>
                        <div className="flex items-center gap-2 text-danger">
                            <MdDelete className="text-xl" />
                            Delete Holiday
                        </div>
                    </ModalHeader>
                    <ModalBody>
                        <p>Are you sure you want to delete this holiday? This action cannot be undone.</p>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={() => { setIsDeleteModalOpen(false); setDeleteId(null); }}>
                            Cancel
                        </Button>
                        <Button color="danger" onPress={performDelete} isLoading={loading}>
                            Delete
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
