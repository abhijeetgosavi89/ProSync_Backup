"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import { useSelector } from "react-redux";
// shadcn/ui imports
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuCheckboxItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

import {
    Filter,
    Search,
    X,
    ChevronDown,
    Save,
    RefreshCw,
    Columns,
    Trash2,
    CheckSquare,
    MoreHorizontal,
    Clock,
    Zap,
    Calendar as CalendarIcon,
} from "lucide-react";

import { format } from "date-fns";

/**
 * 🎛️ TaskFilterBar - Advanced filtering, bulk actions, column customization
 * Refactored to shadcn/ui
 */
export default function TaskFilterBar({
    tasks = [],
    onFilterChange,
    onBulkAction,
    selectedTasks = [],
    onSelectAll,
    columns = [],
    visibleColumns = [],
    onColumnChange,
    onRefresh,
    loading = false,
    autoRefreshEnabled = false,
    onAutoRefreshChange,
    autoRefreshInterval = 30,
    onAutoRefreshIntervalChange,
}) {
    const darkMode = useSelector((state) => state.user.darkMode);

    // Filter states
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState(new Set([]));
    const [priorityFilter, setPriorityFilter] = useState(new Set([]));
    const [assigneeFilter, setAssigneeFilter] = useState(new Set([]));
    const [difficultyFilter, setDifficultyFilter] = useState(new Set([]));
    const [orderTypeFilter, setOrderTypeFilter] = useState(new Set([]));
    const [dateRange, setDateRange] = useState(null);
    const [logSheetFilter, setLogSheetFilter] = useState(null); // true, false, or null
    const [queryRfiFilter, setQueryRfiFilter] = useState(null);

    // UI states
    const [savedFilters, setSavedFilters] = useState([]);

    // Extract unique values for dropdowns
    const filterOptions = useMemo(() => {
        const flatTasks = Array.isArray(tasks) ? tasks.flatMap((t) => t.tasks || [t]) : [];

        const statuses = new Set();
        const priorities = new Set();
        const assignees = new Map(); // id -> name
        const difficulties = new Set();
        const orderTypes = new Set();

        flatTasks.forEach((task) => {
            if (task.draftingStatus) statuses.add(task.draftingStatus);
            if (task.priority) priorities.add(task.priority);
            if (task.difficultyLevel) difficulties.add(task.difficultyLevel);

            const ot = Array.isArray(task.orderType) ? task.orderType : [task.orderType];
            ot.forEach((type) => type && orderTypes.add(type));

            if (task.employee) {
                task.employee.forEach((emp) => {
                    if (emp._id) {
                        assignees.set(emp._id, emp.name || emp.initial || emp._id);
                    }
                });
            }
        });

        return {
            statuses: Array.from(statuses).sort(),
            priorities: ["High", "Normal", "Low"].filter((p) => priorities.has(p)),
            assignees: Array.from(assignees.entries()).map(([id, name]) => ({ id, name })),
            difficulties: Array.from(difficulties).sort(),
            orderTypes: Array.from(orderTypes).sort(),
        };
    }, [tasks]);

    // Apply filters and notify parent
    useEffect(() => {
        const filters = {
            search: searchTerm.toLowerCase(),
            status: Array.from(statusFilter),
            priority: Array.from(priorityFilter),
            assignees: Array.from(assigneeFilter),
            difficulty: Array.from(difficultyFilter),
            orderType: Array.from(orderTypeFilter),
            dateRange,
            logSheet: logSheetFilter,
            queryRfi: queryRfiFilter,
        };

        if (onFilterChange) {
            onFilterChange(filters);
        }
    }, [
        searchTerm,
        statusFilter,
        priorityFilter,
        assigneeFilter,
        difficultyFilter,
        orderTypeFilter,
        dateRange,
        logSheetFilter,
        queryRfiFilter,
        onFilterChange,
    ]);

    // Count active filters
    const activeFilterCount = useMemo(() => {
        let count = 0;
        if (searchTerm) count++;
        if (statusFilter.size > 0) count++;
        if (priorityFilter.size > 0) count++;
        if (assigneeFilter.size > 0) count++;
        if (difficultyFilter.size > 0) count++;
        if (orderTypeFilter.size > 0) count++;
        if (dateRange?.from) count++;
        if (logSheetFilter !== null) count++;
        if (queryRfiFilter !== null) count++;
        return count;
    }, [searchTerm, statusFilter, priorityFilter, assigneeFilter, difficultyFilter, orderTypeFilter, dateRange, logSheetFilter, queryRfiFilter]);

    // Clear all filters
    const clearFilters = () => {
        setSearchTerm("");
        setStatusFilter(new Set([]));
        setPriorityFilter(new Set([]));
        setAssigneeFilter(new Set([]));
        setDifficultyFilter(new Set([]));
        setOrderTypeFilter(new Set([]));
        setDateRange(null);
        setLogSheetFilter(null);
        setQueryRfiFilter(null);
    };

    // Save current filter as preset
    const saveFilter = () => {
        const name = prompt("Enter a name for this filter:");
        if (name) {
            const newFilter = {
                id: Date.now(),
                name,
                filters: {
                    search: searchTerm,
                    status: Array.from(statusFilter),
                    priority: Array.from(priorityFilter),
                    assignees: Array.from(assigneeFilter),
                    difficulty: Array.from(difficultyFilter),
                    orderType: Array.from(orderTypeFilter),
                    logSheet: logSheetFilter,
                    queryRfi: queryRfiFilter,
                },
            };
            setSavedFilters((prev) => [...prev, newFilter]);
        }
    };

    // Load a saved filter
    const loadFilter = (filter) => {
        setSearchTerm(filter.filters.search || "");
        setStatusFilter(new Set(filter.filters.status || []));
        setPriorityFilter(new Set(filter.filters.priority || []));
        setAssigneeFilter(new Set(filter.filters.assignees || []));
        setDifficultyFilter(new Set(filter.filters.difficulty || []));
        setOrderTypeFilter(new Set(filter.filters.orderType || []));
        setLogSheetFilter(filter.filters.logSheet);
        setQueryRfiFilter(filter.filters.queryRfi);
    };

    // Helper to handle multiselect changes
    const handleMultiSelect = (setFunction, currentSet, value) => {
        const newSet = new Set(currentSet);
        if (newSet.has(value)) {
            newSet.delete(value);
        } else {
            newSet.add(value);
        }
        setFunction(newSet);
    };

    // Filter dropdown component (shadcn adjusted)
    const FilterDropdown = ({ label, options, selected, onChange, color = "outline" }) => {
        // color is retained for visual hint logic if we want to implement custom styled buttons
        const isActive = selected.size > 0;
        return (
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant={isActive ? "secondary" : "outline"}
                        size="sm"
                        className={cn("h-8 border-dashed text-xs", isActive && "border-solid bg-accent text-accent-foreground")}
                    >
                        {label} {isActive && `(${selected.size})`}
                        <ChevronDown className="ml-2 h-4 w-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-[200px]">
                    <DropdownMenuLabel>Filter by {label}</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {options.map((opt) => {
                        const value = typeof opt === "string" ? opt : opt.id;
                        const labelText = typeof opt === "string" ? opt : opt.name;
                        return (
                            <DropdownMenuCheckboxItem
                                key={value}
                                checked={selected.has(value)}
                                onCheckedChange={() => handleMultiSelect(onChange, selected, value)}
                            >
                                {labelText}
                            </DropdownMenuCheckboxItem>
                        );
                    })}
                    {selected.size > 0 && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onSelect={() => onChange(new Set([]))}
                                className="justify-center text-center"
                            >
                                Clear filters
                            </DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
        );
    };

    return (
        <div className="space-y-3 mb-4">
            {/* Row 1: Search + Quick Filters */}
            <div className="flex flex-wrap items-center gap-2">
                {/* Search */}
                <div className="relative flex-1 min-w-[200px] max-w-[300px]">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        placeholder="Search tasks..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="h-8 pl-9 text-xs"
                    />
                    {searchTerm && (
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setSearchTerm("")}
                            className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6 text-muted-foreground hover:text-foreground"
                        >
                            <X size={12} />
                        </Button>
                    )}
                </div>

                {/* Status Filter */}
                <FilterDropdown
                    label="Status"
                    options={filterOptions.statuses}
                    selected={statusFilter}
                    onChange={setStatusFilter}
                />

                {/* Priority Filter */}
                <FilterDropdown
                    label="Priority"
                    options={filterOptions.priorities}
                    selected={priorityFilter}
                    onChange={setPriorityFilter}
                />

                {/* Assignee Filter */}
                {filterOptions.assignees.length > 0 && (
                    <FilterDropdown
                        label="Assignee"
                        options={filterOptions.assignees}
                        selected={assigneeFilter}
                        onChange={setAssigneeFilter}
                    />
                )}

                {/* Task Type Filter */}
                <FilterDropdown
                    label="Type"
                    options={filterOptions.orderTypes}
                    selected={orderTypeFilter}
                    onChange={setOrderTypeFilter}
                />

                {/* Difficulty Filter */}
                <FilterDropdown
                    label="Difficulty"
                    options={filterOptions.difficulties}
                    selected={difficultyFilter}
                    onChange={setDifficultyFilter}
                />

                {/* Date Range Picker (Simplified) */}
                <Popover>
                    <PopoverTrigger asChild>
                        <Button
                            variant={dateRange ? "secondary" : "outline"}
                            size="sm"
                            className={cn(
                                "h-8 justify-start text-left font-normal border-dashed text-xs",
                                !dateRange && "text-muted-foreground",
                                dateRange && "border-solid bg-accent text-accent-foreground"
                            )}
                        >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {dateRange?.from ? (
                                dateRange.to ? (
                                    <>
                                        {format(dateRange.from, "LLL dd, y")} -{" "}
                                        {format(dateRange.to, "LLL dd, y")}
                                    </>
                                ) : (
                                    format(dateRange.from, "LLL dd, y")
                                )
                            ) : (
                                <span>Pick a date</span>
                            )}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                            initialFocus
                            mode="range"
                            defaultMonth={dateRange?.from}
                            selected={dateRange}
                            onSelect={setDateRange}
                            numberOfMonths={2}
                        />
                    </PopoverContent>
                </Popover>

                {/* Log Sheet Toggle */}
                <div className="flex items-center gap-1 px-2 py-1 rounded-lg border border-input bg-background h-8">
                    <span className="text-xs text-muted-foreground mr-1">Log Sheet</span>
                    <Button
                        size="icon"
                        variant={logSheetFilter === true ? "default" : "ghost"}
                        className={cn("h-6 w-6", logSheetFilter === true && "bg-green-500 hover:bg-green-600")}
                        onClick={() => setLogSheetFilter(logSheetFilter === true ? null : true)}
                    >
                        <span className="text-xs">✔</span>
                    </Button>
                    <Button
                        size="icon"
                        variant={logSheetFilter === false ? "default" : "ghost"}
                        className={cn("h-6 w-6", logSheetFilter === false && "bg-red-500 hover:bg-red-600")}
                        onClick={() => setLogSheetFilter(logSheetFilter === false ? null : false)}
                    >
                        <span className="text-xs">✗</span>
                    </Button>
                </div>

                {/* Query/RFI Toggle */}
                <div className="flex items-center gap-1 px-2 py-1 rounded-lg border border-input bg-background h-8">
                    <span className="text-xs text-muted-foreground mr-1">Query/RFI</span>
                    <Button
                        size="icon"
                        variant={queryRfiFilter === true ? "default" : "ghost"}
                        className={cn("h-6 w-6", queryRfiFilter === true && "bg-green-500 hover:bg-green-600")}
                        onClick={() => setQueryRfiFilter(queryRfiFilter === true ? null : true)}
                    >
                        <span className="text-xs">✔</span>
                    </Button>
                    <Button
                        size="icon"
                        variant={queryRfiFilter === false ? "default" : "ghost"}
                        className={cn("h-6 w-6", queryRfiFilter === false && "bg-red-500 hover:bg-red-600")}
                        onClick={() => setQueryRfiFilter(queryRfiFilter === false ? null : false)}
                    >
                        <span className="text-xs">✗</span>
                    </Button>
                </div>

                {/* Clear / Save Filters */}
                {activeFilterCount > 0 && (
                    <>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={clearFilters}
                            className="h-8 px-2 lg:px-3 text-destructive"
                        >
                            Reset
                            <X className="ml-2 h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="outline" className="h-8" onClick={saveFilter}>
                            <Save className="mr-2 h-3 w-3" /> Save
                        </Button>
                    </>
                )}

                {/* Saved Filter Presets */}
                {savedFilters.length > 0 && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button size="sm" variant="outline" className="h-8 border-dashed">
                                <Filter className="mr-2 h-3 w-3" /> Presets
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Saved Filters</DropdownMenuLabel>
                            {savedFilters.map((filter) => (
                                <DropdownMenuItem key={filter.id} onClick={() => loadFilter(filter)}>
                                    {filter.name}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
            </div>

            {/* Row 2: Bulk Actions + Settings */}
            <div className="flex items-center justify-between">
                {/* Bulk Actions */}
                <div className="flex items-center gap-2">
                    {selectedTasks.length > 0 ? (
                        <>
                            <Badge variant="secondary" className="h-8 px-3">
                                {selectedTasks.length} selected
                            </Badge>

                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button size="sm">
                                        Bulk Actions <ChevronDown className="ml-2 h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start">
                                    <DropdownMenuItem onClick={() => onBulkAction && onBulkAction("complete", selectedTasks)}>
                                        <CheckSquare className="mr-2 h-4 w-4" /> Mark Complete
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => onBulkAction && onBulkAction("status-progress", selectedTasks)}>
                                        <Zap className="mr-2 h-4 w-4" /> Set In Progress
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => onBulkAction && onBulkAction("status-hold", selectedTasks)}>
                                        <Clock className="mr-2 h-4 w-4" /> Put On Hold
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem className="text-red-600" onClick={() => onBulkAction && onBulkAction("priority-high", selectedTasks)}>
                                        <Zap className="mr-2 h-4 w-4" /> Set High Priority
                                    </DropdownMenuItem>
                                    <DropdownMenuItem className="text-red-600" onClick={() => onBulkAction && onBulkAction("delete", selectedTasks)}>
                                        <Trash2 className="mr-2 h-4 w-4" /> Delete Selected
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>

                            <Button size="sm" variant="ghost" onClick={() => onSelectAll && onSelectAll([])}>
                                Clear
                            </Button>
                        </>
                    ) : (
                        <span className="text-xs text-muted-foreground">Select tasks to see actions</span>
                    )}
                </div>

                {/* Right Side: Column Settings + Auto-Refresh */}
                <div className="flex items-center gap-2">
                    {/* Auto-Refresh Settings */}
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-input bg-background h-8">
                        <Switch
                            checked={autoRefreshEnabled}
                            onCheckedChange={onAutoRefreshChange}
                            className="scale-75"
                        />
                        <span className="text-xs text-muted-foreground">Auto-refresh</span>
                        {autoRefreshEnabled && (
                            <select
                                value={autoRefreshInterval}
                                onChange={(e) => onAutoRefreshIntervalChange && onAutoRefreshIntervalChange(parseInt(e.target.value))}
                                className="text-xs bg-transparent border-none outline-none text-foreground"
                            >
                                <option value="10">10s</option>
                                <option value="30">30s</option>
                                <option value="60">1m</option>
                                <option value="300">5m</option>
                            </select>
                        )}
                    </div>

                    {/* Column Visibility */}
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button size="sm" variant="outline" className="h-8 border-dashed">
                                <Columns className="mr-2 h-4 w-4" /> Columns
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-48" align="end">
                            <div className="space-y-2">
                                <p className="text-xs font-semibold text-muted-foreground">Show/Hide Columns</p>
                                {columns.map((col) => (
                                    <div key={col.key} className="flex items-center space-x-2">
                                        <Checkbox
                                            id={`col-${col.key}`}
                                            checked={visibleColumns.includes(col.key)}
                                            onCheckedChange={(checked) => {
                                                if (onColumnChange) {
                                                    if (checked) {
                                                        onColumnChange([...visibleColumns, col.key]);
                                                    } else {
                                                        onColumnChange(visibleColumns.filter((k) => k !== col.key));
                                                    }
                                                }
                                            }}
                                        />
                                        <label
                                            htmlFor={`col-${col.key}`}
                                            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                                        >
                                            {col.label}
                                        </label>
                                    </div>
                                ))}
                            </div>
                        </PopoverContent>
                    </Popover>

                    {/* Refresh Button */}
                    <Button
                        size="icon"
                        variant="ghost"
                        onClick={onRefresh}
                        disabled={loading}
                        className="h-8 w-8"
                    >
                        <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
                    </Button>
                </div>
            </div>
        </div>
    );
}
