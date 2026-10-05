"use client";

import React, { useEffect, useState, useMemo } from "react";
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

/**
 * EmployeeLeaveCalendar - Read-only calendar for employees
 * Shows: All approved leaves + Special holidays + Weekends (Sat/Sun)
 */
function EmployeeLeaveCalendar() {
    const user = useSelector((state) => state.user.user);
    const darkMode = useSelector((state) => state.user.darkMode);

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
        const myName = `${user.firstName} ${user.lastName}`.toLowerCase();
        let myLeavesCount = 0;

        const enhancedData = data.map((d) => {
            // Color coding
            let backgroundColor = "#3788d8"; // Default blue
            let borderColor = "#2563eb";
            const isMyLeave = d.title.toLowerCase().includes(myName);

            if (isMyLeave) {
                backgroundColor = "#10b981"; // Green for own leaves
                borderColor = "#059669";
                myLeavesCount++;
            } else if (d.title.includes("Half Day")) {
                backgroundColor = "#f59e0b";
                borderColor = "#d97706";
            } else if (d.title.includes("Short Leave")) {
                backgroundColor = "#06b6d4";
                borderColor = "#0891b2";
            }

            const startKey = istDateKey(d.start);
            const endKey = istDateKey(d.end);

            return {
                id: d.id || Math.random().toString(),
                title: d.title,
                start: startKey,
                end: endKey,
                backgroundColor,
                borderColor,
                textColor: "#ffffff",
                allDay: true,
                extendedProps: {
                    type: "leave",
                    employeeName: d.title.split(" - ")[0] || "Unknown",
                    leaveType: d.title.split(" - ")[1] || "Unknown",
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
            backgroundColor: "#dc2626",
            borderColor: "#b91c1c",
            textColor: "#ffffff",
            allDay: true,
            extendedProps: {
                type: "holiday",
                description: h.description,
                isRecurring: h.isRecurring,
            },
        }));
    }, [holidays]);

    // Combine all events
    const allEvents = useMemo(() => {
        return [...leaveData, ...holidayEvents, ...generateWeekendEvents];
    }, [leaveData, holidayEvents, generateWeekendEvents]);

    // Handle event click
    const handleEventClick = (clickInfo) => {
        const eventType = clickInfo.event.extendedProps.type;
        if (eventType === "weekend") return; // Don't show modal for weekends

        setSelectedEvent(clickInfo.event);
        setIsModalOpen(true);
    };

    // Custom event content
    const renderEventContent = (eventInfo) => {
        const type = eventInfo.event.extendedProps.type;
        if (type === "weekend") return null;

        return (
            <div className="px-1 py-0.5 text-xs font-medium truncate">
                <div className="flex items-center gap-1">
                    {type === "holiday" && <FiGift className="w-3 h-3" />}
                    {type === "leave" && eventInfo.event.extendedProps.isMyLeave && (
                        <FiUser className="w-3 h-3" />
                    )}
                    <span className="truncate">{eventInfo.event.title}</span>
                </div>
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
                    <div className="flex gap-2 mt-3 text-xs text-default-500">
                        <div className="flex items-center gap-1">
                            <div className="w-3 h-3 bg-green-500 rounded"></div>
                            <span>My Leaves</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <div className="w-3 h-3 bg-blue-500 rounded"></div>
                            <span>Others</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <div className="w-3 h-3 bg-red-600 rounded"></div>
                            <span>Holidays</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <div className="w-3 h-3 bg-gray-500 rounded"></div>
                            <span>Weekends</span>
                        </div>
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
                    onSelectionChange={(keys) => setCalendarView(Array.from(keys)[0])}
                >
                    <SelectItem key="dayGridMonth">Month</SelectItem>
                    <SelectItem key="dayGridWeek">Week</SelectItem>
                </Select>
            </div>

            {/* Calendar */}
            <Card>
                <CardBody className="p-0">
                    {loading ? (
                        <div className="flex justify-center items-center h-96">
                            <Spinner label="Loading calendar..." size="lg" />
                        </div>
                    ) : (
                        <FullCalendar
                            plugins={[dayGridPlugin, interactionPlugin]}
                            initialView={calendarView}
                            events={allEvents}
                            height={700}
                            eventClick={handleEventClick}
                            eventContent={renderEventContent}
                            headerToolbar={{
                                left: "prev,next today",
                                center: "title",
                                right: "dayGridMonth,dayGridWeek",
                            }}
                            dayMaxEvents={3}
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
