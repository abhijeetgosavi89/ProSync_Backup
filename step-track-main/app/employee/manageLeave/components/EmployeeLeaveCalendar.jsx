"use client";

import React, { useEffect, useState, useMemo, useRef } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import { PostCall, GetCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import {
    Spinner,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Button,
    Card,
    CardBody,
    CardHeader,
    Chip,
    Select,
    SelectItem,
} from "@heroui/react";
import { MdCalendarToday } from "react-icons/md";
import { FiClock, FiUser, FiCalendar, FiGift } from "react-icons/fi";
import moment from "moment";
import { istDateKey, formatDateForCSV, formatDateFull } from "@/app/utilities/dateUtils";
import { LEAVE_CATEGORY_META, leaveCategoryOf, fmtHours, expandEventPerDay } from "@/app/super-admin/manageLeave/components/leaveDisplay";

/**
 * EmployeeLeaveCalendar - Read-only calendar for employees
 * Shows: All approved leaves + Special holidays + Weekends (Sat/Sun)
 */
function EmployeeLeaveCalendar() {
    const user = useSelector((state) => state.user.user);
    const darkMode = useSelector((state) => state.user.darkMode);

    const calendarRef = useRef(null);
    const [leaveData, setLeaveData] = useState([]);
    const [holidays, setHolidays] = useState([]);
    const [loading, setLoading] = useState(false);
    const [selectedEvent, setSelectedEvent] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [calendarView, setCalendarView] = useState("dayGridMonth");

    // Statistics
    const [stats, setStats] = useState({
        total: 0,
        myLeaves: 0,
        holidays: 0,
    });

    useEffect(() => {
        fetchData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            // Fetch all approved leaves
            const leaveRes = await PostCall("calendar-data", {}, user.token);
            if (leaveRes.status === 200) {
                const data = leaveRes?.data?.calendarData ?? [];
                processLeaveData(data);
            }

            // Fetch special holidays
            try {
                const holidayRes = await GetCall("/special-holidays/v2/list", "", user.token);
                if (holidayRes.status === 200) {
                    setHolidays(holidayRes.data?.holidays || []);
                }
            } catch (error) {
                console.log("Error fetching calendar data:", error);
            }
        } catch (error) {
            console.log("Error fetching calendar data:", error);
        } finally {
            setLoading(false);
        }
    };

    const processLeaveData = (data) => {
        const myName = `${user.firstName || ""} ${user.lastName || ""}`.trim().toLowerCase();
        const myId = String(user?._id || "");
        let myLeavesCount = 0;

        const enhancedData = data.map((d, idx) => {
            const ext = d.extendedProps || {};
            const employeeName = ext.employeeName || d.title?.split(" - ")[0] || "Unknown";
            const rawReason = ext.leaveType || d.title?.split(" - ")[1]?.replace(/\s*\([^)]*\)\s*$/, "") || "Approved";
            const isMyLeave =
                (myId && ext.employeeId && String(ext.employeeId) === myId) ||
                employeeName.toLowerCase() === myName ||
                String(d.title || "").toLowerCase().includes(myName);
            if (isMyLeave) myLeavesCount++;

            const category = leaveCategoryOf({
                leaveType: rawReason,
                durationType: ext.durationType,
                title: d.title,
            });
            const palette = LEAVE_CATEGORY_META[category] || LEAVE_CATEGORY_META.approved;
            const startKey = ext.localFromDate || istDateKey(d.start);
            const endKey = ext.localToDate || istDateKey(d.end) || startKey;
            const isTimeBased = !!ext.isTimeBased || category === "short";
            const calendarEnd =
                !isTimeBased && endKey && endKey >= startKey
                    ? moment(endKey, "YYYY-MM-DD").add(1, "day").format("YYYY-MM-DD")
                    : endKey;

            return {
                id: d.id || `emp-leave-${idx}-${startKey}`,
                title: `${employeeName} · ${palette.label}`,
                start: startKey,
                end: calendarEnd,
                backgroundColor: "transparent",
                borderColor: "transparent",
                textColor: darkMode ? palette.darkText : palette.text,
                allDay: true,
                extendedProps: {
                    type: "leave",
                    category,
                    palette,
                    employeeName,
                    leaveType: rawReason,
                    hours: ext.hours,
                    isTimeBased,
                    localFromDate: startKey,
                    localToDate: endKey,
                    description: ext.description || d.description || "",
                    isMyLeave,
                },
            };
        });

        setStats({
            total: data.length,
            myLeaves: myLeavesCount,
            holidays: holidays.length,
        });

        setLeaveData(enhancedData);
    };

    // Generate weekend events for current visible range
    const generateWeekendEvents = useMemo(() => {
        const events = [];
        const startDate = moment().startOf("year");
        const endDate = moment().endOf("year");

        for (let d = startDate.clone(); d.isSameOrBefore(endDate); d.add(1, "day")) {
            const dayOfWeek = d.day();
            if (dayOfWeek === 0 || dayOfWeek === 6) {
                // Sunday (0) or Saturday (6)
                events.push({
                    id: `weekend-${d.format("YYYY-MM-DD")}`,
                    title: dayOfWeek === 0 ? "Sunday" : "Saturday",
                    start: d.format("YYYY-MM-DD"),
                    end: d.format("YYYY-MM-DD"),
                    backgroundColor: "#6b7280",
                    borderColor: "#4b5563",
                    textColor: "#ffffff",
                    allDay: true,
                    display: "background",
                    extendedProps: {
                        type: "weekend",
                    },
                });
            }
        }
        return events;
    }, []);

    // Generate holiday events
    const holidayEvents = useMemo(() => {
        const now = moment().year();
        // Recurring holidays repeat every year — place them in last, this and next year.
        const expanded = holidays.flatMap((h) => (h.isRecurring ? [now - 1, now, now + 1].map((y) => ({ ...h, date: moment(h.date).year(y).toISOString(), _occ: y })) : [h]));
        return expanded.map((h) => ({
            id: `holiday-${h._id}${h._occ ? `-${h._occ}` : ""}`,
            title: `🎉 ${h.name}`,
            start: moment(h.date).format("YYYY-MM-DD"),
            end: moment(h.date).format("YYYY-MM-DD"),
            backgroundColor: "transparent",
            borderColor: "transparent",
            textColor: darkMode ? LEAVE_CATEGORY_META.holiday.darkText : LEAVE_CATEGORY_META.holiday.text,
            allDay: true,
            extendedProps: {
                type: "holiday",
                description: h.description,
                isRecurring: h.isRecurring,
            },
        }));
    }, [holidays]);

    // Combine all events (multi-day leaves expanded per day so every day cell displays the name)
    const allEvents = useMemo(() => {
        const expandedLeaves = leaveData.flatMap(expandEventPerDay);
        return [...expandedLeaves, ...holidayEvents, ...generateWeekendEvents];
    }, [leaveData, holidayEvents, generateWeekendEvents]);

    // Handle event click
    const handleEventClick = (clickInfo) => {
        const eventType = clickInfo.event.extendedProps.type;
        if (eventType === "weekend") return; // Don't show modal for weekends

        setSelectedEvent(clickInfo.event);
        setIsModalOpen(true);
    };

    // Custom event content matching Yellow / Orange / Green accent pills
    const renderEventContent = (eventInfo) => {
        const ext = eventInfo.event.extendedProps || {};
        const type = ext.type;
        if (type === "weekend") return null;
        const palette = type === "holiday" ? LEAVE_CATEGORY_META.holiday : ext.palette || LEAVE_CATEGORY_META.approved;

        return (
            <div
                className="w-full flex items-center gap-1.5 px-2 py-[2.5px] rounded-[5px] overflow-hidden text-[11.5px] font-medium"
                style={{
                    backgroundColor: darkMode ? palette.darkBg : palette.bg,
                    color: darkMode ? palette.darkText : palette.text,
                    border: `1px solid ${darkMode ? palette.darkBorder : palette.border}`,
                    borderLeft: `3px solid ${palette.accent}`,
                }}
            >
                {type === "holiday" && <FiGift className="w-3 h-3 shrink-0" />}
                {type === "leave" && ext.isMyLeave && <FiUser className="w-3 h-3 shrink-0" />}
                <span className="truncate font-semibold">{type === "holiday" ? eventInfo.event.title.replace("🎉 ", "") : ext.employeeName || eventInfo.event.title}</span>
                {type === "leave" && ext.isTimeBased && ext.hours > 0 && (
                    <span className="ml-auto shrink-0 text-[10px] font-bold opacity-80">{fmtHours(ext.hours)}</span>
                )}
            </div>
        );
    };

    return (
        <div className="p-4 space-y-4">
            {/* Header with Statistics */}
            <Card>
                <CardHeader className="pb-2">
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <MdCalendarToday className="text-primary" />
                        Leave Calendar
                    </h2>
                </CardHeader>
                <CardBody className="pt-0">
                    <div className="flex flex-wrap gap-2">
                        <Chip size="sm" variant="flat" className="bg-blue-100 text-blue-800">
                            Total Leaves: {stats.total}
                        </Chip>
                        <Chip size="sm" variant="flat" className="bg-green-100 text-green-800">
                            My Leaves: {stats.myLeaves}
                        </Chip>
                        <Chip size="sm" variant="flat" className="bg-red-100 text-red-800">
                            Holidays: {holidays.length}
                        </Chip>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3 text-xs">
                        {[LEAVE_CATEGORY_META.short, LEAVE_CATEGORY_META.emergency, LEAVE_CATEGORY_META.approved, LEAVE_CATEGORY_META.holiday].map((m) => (
                            <span
                                key={m.key}
                                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold"
                                style={{ backgroundColor: darkMode ? m.darkBg : m.bg, color: darkMode ? m.darkText : m.text, borderLeft: `3px solid ${m.accent}` }}
                            >
                                {m.label}
                            </span>
                        ))}
                    </div>
                </CardBody>
            </Card>

            {/* View Toggle */}
            <div className="flex items-center gap-2">
                <Select
                    size="sm"
                    placeholder="View"
                    className="w-32"
                    selectedKeys={[calendarView]}
                    onSelectionChange={(keys) => {
                        const v = Array.from(keys)[0];
                        if (!v) return;
                        setCalendarView(v);
                        calendarRef.current?.getApi?.()?.changeView(v);
                    }}
                >
                    <SelectItem key="dayGridMonth">Month</SelectItem>
                    <SelectItem key="dayGridWeek">Week</SelectItem>
                    <SelectItem key="dayGridDay">Day</SelectItem>
                </Select>
            </div>

            {/* Calendar */}
            <Card>
                <CardBody className="p-2">
                    {loading ? (
                        <div className="flex justify-center items-center h-96">
                            <Spinner label="Loading calendar..." size="lg" />
                        </div>
                    ) : (
                        <FullCalendar
                            ref={calendarRef}
                            plugins={[dayGridPlugin, interactionPlugin]}
                            initialView={calendarView}
                            events={allEvents}
                            height={700}
                            eventClick={handleEventClick}
                            eventContent={renderEventContent}
                            headerToolbar={{
                                left: "prev,next today",
                                center: "title",
                                right: "dayGridMonth,dayGridWeek,dayGridDay",
                            }}
                            dayMaxEvents={4}
                            moreLinkClick="popover"
                            eventDisplay="block"
                            timeZone="Asia/Kolkata"
                        />
                    )}
                </CardBody>
            </Card>

            {/* Event Detail Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                size="md"
                backdrop="blur"
            >
                <ModalContent>
                    <ModalHeader className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                            {selectedEvent?.extendedProps.type === "holiday" ? (
                                <FiGift className="text-red-500" />
                            ) : (
                                <FiUser className="text-primary" />
                            )}
                            {selectedEvent?.extendedProps.type === "holiday"
                                ? "Holiday Details"
                                : "Leave Details"}
                        </div>
                    </ModalHeader>
                    <ModalBody>
                        {selectedEvent && (
                            <div className="space-y-4">
                                <div className="flex items-center gap-3 p-3 bg-default-100 rounded-lg">
                                    <div
                                        className="w-4 h-4 rounded-full"
                                        style={{ backgroundColor: selectedEvent.backgroundColor }}
                                    ></div>
                                    <div>
                                        <h3 className="font-semibold text-lg">
                                            {selectedEvent.title.replace("🎉 ", "")}
                                        </h3>
                                        <p className="text-default-600 text-sm">
                                            {selectedEvent.extendedProps.type === "holiday"
                                                ? "Organization Holiday"
                                                : selectedEvent.extendedProps.leaveType}
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-sm font-medium text-default-600">Date</label>
                                        <p className="text-sm flex items-center gap-1">
                                            <FiCalendar className="w-4 h-4" />
                                            {selectedEvent.startStr}
                                        </p>
                                    </div>
                                    {selectedEvent.extendedProps.type === "leave" && (
                                        <div>
                                            <label className="text-sm font-medium text-default-600">Employee</label>
                                            <p className="text-sm">{selectedEvent.extendedProps.employeeName}</p>
                                        </div>
                                    )}
                                </div>

                                {selectedEvent.extendedProps.isMyLeave && (
                                    <Chip color="success" variant="flat" size="sm">
                                        This is your leave
                                    </Chip>
                                )}

                                {selectedEvent.extendedProps.description && (
                                    <div>
                                        <label className="text-sm font-medium text-default-600">Description</label>
                                        <p className="text-sm text-default-800 mt-1">
                                            {selectedEvent.extendedProps.description}
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}
                    </ModalBody>
                    <ModalFooter>
                        <Button color="primary" variant="light" onPress={() => setIsModalOpen(false)}>
                            Close
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}

export default EmployeeLeaveCalendar;
