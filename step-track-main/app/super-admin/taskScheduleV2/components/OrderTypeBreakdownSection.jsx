"use client";
import React, { useState, useMemo, useCallback, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@/components/ui/tabs";
import {
    Clock,
    ListTodo,
    AlertTriangle,
    CheckCircle2,
    PieChart,
    ChevronRight,
    Timer,
    TrendingUp,
} from "lucide-react";
import OrderTypeTimesheet from "./OrderTypeTimesheet";
import { useOrderTypes } from "@/hooks/useOrderTypes";

/**
 * OrderTypeBreakdownSection Component
 * 
 * This component provides a section within WorkLogs to manage and display
 * order type-specific time breakdowns. It integrates with the OrderTypeTimesheet
 * component for individual order type time logging.
 * 
 * @param {Array} selectedOrderTypes - Array of order type names selected for the task
 * @param {Object} orderTypeBreakdown - Existing breakdown data { [orderTypeId]: { [categoryName]: hours } }
 * @param {Function} onBreakdownChange - Callback when breakdown changes
 * @param {Object} extraHoursData - { [orderTypeId]: { amount, type, reason } }
 * @param {Function} onExtraHoursChange - Callback when extra hours change
 * @param {Object} mainWorklogHours - { [orderTypeName]: totalHours } from main worklog
 * @param {boolean} disabled - Whether the section is read-only
 */
const OrderTypeBreakdownSection = ({
    selectedOrderTypes = [],
    orderTypeBreakdown = {},
    onBreakdownChange,
    extraHoursData = {},
    onExtraHoursChange,
    mainWorklogHours = {},
    otClassification = "paid", // "paid" | "unpaid"
    onClassificationChange,
    totalTeamHours = 0, // Passed from parent (Insights)
    disabled = false,
}) => {
    const { orderTypes, isLoading } = useOrderTypes();
    const [activeTab, setActiveTab] = useState("");

    // Get full order type objects for selected types
    const selectedOrderTypeObjects = useMemo(() => {
        if (!selectedOrderTypes || selectedOrderTypes.length === 0) return [];

        return selectedOrderTypes.map(name => {
            const found = orderTypes.find(ot =>
                ot.name.toLowerCase() === name.toLowerCase()
            );
            return found || { name, color: "#6B7280", taskCategories: [] };
        });
    }, [selectedOrderTypes, orderTypes]);

    // Set initial active tab
    useEffect(() => {
        if (selectedOrderTypeObjects.length > 0 && !activeTab) {
            setActiveTab(selectedOrderTypeObjects[0]._id || selectedOrderTypeObjects[0].name);
        }
    }, [selectedOrderTypeObjects, activeTab]);

    // Handle breakdown change for a specific order type
    const handleBreakdownChange = useCallback((orderTypeId, categoryHours) => {
        if (onBreakdownChange) {
            onBreakdownChange({
                ...orderTypeBreakdown,
                [orderTypeId]: categoryHours,
            });
        }
    }, [orderTypeBreakdown, onBreakdownChange]);

    // Handle extra hours change for a specific order type
    const handleExtraHoursChange = useCallback((orderTypeId, extraData) => {
        if (onExtraHoursChange) {
            onExtraHoursChange({
                ...extraHoursData,
                [orderTypeId]: extraData,
            });
        }
    }, [extraHoursData, onExtraHoursChange]);

    // Calculate summary stats
    const summary = useMemo(() => {
        let totalLogged = 0;
        let totalDefault = 0;
        let totalMainHours = 0;
        let unaccountedTime = 0;
        let allBalanced = true;

        selectedOrderTypeObjects.forEach(orderType => {
            const breakdown = orderTypeBreakdown[orderType._id || orderType.name] || {};
            const loggedForType = Object.values(breakdown).reduce((sum, h) => sum + (parseFloat(h) || 0), 0);
            const defaultForType = (orderType.taskCategories || []).reduce(
                (sum, cat) => sum + (parseFloat(cat.defaultHours) || 0), 0
            );
            const mainHours = mainWorklogHours[orderType.name] || 0;
            const diff = mainHours - loggedForType;

            totalLogged += loggedForType;
            totalDefault += defaultForType;
            totalMainHours += mainHours;

            if (Math.abs(diff) > 0.1) {
                allBalanced = false;
                unaccountedTime += Math.abs(diff);
            }
        });

        // Overtime is now defined as Breakdown - Team Hours (as per request)
        // If Breakdown > Team Hours, it's Overtime/Extra
        const overtime = totalLogged - (totalTeamHours > 0 ? totalTeamHours : totalDefault);

        // Progress based on Total Employee Hours (Main Hours)
        // If main hours is 0 (no logs), fallback to default to avoid division by zero or weird states
        const targetHours = totalTeamHours > 0 ? totalTeamHours : totalDefault;

        return {
            totalLogged,
            totalDefault,
            totalTeamHours,
            unaccountedTime,
            allBalanced,
            overtime,
            targetHours,
            efficiency: targetHours > 0 ? Math.round((totalLogged / targetHours) * 100) : 0,
        };
    }, [selectedOrderTypeObjects, orderTypeBreakdown, mainWorklogHours, totalTeamHours]);

    if (isLoading) {
        return (
            <Card className="animate-pulse">
                <CardHeader>
                    <div className="h-6 bg-gray-200 rounded w-1/3" />
                </CardHeader>
                <CardContent>
                    <div className="space-y-3">
                        <div className="h-10 bg-gray-200 rounded" />
                        <div className="h-32 bg-gray-100 rounded" />
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (selectedOrderTypes.length === 0) {
        return (
            <Card className="border-dashed">
                <CardContent className="py-10 text-center">
                    <ListTodo className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                    <h3 className="font-medium text-gray-600 dark:text-gray-400 mb-2">
                        No Order Types Selected
                    </h3>
                    <p className="text-sm text-gray-500">
                        Select order types in the task details to enable time breakdown tracking
                    </p>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <PieChart className="w-5 h-5" />
                            Order Type Time Breakdown
                        </CardTitle>
                        <CardDescription className="mt-1">
                            Log hours for each task category within order types
                        </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        {summary.overtime > 0.1 && !disabled && (
                            <div className="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5 border mr-2">
                                <button
                                    onClick={() => onClassificationChange && onClassificationChange("paid")}
                                    className={`px-2 py-0.5 text-xs font-medium rounded-md transition-all ${otClassification === "paid"
                                            ? "bg-white dark:bg-gray-700 text-blue-600 shadow-sm"
                                            : "text-gray-500 hover:text-gray-700"
                                        }`}
                                >
                                    Paid OT
                                </button>
                                <button
                                    onClick={() => onClassificationChange && onClassificationChange("unpaid")}
                                    className={`px-2 py-0.5 text-xs font-medium rounded-md transition-all ${otClassification === "unpaid"
                                            ? "bg-white dark:bg-gray-700 text-orange-600 shadow-sm"
                                            : "text-gray-500 hover:text-gray-700"
                                        }`}
                                >
                                    Unpaid Extra
                                </button>
                            </div>
                        )}

                        {summary.overtime > 0.1 && (
                            <Badge variant="outline" className={`flex items-center gap-1 border ${otClassification === "paid"
                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                    : "bg-orange-50 text-orange-700 border-orange-200"
                                }`}>
                                <TrendingUp className="w-3 h-3" />
                                {otClassification === "paid" ? "Overtime" : "Extra"}: +{summary.overtime.toFixed(1)}h
                            </Badge>
                        )}
                        {summary.overtime < -0.1 && (
                            <Badge variant="outline" className="flex items-center gap-1 bg-green-100 text-green-700 border-green-200">
                                <CheckCircle2 className="w-3 h-3" />
                                Efficiency: {summary.overtime.toFixed(1)}h
                            </Badge>
                        )}
                    </div>
                </div>

                {/* Summary Progress (vs Team Hours) */}
                <div className="mt-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                    <div className="flex items-center justify-between text-sm mb-2">
                        <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2">
                            <Clock className="w-4 h-4" />
                            Total Progress
                        </span>
                        <span className="font-medium">
                            {summary.totalLogged.toFixed(1)}h / {summary.targetHours.toFixed(1)}h ({summary.efficiency}%)
                        </span>
                    </div>
                    {/* Custom Progress Bar with smart colors */}
                    <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                        <div
                            className={`h-full transition-all duration-500 ease-out ${summary.efficiency > 100
                                ? "bg-red-500"
                                : summary.efficiency >= 100
                                    ? "bg-green-500"
                                    : "bg-blue-600"
                                }`}
                            style={{ width: `${Math.min(summary.efficiency, 100)}%` }}
                        />
                    </div>
                </div>
            </CardHeader >

            <CardContent>
                {selectedOrderTypeObjects.length === 1 ? (
                    // Single order type - show directly
                    <OrderTypeTimesheet
                        orderType={selectedOrderTypeObjects[0]}
                        loggedHours={orderTypeBreakdown[selectedOrderTypeObjects[0]._id || selectedOrderTypeObjects[0].name] || {}}
                        onHoursChange={handleBreakdownChange}
                        mainWorklogHours={mainWorklogHours[selectedOrderTypeObjects[0].name] || 0}
                        extraHoursData={extraHoursData[selectedOrderTypeObjects[0]._id || selectedOrderTypeObjects[0].name]}
                        onExtraHoursChange={handleExtraHoursChange}
                        disabled={disabled}
                    />
                ) : (
                    // Multiple order types - use tabs
                    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                        <TabsList className="w-full flex flex-wrap h-auto gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
                            {selectedOrderTypeObjects.map((orderType) => {
                                const breakdown = orderTypeBreakdown[orderType._id || orderType.name] || {};
                                const loggedHours = Object.values(breakdown).reduce(
                                    (sum, h) => sum + (parseFloat(h) || 0), 0
                                );
                                const mainHours = mainWorklogHours[orderType.name] || 0;
                                const hasDifference = Math.abs(mainHours - loggedHours) > 0.1;

                                return (
                                    <TabsTrigger
                                        key={orderType._id || orderType.name}
                                        value={orderType._id || orderType.name}
                                        className="flex items-center gap-2 relative"
                                    >
                                        <div
                                            className="w-2 h-2 rounded-full"
                                            style={{ backgroundColor: orderType.color || "#6B7280" }}
                                        />
                                        <span>{orderType.name}</span>
                                        <Badge
                                            variant={hasDifference ? "warning" : "secondary"}
                                            className="text-xs py-0 px-1.5"
                                        >
                                            {loggedHours.toFixed(1)}h
                                        </Badge>
                                    </TabsTrigger>
                                );
                            })}
                        </TabsList>

                        {selectedOrderTypeObjects.map((orderType) => (
                            <TabsContent
                                key={orderType._id || orderType.name}
                                value={orderType._id || orderType.name}
                                className="mt-4"
                            >
                                <OrderTypeTimesheet
                                    orderType={orderType}
                                    loggedHours={orderTypeBreakdown[orderType._id || orderType.name] || {}}
                                    onHoursChange={handleBreakdownChange}
                                    mainWorklogHours={mainWorklogHours[orderType.name] || 0}
                                    extraHoursData={extraHoursData[orderType._id || orderType.name]}
                                    onExtraHoursChange={handleExtraHoursChange}
                                    disabled={disabled}
                                />
                            </TabsContent>
                        ))}
                    </Tabs>
                )}

                {/* Quick Summary Cards */}
                {selectedOrderTypeObjects.length > 1 && (
                    <div className="mt-4 pt-4 border-t grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {selectedOrderTypeObjects.map((orderType) => {
                            const breakdown = orderTypeBreakdown[orderType._id || orderType.name] || {};
                            const loggedHours = Object.values(breakdown).reduce(
                                (sum, h) => sum + (parseFloat(h) || 0), 0
                            );
                            const defaultHours = (orderType.taskCategories || []).reduce(
                                (sum, cat) => sum + (parseFloat(cat.defaultHours) || 0), 0
                            );
                            const progress = defaultHours > 0 ? Math.round((loggedHours / defaultHours) * 100) : 0;

                            return (
                                <div
                                    key={orderType._id || orderType.name}
                                    className="p-2 rounded-lg bg-gray-50 dark:bg-gray-800"
                                >
                                    <div className="flex items-center gap-2 mb-1">
                                        <div
                                            className="w-2 h-2 rounded-full"
                                            style={{ backgroundColor: orderType.color || "#6B7280" }}
                                        />
                                        <span className="text-xs font-medium truncate">
                                            {orderType.name}
                                        </span>
                                    </div>
                                    <div className="text-lg font-semibold">
                                        {loggedHours.toFixed(1)}h
                                    </div>
                                    <Progress value={Math.min(progress, 100)} className="h-1 mt-1" />
                                </div>
                            );
                        })}
                    </div>
                )}
            </CardContent>
        </Card >
    );
};

export default OrderTypeBreakdownSection;
