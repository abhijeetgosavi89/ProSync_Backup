import React from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";

const FullCalendarWrapper = (props) => {
    return (
        <FullCalendar
            plugins={[dayGridPlugin, interactionPlugin]}
            {...props}
        />
    );
};

export default FullCalendarWrapper;
