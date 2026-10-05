import React, { useEffect, useState, useMemo } from "react";
import dynamic from "next/dynamic";

const FullCalendarWrapper = dynamic(() => import("./FullCalendarWrapper"), {
  ssr: false,
  loading: () => <div className="h-96 flex items-center justify-center"><Spinner size="lg" label="Loading Calendar..." /></div>
});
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
  Input,
  Badge
} from "@heroui/react";
import { MdFilterList, MdCalendarToday, MdPerson, MdAccessTime } from "react-icons/md";
import { FiClock, FiUser, FiCalendar, FiGift } from "react-icons/fi";
import moment from "moment";
import { formatDate, formatDateForCSV, istDateKey } from "@/app/utilities/dateUtils";

function CalendarPage() {
  const user = useSelector((state) => state.user.user);
  const darkMode = useSelector((state) => state.user.darkMode);

  const [leaveData, setLeaveData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [calendarView, setCalendarView] = useState("dayGridMonth");

  // Enhanced state for statistics
  const [stats, setStats] = useState({
    total: 0,
    halfDay: 0,
    shortLeave: 0,
    fullDay: 0,
    approved: 0,
    pending: 0,
  });

  // Special holidays
  const [holidays, setHolidays] = useState([]);

  useEffect(() => {
    getCalendarData();
    fetchHolidays();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getCalendarData = async () => {
    setLoading(true);
    try {
      const res = await PostCall("calendar-data", {}, user.token);
      if (res.status === 200) {
        const data = res?.data?.calendarData ?? [];

        // Calculate statistics
        const statistics = {
          total: data.length,
          halfDay: data.filter(d => d.title.includes("Half Day")).length,
          shortLeave: data.filter(d => d.title.includes("Short Leave")).length,
          fullDay: data.filter(d => !d.title.includes("Half Day") && !d.title.includes("Short Leave")).length,
          approved: data.length, // All events are approved since they're in calendar
          pending: 0,
        };
        setStats(statistics);

        // ✅ FIXED: Use timezone-aware date processing
        const enhancedData = data.map((d) => {
          // ✅ Enhanced color coding based on leave type
          let backgroundColor = "#3788d8"; // Default blue
          let borderColor = "#2563eb";
          let textColor = "#ffffff";

          if (d.title.includes("Half Day")) {
            backgroundColor = "#f59e0b"; // Amber
            borderColor = "#d97706";
          } else if (d.title.includes("Short Leave")) {
            backgroundColor = "#06b6d4"; // Cyan
            borderColor = "#0891b2";
          } else if (d.title.includes("Sick")) {
            backgroundColor = "#dc2626"; // Red
            borderColor = "#b91c1c";
          } else if (d.title.includes("Personal")) {
            backgroundColor = "#7c3aed"; // Purple
            borderColor = "#6d28d9";
          } else if (d.title.includes("Emergency")) {
            backgroundColor = "#ea580c"; // Orange
            borderColor = "#c2410c";
          }

          // ✅ FIXED: Use IST date key directly to avoid any browser timezone offset shifts
          const startDateKey = istDateKey(d.start);
          const endDateKey = istDateKey(d.end);

          // Only add one day if it's a multi-day event
          const isMultiDay = d.title.includes("Sick") || d.title.includes("Personal") || d.title.includes("Emergency");

          let calendarEnd = endDateKey;
          if (isMultiDay && endDateKey) {
            calendarEnd = moment(endDateKey, 'YYYY-MM-DD').add(1, 'day').format('YYYY-MM-DD');
          }

          return {
            id: d.id || Math.random().toString(),
            title: d.title,
            start: startDateKey,
            end: calendarEnd,
            backgroundColor,
            borderColor,
            textColor,
            allDay: true,
            // ✅ Extended properties for detailed info
            extendedProps: {
              employeeName: d.title.split(" - ")[0] || "Unknown",
              leaveType: d.title.split(" - ")[1] || "Unknown",
              description: d.description || "",
              duration: d.title.includes("Half Day") ? "4.5 hours" :
                d.title.includes("Short Leave") ? "1-2 hours" : "Full Day",
              isTimeBased: d.title.includes("Half Day") || d.title.includes("Short Leave"),
              localFromDate: d.extendedProps?.localFromDate || startDateKey,
              localToDate: d.extendedProps?.localToDate || endDateKey,
              originalData: d
            }
          };
        });

        setLeaveData(enhancedData);
      }
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  // Fetch special holidays
  const fetchHolidays = async () => {
    try {
      console.log("🔍 Fetching special holidays...");
      // Use V2 API for reliable data
      const res = await GetCall("/special-holidays/v2/list", "", user.token);
      console.log("📥 [Calendar] Holidays response:", res);
      if (res.status === 200) {
        setHolidays(res.data?.holidays || []);
        console.log("✅ [Calendar] Loaded holidays:", res.data?.holidays?.length);
      }
    } catch (error) {
      console.log("❌ [Calendar] Error fetching holidays:", error);
    }
  };

  // Generate holiday events
  const holidayEvents = useMemo(() => {
    const now = moment().year();
    // Recurring holidays repeat every year — place them in last, this and next year.
    const expanded = holidays.flatMap((h) => (h.isRecurring ? [now - 1, now, now + 1].map((y) => ({ ...h, date: moment(h.date).year(y).toISOString(), _occ: y })) : [h]));
    return expanded.map((h) => ({
      id: `holiday-${h._id}${h._occ ? `-${h._occ}` : ""}`,
      title: `🎉 ${h.name}`,
      start: formatDateForCSV(h.date),
      backgroundColor: "#dc2626",
      borderColor: "#b91c1c",
      textColor: "#ffffff",
      allDay: true,
      extendedProps: {
        type: "holiday",
        description: h.description,
        isRecurring: h.isRecurring,
        blocksLeave: h.blocksLeave,
      },
    }));
  }, [holidays]);

  // Filter leave events based on user selection
  const filteredLeaveEvents = leaveData.filter(event => {
    const matchesFilter =
      filter === "all" ||
      (filter === "halfDay" && event.title.includes("Half Day")) ||
      (filter === "shortLeave" && event.title.includes("Short Leave")) ||
      (filter === "fullDay" && !event.extendedProps.isTimeBased) ||
      (filter === "sick" && event.title.includes("Sick")) ||
      (filter === "personal" && event.title.includes("Personal"));

    const matchesSearch =
      searchTerm === "" ||
      event.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      event.extendedProps.employeeName.toLowerCase().includes(searchTerm.toLowerCase());

    return matchesFilter && matchesSearch;
  });

  // Combine all events (leaves + holidays)
  const allEvents = useMemo(() => {
    // Show holidays if filter is "all" or "holidays"
    const showHolidays = filter === "all" || filter === "holidays";
    let events = showHolidays ? [...filteredLeaveEvents, ...holidayEvents] : filteredLeaveEvents;

    // ✅ VISIBILITY CONTROL: If not admin/super, only show own leaves + holidays
    const isAdmin = ["Super", "admin", "Super Developer"].includes(user?.userRole);

    if (!isAdmin) {
      events = events.filter(event => {
        // Always show holidays
        if (event.extendedProps?.type === "holiday") return true; // Holidays are public

        // Show if explicitly own leave (checking by name as ID might not be in event title)
        // Note: Ideally backend should send employeeId. Using name match as fallback.
        // Assuming user.name or user.firstName + lastName constructs the title "Name - Type"
        const eventEmployeeName = event.extendedProps?.employeeName || "";
        const currentUserName = user?.name || `${user?.firstName} ${user?.lastName}`.trim();

        // Check exact match or partial if inconsistent
        return eventEmployeeName.toLowerCase() === currentUserName.toLowerCase();
      });
    }

    return events;
  }, [filteredLeaveEvents, holidayEvents, filter, user]);

  // ✅ Handle event click
  const handleEventClick = (clickInfo) => {
    setSelectedEvent(clickInfo.event);
    setIsModalOpen(true);
  };

  // ✅ Handle date click (could be used to add new leave)
  const handleDateClick = (dateInfo) => {
    console.log("Date clicked:", dateInfo.dateStr);
    // Could open "Add Leave" modal here
  };

  // ✅ Custom event content renderer
  const renderEventContent = (eventInfo) => {
    return (
      <div className="px-1 py-0.5 text-xs font-medium truncate">
        <div className="flex items-center gap-1">
          {eventInfo.event.extendedProps.isTimeBased && (
            <FiClock className="w-3 h-3" />
          )}
          <span className="truncate">{eventInfo.event.title}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 space-y-4">
      {/* ✅ Header with Statistics */}
      <div className="flex flex-col lg:flex-row gap-4">
        <Card className="flex-1">
          <CardHeader className="pb-2">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <MdCalendarToday className="text-primary" />
              Leave Calendar
            </h2>
          </CardHeader>
          <CardBody className="pt-0">
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2">
              <Chip size="sm" variant="flat" className="bg-blue-100 text-blue-800">
                Total: {stats.total}
              </Chip>
              <Chip size="sm" variant="flat" className="bg-amber-100 text-amber-800">
                Half Day: {stats.halfDay}
              </Chip>
              <Chip size="sm" variant="flat" className="bg-cyan-100 text-cyan-800">
                Short: {stats.shortLeave}
              </Chip>
              <Chip size="sm" variant="flat" className="bg-green-100 text-green-800">
                Full Day: {stats.fullDay}
              </Chip>
              <Chip size="sm" variant="flat" className="bg-emerald-100 text-emerald-800">
                Approved: {stats.approved}
              </Chip>
              <Chip size="sm" variant="flat" className="bg-gray-100 text-gray-800">
                Pending: {stats.pending}
              </Chip>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* ✅ Filters and Search */}
      <div className="flex flex-col md:flex-row gap-4 items-center">
        <div className="flex gap-2 items-center">
          <MdFilterList className="text-default-500" />
          <Select
            size="sm"
            placeholder="Filter by type"
            className="w-40"
            selectedKeys={[filter]}
            onSelectionChange={(keys) => setFilter(Array.from(keys)[0])}
          >
            <SelectItem key="all">All Leaves</SelectItem>
            <SelectItem key="holidays">Holidays Only</SelectItem>
            <SelectItem key="halfDay">Half Day</SelectItem>
            <SelectItem key="shortLeave">Short Leave</SelectItem>
            <SelectItem key="fullDay">Full Day</SelectItem>
            <SelectItem key="sick">Sick Leave</SelectItem>
            <SelectItem key="personal">Personal</SelectItem>
          </Select>
        </div>

        <Input
          size="sm"
          placeholder="Search employee..."
          className="max-w-xs"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          startContent={<MdPerson className="text-default-400" />}
        />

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

        <div className="flex gap-1 text-xs text-default-500">
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 bg-amber-400 rounded"></div>
            <span>Half Day</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 bg-cyan-400 rounded"></div>
            <span>Short</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 bg-blue-400 rounded"></div>
            <span>Full Day</span>
          </div>
        </div>
      </div>

      {/* ✅ Enhanced Calendar */}
      <Card>
        <CardBody className="p-0">
          {loading ? (
            <div className="flex justify-center items-center h-96">
              <Spinner
                classNames={{ label: "text-foreground mt-4" }}
                label="Loading calendar..."
                size="lg"
              />
            </div>
          ) : (
            <FullCalendarWrapper
              initialView={calendarView}
              events={allEvents}
              height={700}
              eventClick={handleEventClick}
              dateClick={handleDateClick}
              eventContent={renderEventContent}
              headerToolbar={{
                left: "prev,next today",
                center: "title",
                right: "dayGridMonth,dayGridWeek"
              }}
              dayMaxEvents={3}
              moreLinkClick="popover"
              selectable={true}
              selectMirror={true}
              eventDisplay="block"
              // ✅ FIXED: Configure timezone for FullCalendar
              timeZone="Asia/Kolkata"
              eventTimeFormat={{
                hour: 'numeric',
                minute: '2-digit',
                omitZeroMinute: false,
                meridiem: 'short'
              }}
              // ✅ Custom styling
              themeSystem="bootstrap5"
              className={`custom-calendar ${darkMode ? 'dark-theme' : 'light-theme'}`}
            />
          )}
        </CardBody>
      </Card>

      {/* ✅ Event Detail Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        size="md"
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
            {selectedEvent && (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-3 bg-default-100 rounded-lg">
                  <div
                    className="w-4 h-4 rounded-full"
                    style={{ backgroundColor: selectedEvent.backgroundColor }}
                  ></div>
                  <div>
                    <h3 className="font-semibold text-lg">
                      {selectedEvent.extendedProps.employeeName}
                    </h3>
                    <p className="text-default-600 text-sm">
                      {selectedEvent.extendedProps.leaveType}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-default-600">Duration</label>
                    <p className="text-sm flex items-center gap-1">
                      <MdAccessTime className="w-4 h-4" />
                      {selectedEvent.extendedProps.duration}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-default-600">Date</label>
                    <p className="text-sm flex items-center gap-1">
                      <FiCalendar className="w-4 h-4" />
                      {/* ✅ FIXED: Use local date from backend */}
                      {selectedEvent.extendedProps.localFromDate || selectedEvent.startStr}
                    </p>
                  </div>
                </div>

                {selectedEvent.extendedProps.isTimeBased && (
                  <div className="p-3 bg-warning-50 border border-warning-200 rounded-lg">
                    <div className="flex items-center gap-2">
                      <FiClock className="text-warning-600" />
                      <span className="text-sm font-medium text-warning-800">
                        Time-based Leave
                      </span>
                    </div>
                    <p className="text-xs text-warning-700 mt-1">
                      This is a partial day leave with specific duration.
                    </p>
                  </div>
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

      {/* ✅ Custom CSS for calendar styling */}
      <style jsx global>{`
        .custom-calendar .fc-event {
          border: none !important;
          border-radius: 4px !important;
          font-size: 12px !important;
          font-weight: 500 !important;
          padding: 2px 4px !important;
          margin: 1px 0 !important;
        }
        .custom-calendar .fc-daygrid-event {
          border-radius: 4px !important;
        }
        .custom-calendar .fc-event:hover {
          opacity: 0.8 !important;
          transform: scale(1.02) !important;
          transition: all 0.2s ease !important;
        }
        .custom-calendar .fc-day-today {
          background-color: rgba(var(--nextui-primary-50), 0.3) !important;
        }
        .custom-calendar .fc-button-primary {
          background-color: rgb(var(--nextui-primary)) !important;
          border-color: rgb(var(--nextui-primary)) !important;
        }
        .custom-calendar .fc-button-primary:hover {
          background-color: rgb(var(--nextui-primary-600)) !important;
          border-color: rgb(var(--nextui-primary-600)) !important;
        }
      `}</style>
    </div>
  );
}

export default CalendarPage;
