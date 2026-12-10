import React, { forwardRef } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";

const FullCalendarWrapper = forwardRef(function FullCalendarWrapper(props, ref) {
    return (
        <FullCalendar
            ref={ref}
            plugins={[dayGridPlugin, interactionPlugin]}
            {...props}
        />
    );
});

export default FullCalendarWrapper;
