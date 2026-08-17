"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { DayPicker } from "react-day-picker"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"

function Calendar({
    className,
    classNames,
    showOutsideDays = true,
    ...props
}) {
    return (
        <DayPicker
            showOutsideDays={showOutsideDays}
            className={cn("p-3", className)}
            classNames={{
                months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
                month: "space-y-4",
                caption: "flex justify-center pt-1 relative items-center",
                caption_label: "text-sm font-bold",
                nav: "space-x-1 flex items-center",
                nav_button: cn(
                    buttonVariants({ variant: "outline" }),
                    "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100"
                ),
                nav_button_previous: "absolute left-1",
                nav_button_next: "absolute right-1",

                // RDP v9 Mapping
                // 'table' is now 'month_grid'
                month_grid: "w-full border-collapse space-y-1",

                // 'head_row' is now 'weekdays' -> Force Grid layout
                weekdays: "grid grid-cols-7 mb-1",

                // 'head_cell' mapping?? v9 usually uses 'weekday'
                weekday: "text-muted-foreground rounded-md w-9 font-normal text-[0.8rem] m-auto flex items-center justify-center",

                // 'row' is now 'week' -> Force Grid layout
                week: "grid grid-cols-7 mt-2 w-full",

                // 'cell' mapping?? v9 often just uses 'day' or 'day_button' inside
                // but checking the user HTML: <td class="... rdp-day ..."> NO, it has no class on td except utility classes?
                // User HTML: <td class="inline-flex ... h-9 w-9 p-0 ...">
                // This corresponds to 'day' in v8??
                // Wait, User HTML has: <td class="... h-9 w-9 p-0 font-normal aria-selected:opacity-100 rounded-full ...">
                // These look like the Tailwind classes I passed to 'cell' or 'day' in v8??
                // Actually, in v9 'day' usually targets the button inside the cell, or the cell itself?
                // Documentation says: 'day' -> The day cell (td). 'day_button' -> The button inside.

                // Let's try mapping 'day' AND 'cell' to be safe, or 'day' generic.
                day: "h-9 w-9 p-0 font-normal aria-selected:opacity-100 flex items-center justify-center m-auto",

                day_button: cn(
                    buttonVariants({ variant: "ghost" }),
                    "h-9 w-9 p-0 font-normal rounded-md hover:bg-accent hover:text-accent-foreground aria-selected:opacity-100"
                ),

                range_start: "day-range-start bg-primary text-primary-foreground rounded-l-md font-bold",
                range_end: "day-range-end bg-primary text-primary-foreground rounded-r-md font-bold",
                range_middle: "bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-100 rounded-none font-medium",
                selected:
                    "bg-blue-600 text-white hover:bg-blue-700 hover:text-white focus:bg-blue-600 focus:text-white",
                today: "bg-accent text-accent-foreground font-bold underline underline-offset-4 decoration-2 decoration-blue-500",
                outside:
                    "day-outside text-muted-foreground opacity-50 aria-selected:bg-accent/50 aria-selected:text-muted-foreground aria-selected:opacity-30",
                disabled: "text-muted-foreground opacity-50",
                hidden: "invisible",
                ...classNames,
            }}
            components={{
                IconLeft: ({ ...props }) => <ChevronLeft className="h-4 w-4" />,
                IconRight: ({ ...props }) => <ChevronRight className="h-4 w-4" />,
            }}
            {...props}
        />
    )
}
Calendar.displayName = "Calendar"

export { Calendar }
