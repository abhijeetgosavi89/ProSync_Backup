"use client";
import React, { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Clock,
    AlertTriangle,
    CheckCircle2,
    ListTodo,
    Timer,
    Plus,
    Minus,
    Info,
    TrendingUp,
    AlertCircle,
} from "lucide-react";

/**
 * OrderTypeTimesheet Component
 * 
 * This component displays a timesheet for logging hours against individual
 * task categories within an order type. It calculates overtime/extra hours
 * and allows categorization of additional time.
 * 
 * @param {Object} orderType - The order type object with taskCategories
 * @param {Object} loggedHours - Existing logged hours for this order type { [categoryName]: hours }
 * @param {Function} onHoursChange - Callback when hours change: (orderTypeId, categoryBreakdown) => void
 * @param {number} mainWorklogHours - Total hours logged in the main worklog for this order type
 * @param {Object} extraHoursData - { amount: number, type: 'OT' | 'Extra', reason: string }
 * @param {Function} onExtraHoursChange - Callback when extra hours data changes
 * @param {boolean} disabled - Whether the timesheet is read-only
 * @param {boolean} isCompact - Compact view mode
 */
const OrderTypeTimesheet = ({
    orderType,
    loggedHours = {},
    onHoursChange,
    mainWorklogHours = 0,
    extraHoursData = null,
    onExtraHoursChange,
    disabled = false,
    isCompact = false,
}) => {
    const [categoryHours, setCategoryHours] = useState({});
    const [extraHours, setExtraHours] = useState({
        amount: 0,
        type: "Extra",
        reason: "",
    });

    // Initialize category hours from props
    useEffect(() => {
        if (loggedHours && Object.keys(loggedHours).length > 0) {
            setCategoryHours(loggedHours);
        } else if (orderType?.taskCategories) {
            // Initialize with zeros
            const initial = {};
            orderType.taskCategories.forEach((cat) => {
                initial[cat.name] = 0;
            });
            setCategoryHours(initial);
        }
    }, [orderType, loggedHours]);

    // Initialize extra hours from props
    useEffect(() => {
        if (extraHoursData) {
            setExtraHours(extraHoursData);
        }
    }, [extraHoursData]);

    // Calculate totals
    const calculations = useMemo(() => {
        const categoryTotal = Object.values(categoryHours).reduce(
            (sum, hours) => sum + (parseFloat(hours) || 0),
            0
        );

        const defaultTotal = (orderType?.taskCategories || []).reduce(
            (sum, cat) => sum + (parseFloat(cat.defaultHours) || 0),
            0
        );

        const difference = mainWorklogHours - categoryTotal;
        const efficiency = defaultTotal > 0
            ? Math.round((categoryTotal / defaultTotal) * 100)
            : 0;

        return {
            categoryTotal,
            defaultTotal,
            difference,
            efficiency,
            hasUnaccountedTime: Math.abs(difference) > 0.1,
            isOvertime: difference > 0,
        };
    }, [categoryHours, mainWorklogHours, orderType]);

    // Handle category hour change
    const handleHourChange = (categoryName, value) => {
        const newValue = parseFloat(value) || 0;
        const updated = { ...categoryHours, [categoryName]: newValue };
        setCategoryHours(updated);

        if (onHoursChange) {
            onHoursChange(orderType._id, updated);
        }
    };

    // Handle extra hours change
    const handleExtraHoursChange = (field, value) => {
        const updated = { ...extraHours, [field]: value };
        setExtraHours(updated);

        if (onExtraHoursChange) {
            onExtraHoursChange(orderType._id, updated);
        }
    };

    // Quick increment/decrement
    const adjustHours = (categoryName, delta) => {
        if (disabled) return;
        const current = parseFloat(categoryHours[categoryName]) || 0;
        const newValue = Math.max(0, current + delta);
        handleHourChange(categoryName, newValue);
    };

    if (!orderType) return null;

    const { taskCategories = [] } = orderType;

    if (isCompact) {
        return (
            <div
                className="p-3 rounded-lg border"
                style={{ borderColor: orderType.color || "#3B82F6" }}
            >
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                        <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: orderType.color || "#3B82F6" }}
                        />
                        <span className="font-medium text-sm">{orderType.name}</span>
                    </div>
                    <Badge variant="outline" className="text-xs">
                        {calculations.categoryTotal.toFixed(1)}h / {calculations.defaultTotal.toFixed(1)}h
                    </Badge>
                </div>
                <Progress
                    value={Math.min(calculations.efficiency, 100)}
                    className="h-1.5"
                />
            </div>
        );
    }

    return (
        <Card
            className="overflow-hidden"
            style={{ borderTopColor: orderType.color || "#3B82F6", borderTopWidth: "3px" }}
        >
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                        <div
                            className="w-4 h-4 rounded-full"
                            style={{ backgroundColor: orderType.color || "#3B82F6" }}
                        />
                        {orderType.name} Timesheet
                    </CardTitle>
                    <div className="flex items-center gap-2">
                        {calculations.hasUnaccountedTime && (
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger>
                                        <Badge
                                            variant={calculations.isOvertime ? "warning" : "secondary"}
                                            className="flex items-center gap-1"
                                        >
                                            <AlertTriangle className="w-3 h-3" />
                                            {Math.abs(calculations.difference).toFixed(1)}h {calculations.isOvertime ? "OT/Extra" : "unused"}
                                        </Badge>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        {calculations.isOvertime
                                            ? "Additional hours need to be categorized as OT or Extra"
                                            : "Less hours logged than in main worklog"
                                        }
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        )}
                        <Badge variant="outline" className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {calculations.categoryTotal.toFixed(1)}h logged
                        </Badge>
                    </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-2">
                    <div className="flex justify-between text-xs text-gray-500 mb-1">
                        <span>Progress vs Default ({calculations.defaultTotal.toFixed(1)}h)</span>
                        <span>{calculations.efficiency}%</span>
                    </div>
                    <Progress
                        value={Math.min(calculations.efficiency, 100)}
                        className="h-2"
                    />
                </div>
            </CardHeader>

            <CardContent className="space-y-4">
                {/* Task Categories */}
                <div className="space-y-2">
                    {taskCategories.map((category) => {
                        const logged = parseFloat(categoryHours[category.name]) || 0;
                        const defaultHrs = parseFloat(category.defaultHours) || 0;
                        const isOverDefault = logged > defaultHrs && defaultHrs > 0;
                        const percentOfDefault = defaultHrs > 0
                            ? Math.round((logged / defaultHrs) * 100)
                            : 0;

                        return (
                            <div
                                key={category.name}
                                className={`flex items-center gap-3 p-2 rounded-lg transition-colors ${isOverDefault
                                        ? "bg-amber-50 dark:bg-amber-900/20"
                                        : "bg-gray-50 dark:bg-gray-800"
                                    }`}
                            >
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-medium truncate">
                                            {category.name}
                                        </span>
                                        <span className="text-xs text-gray-500">
                                            (Default: {defaultHrs}h)
                                        </span>
                                    </div>
                                    {defaultHrs > 0 && (
                                        <Progress
                                            value={Math.min(percentOfDefault, 100)}
                                            className="h-1 mt-1"
                                        />
                                    )}
                                </div>

                                <div className="flex items-center gap-1">
                                    {!disabled && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 w-8 p-0"
                                            onClick={() => adjustHours(category.name, -0.5)}
                                        >
                                            <Minus className="w-3 h-3" />
                                        </Button>
                                    )}
                                    <Input
                                        type="number"
                                        value={categoryHours[category.name] || 0}
                                        onChange={(e) => handleHourChange(category.name, e.target.value)}
                                        className="w-20 h-8 text-center"
                                        step="0.5"
                                        min="0"
                                        disabled={disabled}
                                    />
                                    {!disabled && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 w-8 p-0"
                                            onClick={() => adjustHours(category.name, 0.5)}
                                        >
                                            <Plus className="w-3 h-3" />
                                        </Button>
                                    )}
                                    <span className="text-xs text-gray-500 w-6">hrs</span>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Extra/OT Hours Section - Only show if there's unaccounted time */}
                {calculations.hasUnaccountedTime && calculations.isOvertime && (
                    <Accordion type="single" collapsible className="border rounded-lg">
                        <AccordionItem value="extra-hours" className="border-0">
                            <AccordionTrigger className="px-4 py-3 hover:no-underline">
                                <div className="flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4 text-amber-500" />
                                    <span className="text-sm font-medium">
                                        Define Extra Time ({Math.abs(calculations.difference).toFixed(1)}h)
                                    </span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent className="px-4 pb-4">
                                <div className="space-y-3">
                                    <div className="flex items-center gap-3">
                                        <Select
                                            value={extraHours.type}
                                            onValueChange={(value) => handleExtraHoursChange("type", value)}
                                            disabled={disabled}
                                        >
                                            <SelectTrigger className="w-32">
                                                <SelectValue placeholder="Type" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="OT">
                                                    <div className="flex items-center gap-2">
                                                        <Timer className="w-4 h-4 text-orange-500" />
                                                        Overtime (OT)
                                                    </div>
                                                </SelectItem>
                                                <SelectItem value="Extra">
                                                    <div className="flex items-center gap-2">
                                                        <TrendingUp className="w-4 h-4 text-blue-500" />
                                                        Extra Hours
                                                    </div>
                                                </SelectItem>
                                            </SelectContent>
                                        </Select>

                                        <Input
                                            type="number"
                                            value={extraHours.amount}
                                            onChange={(e) => handleExtraHoursChange("amount", parseFloat(e.target.value) || 0)}
                                            className="w-24"
                                            step="0.5"
                                            min="0"
                                            max={Math.abs(calculations.difference)}
                                            disabled={disabled}
                                        />
                                        <span className="text-xs text-gray-500">hours</span>
                                    </div>

                                    <Textarea
                                        placeholder="Reason for extra time (required before task completion)..."
                                        value={extraHours.reason}
                                        onChange={(e) => handleExtraHoursChange("reason", e.target.value)}
                                        rows={2}
                                        disabled={disabled}
                                    />

                                    <p className="text-xs text-gray-500 flex items-center gap-1">
                                        <Info className="w-3 h-3" />
                                        Extra time must be defined before marking task as complete
                                    </p>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    </Accordion>
                )}

                {/* Summary Footer */}
                <div className="pt-3 border-t flex items-center justify-between text-sm">
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-1">
                            <ListTodo className="w-4 h-4 text-gray-500" />
                            <span className="text-gray-600 dark:text-gray-400">
                                {taskCategories.length} categories
                            </span>
                        </div>
                        <div className="flex items-center gap-1">
                            <Clock className="w-4 h-4 text-gray-500" />
                            <span className="text-gray-600 dark:text-gray-400">
                                {calculations.categoryTotal.toFixed(1)}h / {mainWorklogHours}h main log
                            </span>
                        </div>
                    </div>

                    {!calculations.hasUnaccountedTime && (
                        <Badge variant="success" className="flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            Balanced
                        </Badge>
                    )}
                </div>
            </CardContent>
        </Card>
    );
};

export default OrderTypeTimesheet;
