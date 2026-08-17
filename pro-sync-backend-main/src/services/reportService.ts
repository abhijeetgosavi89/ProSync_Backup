import Employee from "../models/employeeModel/employee.model";
import Leave from "../models/leaveModel/leaveModel"
import moment from "moment";
import Project from "../models/projectModel/project.model";
import Task from "../models/taskModel/task.model";
import mongoose from "mongoose";


// NOTE: This function is still in use. Updated to support year parameter.
export const getLeaveReport = async (body: any) => {
    try {
        const { startMonth, endMonth, startYear, endYear, startWeek, endWeek, year } = body;
        let matchCondition: any = { isDeleted: false };

        // ✅ FIX: Use explicit year so cross-year queries return correct dates.
        // `moment().month(n)` would always use the current year without this.
        if (startMonth && endMonth) {
            const reportYear = year || new Date().getFullYear();
            const startDate = moment({ year: reportYear, month: startMonth - 1 }).startOf('month').toDate();
            const endDate = moment({ year: reportYear, month: endMonth - 1 }).endOf('month').toDate();
            matchCondition.from = { $gte: startDate };
            matchCondition.to = { $lte: endDate };
        } else if (startYear && endYear) {
            const startDate = moment({ year: startYear }).startOf('year').toDate();
            const endDate = moment({ year: endYear }).endOf('year').toDate();
            matchCondition.from = { $gte: startDate };
            matchCondition.to = { $lte: endDate };
        } else if (startWeek && endWeek) {
            const reportYear = year || new Date().getFullYear();
            const startDate = moment().year(reportYear).week(startWeek).startOf('week').toDate();
            const endDate = moment().year(reportYear).week(endWeek).endOf('week').toDate();
            matchCondition.from = { $gte: startDate };
            matchCondition.to = { $lte: endDate };
        }

        const report = await Leave.aggregate([
            { $match: matchCondition },
            {
                $group: {
                    _id: {
                        $dateToString: { format: "%B %Y", date: "$from" }
                    },
                    totalLeaves: { $sum: 1 }
                }
            },
            { $sort: { "_id": 1 } }
        ]);

        if (!report || report.length === 0) {
            return { message: 'No record found' };
        }

        return {
            message: 'Successful',
            report,
            noOfRecord: report.length
        };
    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
};

// new code
export const getHiringReport = async (body: any) => {
    try {
        const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = body;
        let matchCondition: any = { isDeleted: false };

        if (startMonth && endMonth) {
            const startDate = moment().month(startMonth - 1).startOf('month').toDate();
            const endDate = moment().month(endMonth - 1).endOf('month').toDate();
            matchCondition.createdAt = { $gte: startDate, $lte: endDate };
        } else if (startYear && endYear) {
            const startDate = moment().year(startYear).startOf('year').toDate();
            const endDate = moment().year(endYear).endOf('year').toDate();
            matchCondition.createdAt = { $gte: startDate, $lte: endDate };
        } else if (startWeek && endWeek) {
            const startDate = moment().week(startWeek).startOf('week').toDate();
            const endDate = moment().week(endWeek).endOf('week').toDate();
            matchCondition.createdAt = { $gte: startDate, $lte: endDate };
        }

        const report = await Employee.aggregate([
            { $match: matchCondition },
            {
                $group: {
                    _id: {
                        $dateToString: { format: "%Y-%m", date: "$dateOfConfirmation" }
                    },
                    totalHires: { $sum: 1 }
                }
            },
            { $sort: { "_id": 1 } } // Sort by date in ascending order
        ]);

        if (!report || report.length === 0) {
            return { message: 'No record found' };
        }

        return {
            message: 'Successful',
            report,
            noOfRecord: report.length
        };
    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
}

export const getEmployeeProgressReport = async (body: any) => {
    try {
        // Get employees by department or filter if needed
        const employees = await Employee.aggregate([
            {
                $match: {
                    isDeleted: false, // Exclude deleted employees
                }
            },
            {
                $group: {
                    _id: "$department", // Group by department
                    totalEmployees: { $sum: 1 },
                    maleCount: {
                        $sum: { $cond: [{ $eq: ["$gender", "male"] }, 1, 0] }
                    },
                    femaleCount: {
                        $sum: { $cond: [{ $eq: ["$gender", "female"] }, 1, 0] }
                    }
                }
            },
            {
                $sort: { totalEmployees: -1 } // Sort by totalEmployees in descending order
            }
        ]);

        if (!employees) {
            return { message: 'Something went wrong' };
        } else if (employees.length === 0) {
            return { message: 'No record found' };
        }

        return {
            message: 'Successful',
            report: employees,
            noOfRecord: employees.length
        };
    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
};

export const getEmployeeDesignationReport = async (body: any) => {
    try {
        // Get employees by department or filter if needed
        const employees = await Employee.aggregate([
            {
                $match: {
                    isDeleted: false, // Exclude deleted employees
                }
            },
            {
                $group: {
                    _id: "$designation", // Group by designation
                    totalEmployees: { $sum: 1 },
                    maleCount: {
                        $sum: { $cond: [{ $eq: ["$gender", "male"] }, 1, 0] }
                    },
                    femaleCount: {
                        $sum: { $cond: [{ $eq: ["$gender", "female"] }, 1, 0] }
                    }
                }
            }
        ]);

        if (!employees) {
            return { message: 'Something went wrong' };
        } else if (employees.length === 0) {
            return { message: 'No record found' };
        }

        return {
            message: 'Successful',
            report: employees,
            noOfRecord: employees.length
        };
    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
};

export const getProjectReport = async (body: any) => {
    try {
        const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = body;
        let matchCondition: any = { isDeleted: false };

        if (startMonth && endMonth) {
            const startDate = moment().month(startMonth - 1).startOf('month').toDate();
            const endDate = moment().month(endMonth - 1).endOf('month').toDate();
            matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        } else if (startYear && endYear) {
            const startDate = moment().year(startYear).startOf('year').toDate();
            const endDate = moment().year(endYear).endOf('year').toDate();
            matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        } else if (startWeek && endWeek) {
            const startDate = moment().week(startWeek).startOf('week').toDate();
            const endDate = moment().week(endWeek).endOf('week').toDate();
            matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        }

        const report = await Task.aggregate([
            { $match: matchCondition },
            {
                $group: {
                    _id: {
                        $dateToString: { format: "%B %Y", date: "$taskDeliveryDate" }
                    },
                    totalProjects: { $sum: 1 },
                    totalEmployees: { $sum: { $size: "$employee" } }
                }
            },
            { $sort: { "_id": 1 } }
        ]);

        if (!report || report.length === 0) {
            return { message: 'No record found' };
        }

        return {
            message: 'Successful',
            report,
            noOfRecord: report.length
        };
    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
}

export const backupgetLiveHourReport = async (body: any) => {
    try {
        const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = body;
        let matchCondition: any = { isDeleted: false };

        // if (startMonth && endMonth) {
        //     const startDate = moment().month(startMonth - 1).startOf('month').toDate();
        //     const endDate = moment().month(endMonth - 1).endOf('month').toDate();
        //     matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        // } else if (startYear && endYear) {
        //     const startDate = moment().year(startYear).startOf('year').toDate();
        //     const endDate = moment().year(endYear).endOf('year').toDate();
        //     matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        // } else if (startWeek && endWeek) {
        //     const startDate = moment().week(startWeek).startOf('week').toDate();
        //     const endDate = moment().week(endWeek).endOf('week').toDate();
        //     matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        // } else {
        //     const today = moment().startOf('day').toDate();
        //     matchCondition.taskDeliveryDate = { $gte: today };
        // }

        // New one 

        const report = await Task.aggregate([
            {
                $unwind: "$employee"  // Unwind employee array to handle each employee individually
            },
            {
                $unwind: "$employee.workLogs"  // Unwind workLogs array to handle each worklog individually
            },
            {
                $facet: {
                    // Pipeline 1: Aggregate total drafting and qc hours for each day (across all departments)
                    totalHoursByDate: [
                        {
                            $group: {
                                _id: {
                                    date: { $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" } }  // Group by formatted date
                                },
                                totalQcHours: { $sum: "$employee.workLogs.qcHours" },  // Sum QC hours
                                totalDraftingHours: { $sum: "$employee.workLogs.hours" }  // Sum drafting hours
                            }
                        },
                        {
                            $project: {
                                _id: 0,
                                date: "$_id.date",
                                totalQcHours: 1,
                                totalDraftingHours: 1
                            }
                        },
                        {
                            $sort: { "date": 1 }  // Sort by date in ascending order
                        }
                    ],

                    // Pipeline 2: Aggregate drafting and qc hours by client and department for each day
                    // departmentHoursByDate: [
                    //     {
                    //         $unwind: "$employee"  // Unwind employee array to handle each employee individually
                    //       },
                    //       {
                    //         $unwind: "$employee.workLogs"  // Unwind workLogs array to handle each worklog individually
                    //       },
                    //       {
                    //         $group: {
                    //           _id: {
                    //             clientName: "$project.clientName",
                    //             clientDepartment: "$project.clientDepartment",
                    //           //   date: { $dateToString: { format: "%m-%d-%y", date: "$employee.workLogs.date" } }  // Format date as MM-DD-YY
                    //             date:{$dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" }},
                    //           },
                    //           qcHours: { $sum: "$employee.workLogs.qcHours" },  // Sum up QC hours for the group
                    //           draftingHours: { $sum: "$employee.workLogs.hours" },  // Sum up drafting hours for the group

                    //         }
                    //       },
                    //       {
                    //         $group: {
                    //           _id: {
                    //             clientName: "$_id.clientName",
                    //             clientDepartment: "$_id.clientDepartment",
                    //           },
                    //           departmentTimeData: {
                    //             $push: {
                    //               date: "$_id.date",
                    //               qcHours: "$qcHours",
                    //               draftingHours: "$draftingHours"
                    //             }
                    //           }
                    //         }
                    //       },
                    //       {
                    //         $group: {
                    //           _id: "$_id.clientName",
                    //           departmentData: {
                    //             $push: {
                    //               departmentName: "$_id.clientDepartment",
                    //               departmentTimeData: "$departmentTimeData"
                    //             }
                    //           }
                    //         }
                    //       },
                    //       {
                    //         $project: {
                    //           _id: 0,
                    //           clientName: "$_id",
                    //           departmentData: 1
                    //         }
                    //       },
                    //       { 
                    //         $sort: { "clientName": 1 },  // Sort by client name
                    //       },
                    // ]

                    // new pipleeee

                    departmentHoursByDate: [
                        { $unwind: "$employee" },  // Unwind employee array to handle each employee individually
                        { $unwind: "$employee.workLogs" },  // Unwind workLogs array to handle each worklog individually
                        {
                            $group: {
                                _id: {
                                    clientDepartment: "$project.clientDepartment",  // Group by department
                                    date: { $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" } }  // Format date as YYYY-MM-DD
                                },
                                clientName: { $first: "$project.clientName" },  // Capture clientName
                                qcHours: { $sum: "$employee.workLogs.qcHours" },  // Sum up QC hours for the group
                                draftingHours: { $sum: "$employee.workLogs.hours" }  // Sum up drafting hours for the group
                            }
                        },
                        {
                            $group: {
                                _id: "$_id.clientDepartment",  // Group by department
                                clientName: { $first: "$clientName" },  // Keep clientName consistent per department
                                dates: {
                                    $push: {
                                        date: "$_id.date",  // Include the date
                                        qcHours: "$qcHours",  // Include total qcHours for the department on that date
                                        draftingHours: "$draftingHours"  // Include total draftingHours for the department on that date
                                    }
                                }
                            }
                        },
                        {
                            $addFields: {
                                totalQcHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.qcHours" } } },
                                totalDraftingHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.draftingHours" } } }
                            }
                        },
                        {
                            $project: {
                                department: "$_id",  // Rename `_id` to `department`
                                clientName: 1,  // Include clientName in the projection
                                dates: 1,
                                totalQcHours: 1,
                                totalDraftingHours: 1
                            }
                        },
                        {
                            $sort: { department: 1 }  // Sort by department name
                        }
                    ]

                }
            }
        ]);



        if (!report || report.length === 0) {
            return { message: 'No record found' };
        }

        return {
            message: 'Successful',
            report,
            noOfRecord: report.length
        };





    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
}

export const getLiveHourReport = async (body: any) => {
    let matchCondition: any = {
        draftingStatus: "In Progress"
    };
    try {
        const report = await Task.aggregate([
            {
                $match: matchCondition
            },
            {
                $unwind: "$employee"
            },
            {
                $unwind: "$employee.workLogs"
            },
            {
                $facet: {
                    totalHoursByDate: [
                        {
                            $group: {
                                _id: {
                                    // ✅ ADD TIMEZONE HERE
                                    date: {
                                        $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: "$employee.workLogs.date",
                                            timezone: "Asia/Kolkata"  // Your local timezone
                                        }
                                    }
                                },
                                totalQcHours: { $sum: "$employee.workLogs.qcHours" },
                                totalDraftingHours: { $sum: "$employee.workLogs.hours" }
                            }
                        },
                        {
                            $project: {
                                _id: 0,
                                date: "$_id.date",
                                totalQcHours: 1,
                                totalDraftingHours: 1
                            }
                        },
                        {
                            $sort: { "date": 1 }
                        }
                    ],

                    departmentHoursByDate: [
                        { $unwind: "$employee" },
                        { $unwind: "$employee.workLogs" },
                        {
                            $group: {
                                _id: {
                                    clientDepartment: "$project.clientDepartment",
                                    // ✅ ADD TIMEZONE HERE TOO
                                    date: {
                                        $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: "$employee.workLogs.date",
                                            timezone: "Asia/Kolkata"  // Your local timezone
                                        }
                                    }
                                },
                                clientName: { $first: "$project.clientName" },
                                qcHours: { $sum: "$employee.workLogs.qcHours" },
                                draftingHours: { $sum: "$employee.workLogs.hours" }
                            }
                        },
                        {
                            $group: {
                                _id: "$_id.clientDepartment",
                                clientName: { $first: "$clientName" },
                                dates: {
                                    $push: {
                                        date: "$_id.date",
                                        qcHours: "$qcHours",
                                        draftingHours: "$draftingHours"
                                    }
                                }
                            }
                        },
                        {
                            $addFields: {
                                totalQcHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.qcHours" } } },
                                totalDraftingHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.draftingHours" } } }
                            }
                        },
                        {
                            $project: {
                                department: "$_id",
                                clientName: 1,
                                dates: 1,
                                totalQcHours: 1,
                                totalDraftingHours: 1
                            }
                        },
                        {
                            $sort: { department: 1 }
                        }
                    ]
                }
            }
        ]);

        if (!report || report.length === 0) {
            return { message: 'No record found' };
        }

        return {
            message: 'Successful',
            report,
            noOfRecord: report.length
        };

    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
}


export const getLiveInProgressHourReport = async (body: any) => {
    try {
        const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = body;
        let matchCondition: any = {
            isDeleted: false,
            draftingStatus: "In Progress"  // Filter for in-progress tasks
        };

        // Add date filtering logic if needed
        if (startMonth && endMonth) {
            const startDate = moment().month(startMonth - 1).startOf('month').toDate();
            const endDate = moment().month(endMonth - 1).endOf('month').toDate();
            matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        } else if (startYear && endYear) {
            const startDate = moment().year(startYear).startOf('year').toDate();
            const endDate = moment().year(endYear).endOf('year').toDate();
            matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        } else if (startWeek && endWeek) {
            const startDate = moment().week(startWeek).startOf('week').toDate();
            const endDate = moment().week(endWeek).endOf('week').toDate();
            matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        }

        const report = await Task.aggregate([
            {
                $match: matchCondition  // Apply the match condition first
            },
            {
                $unwind: "$employee"  // Unwind employee array to handle each employee individually
            },
            {
                $unwind: "$employee.workLogs"  // Unwind workLogs array to handle each worklog individually
            },
            {
                $facet: {
                    // Pipeline 1: Aggregate total drafting and qc hours for each day (across all departments)
                    totalHoursByDate: [
                        {
                            $group: {
                                _id: {
                                    date: { $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" } }
                                },
                                totalQcHours: { $sum: "$employee.workLogs.qcHours" },
                                totalDraftingHours: { $sum: "$employee.workLogs.hours" }
                            }
                        },
                        {
                            $project: {
                                _id: 0,
                                date: "$_id.date",
                                totalQcHours: 1,
                                totalDraftingHours: 1
                            }
                        },
                        {
                            $sort: { "date": 1 }
                        }
                    ],

                    departmentHoursByDate: [
                        {
                            $group: {
                                _id: {
                                    clientDepartment: "$project.clientDepartment",
                                    date: { $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" } }
                                },
                                clientName: { $first: "$project.clientName" },
                                qcHours: { $sum: "$employee.workLogs.qcHours" },
                                draftingHours: { $sum: "$employee.workLogs.hours" }
                            }
                        },
                        {
                            $group: {
                                _id: "$_id.clientDepartment",
                                clientName: { $first: "$clientName" },
                                dates: {
                                    $push: {
                                        date: "$_id.date",
                                        qcHours: "$qcHours",
                                        draftingHours: "$draftingHours"
                                    }
                                }
                            }
                        },
                        {
                            $addFields: {
                                totalQcHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.qcHours" } } },
                                totalDraftingHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.draftingHours" } } }
                            }
                        },
                        {
                            $project: {
                                department: "$_id",
                                clientName: 1,
                                dates: 1,
                                totalQcHours: 1,
                                totalDraftingHours: 1
                            }
                        },
                        {
                            $sort: { department: 1 }
                        }
                    ]
                }
            }
        ]);

        if (!report || report.length === 0) {
            return { message: 'No in-progress tasks found' };
        }

        return {
            message: 'In-progress tasks retrieved successfully',
            report,
            noOfRecord: report.length,
            taskType: 'In Progress'
        };

    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
}

export const getLiveCompletedHourReport = async (body: any) => {
    try {
        const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = body;
        let matchCondition: any = {
            draftingStatus: "Completed"
        };

        // ✅ IMPROVED: Better date filtering logic with timezone consideration
        if (startMonth && endMonth) {
            // Use current year if not specified
            const year = startYear || moment().year();
            const startDate = moment().year(year).month(startMonth - 1).startOf('month').toDate();
            const endDate = moment().year(year).month(endMonth - 1).endOf('month').toDate();
            matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        } else if (startYear && endYear) {
            const startDate = moment().year(startYear).startOf('year').toDate();
            const endDate = moment().year(endYear).endOf('year').toDate();
            matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        } else if (startWeek && endWeek) {
            // Use current year if not specified
            const year = startYear || moment().year();
            const startDate = moment().year(year).week(startWeek).startOf('week').toDate();
            const endDate = moment().year(year).week(endWeek).endOf('week').toDate();
            matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
        }

        const report = await Task.aggregate([
            {
                $match: matchCondition
            },
            {
                $unwind: "$employee"
            },
            {
                $unwind: "$employee.workLogs"
            },
            {
                $facet: {
                    totalHoursByDate: [
                        {
                            $group: {
                                _id: {
                                    // ✅ FIXED: Added timezone parameter
                                    date: {
                                        $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: "$employee.workLogs.date",
                                            timezone: "Asia/Kolkata"  // Your timezone
                                        }
                                    }
                                },
                                totalQcHours: { $sum: "$employee.workLogs.qcHours" },
                                totalDraftingHours: { $sum: "$employee.workLogs.hours" }
                            }
                        },
                        {
                            $project: {
                                _id: 0,
                                date: "$_id.date",
                                totalQcHours: 1,
                                totalDraftingHours: 1
                            }
                        },
                        {
                            $sort: { "date": 1 }
                        }
                    ],

                    departmentHoursByDate: [
                        {
                            $group: {
                                _id: {
                                    clientDepartment: "$project.clientDepartment",
                                    // ✅ FIXED: Added timezone parameter
                                    date: {
                                        $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: "$employee.workLogs.date",
                                            timezone: "Asia/Kolkata"  // Your timezone
                                        }
                                    }
                                },
                                clientName: { $first: "$project.clientName" },
                                qcHours: { $sum: "$employee.workLogs.qcHours" },
                                draftingHours: { $sum: "$employee.workLogs.hours" }
                            }
                        },
                        {
                            $group: {
                                _id: "$_id.clientDepartment",
                                clientName: { $first: "$clientName" },
                                dates: {
                                    $push: {
                                        date: "$_id.date",
                                        qcHours: "$qcHours",
                                        draftingHours: "$draftingHours"
                                    }
                                }
                            }
                        },
                        {
                            $addFields: {
                                totalQcHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.qcHours" } } },
                                totalDraftingHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.draftingHours" } } }
                            }
                        },
                        {
                            $project: {
                                department: "$_id",
                                clientName: 1,
                                dates: 1,
                                totalQcHours: 1,
                                totalDraftingHours: 1
                            }
                        },
                        {
                            $sort: { department: 1 }
                        }
                    ]
                }
            }
        ]);

        if (!report || report.length === 0) {
            return { message: 'No completed tasks found' };
        }

        return {
            message: 'Completed tasks retrieved successfully',
            report,
            noOfRecord: report.length,
            taskType: 'Completed'
        };

    } catch (error) {
        console.log("got some errors======>", error);
        return { message: 'Something went wrong', error };
    }
}



// new code


export const getDepartmentStatistics = async (body: any) => {
    try {
        const department = body.department; // Assume user selects a specific department

        // Get employee count by gender and department
        const employeeStats = await Employee.aggregate([
            { $match: { department, isDeleted: false } },
            {
                $group: {
                    _id: "$department",
                    totalEmployees: { $sum: 1 },
                    maleCount: { $sum: { $cond: [{ $eq: ["$gender", "male"] }, 1, 0] } },
                    femaleCount: { $sum: { $cond: [{ $eq: ["$gender", "female"] }, 1, 0] } }
                }
            }
        ]);

        // Get projects in this department and their statuses
        const projectStats = await Project.aggregate([
            { $match: { department, isDeleted: false } },
            {
                $group: {
                    _id: "$department",
                    totalProjects: { $sum: 1 },
                    completedProjects: {
                        $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] }
                    },
                    pendingProjects: {
                        $sum: { $cond: [{ $eq: ["$status", "Pending"] }, 1, 0] }
                    }
                }
            }
        ]);

        if (!employeeStats || !projectStats) {
            return { message: 'Something went wrong' };
        } else if (employeeStats.length === 0 || projectStats.length === 0) {
            return { message: 'No record found' };
        }

        return {
            message: 'Successful',
            report: [
                { employeeStats: employeeStats[0] }, // Only one department result
                { projectStats: projectStats[0], } // Only one department result
            ],
            noOfRecord: [
                { employeeNoOfRecord: employeeStats.length },
                { projectNoOfRecord: projectStats.length },
            ]
        };
    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
};

export const getTaskProgressReport = async (body: any) => {
    try {
        const projectId = body.projectId; // Filter by a specific project if needed

        // Get tasks related to the project and count them by status
        const taskStats = await Task.aggregate([
            { $match: { "project._id": projectId, status: { $ne: "Deleted" } } },
            {
                $group: {
                    _id: "$project.name", // Group by project name
                    totalTasks: { $sum: 1 },
                    completedTasks: { $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] } },
                    pendingTasks: { $sum: { $cond: [{ $eq: ["$status", "Pending"] }, 1, 0] } }
                }
            }
        ]);

        if (!taskStats) {
            return { message: 'Something went wrong' };
        } else if (taskStats.length === 0) {
            return { message: 'No record found' };
        }

        return {
            message: 'Successful',
            report: taskStats[0], // Only one project result
            noOfRecord: taskStats[0].length
        };
    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
};

export const getTodaysLeaveReport = async () => {
    try {
        const today = new Date(); // Get today's date
        const startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate()); // Set start date to today's date
        const endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1); // Set end date to tomorrow's date

        const leaveStats = await Leave.aggregate([
            {
                $match: {
                    from: { $gte: startDate, $lt: endDate },
                    isDeleted: false
                }
            },
            {
                $group: {
                    _id: 0,
                    todaysLeave: { $sum: { $cond: [{ $eq: ["$status", "Approved"] }, 1, 0] } }
                }
            }
        ]);

        // console.log('eaaaaaaaaaaaaaaa ',leaveStats.length)

        if (!leaveStats) {
            return { message: 'Something went wrong' };
        } else if (leaveStats.length === 0) {
            return { message: 'No record found' };
        }

        return {
            message: "Successful",
            report: leaveStats[0],
            noOfRecord: leaveStats[0].length
        };
    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
};






interface ProcessedLeave {
    employeeId: any;
    employeeName: string;
    department: string;
    leaveDate: string;
    leaveType: string;
    fromDate: string;
    toDate: string;
    description?: string;
}

interface DepartmentLeaveData {
    leaveHours: number;
    leaveCount: number;
    employees: Array<{
        name: string;
        employeeId: string;
        leaveType: string;
        fromDate: string;
        toDate: string;
        description?: string;
    }>;
}

interface TotalLeaveData {
    totalLeaveHours: number;
    totalLeaveCount: number;
}

export const getLeavesReport = async (body: any) => {
    try {
        const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = body;
        let matchCondition: any = {
            isDeleted: false,
            status: "Approved",
            from: { $ne: null },
            to: { $ne: null }
        };

        // Add date filtering
        if (startMonth && endMonth) {
            const startDate = moment().month(startMonth - 1).startOf('month').toDate();
            const endDate = moment().month(endMonth - 1).endOf('month').toDate();
            matchCondition.$or = [
                { from: { $lte: endDate }, to: { $gte: startDate } }
            ];
        } else if (startYear && endYear) {
            const startDate = moment().year(startYear).startOf('year').toDate();
            const endDate = moment().year(endYear).endOf('year').toDate();
            matchCondition.$or = [
                { from: { $lte: endDate }, to: { $gte: startDate } }
            ];
        } else if (startWeek && endWeek) {
            const startDate = moment().week(startWeek).startOf('week').toDate();
            const endDate = moment().week(endWeek).endOf('week').toDate();
            matchCondition.$or = [
                { from: { $lte: endDate }, to: { $gte: startDate } }
            ];
        }

        // Get all leave records with populated employee data including department
        const leaveRecords = await Leave.find(matchCondition)
            .populate({
                path: 'employeeId',
                select: 'firstName lastName department employeeId email',
                model: Employee
            })
            .lean();

        console.log('📊 Found leave records:', leaveRecords.length);

        // Process leave records to generate individual date entries
        const processedLeaves: ProcessedLeave[] = [];

        leaveRecords.forEach((leave, index) => {
            // Null safety checks
            if (!leave.from || !leave.to || !leave.employeeId) {
                console.log(`⚠️ Skipping invalid leave record at index ${index}:`, {
                    hasFrom: !!leave.from,
                    hasTo: !!leave.to,
                    hasEmployeeId: !!leave.employeeId
                });
                return; // Skip invalid records
            }

            const fromDate = moment(leave.from);
            const toDate = moment(leave.to);

            // Ensure fromDate is not after toDate
            if (fromDate.isAfter(toDate)) {
                console.log(`⚠️ Skipping invalid date range at index ${index}:`, {
                    from: fromDate.format('YYYY-MM-DD'),
                    to: toDate.format('YYYY-MM-DD')
                });
                return; // Skip invalid date ranges
            }

            // Type assertion for populated employee
            const employee = leave.employeeId as any;

            // Get department from populated employee data
            const employeeDepartment = employee.department || 'No Department';
            const employeeName = leave.employeeName || `${employee.firstName || ''} ${employee.lastName || ''}`.trim() || 'Unknown Employee';

            console.log(`👤 Processing employee: ${employeeName}, Department: ${employeeDepartment}`);

            // Generate all dates between from and to (inclusive)
            let currentDate = fromDate.clone();
            while (currentDate.isSameOrBefore(toDate)) {
                processedLeaves.push({
                    employeeId: employee,
                    employeeName: employeeName,
                    department: employeeDepartment,
                    leaveDate: currentDate.format('YYYY-MM-DD'),
                    leaveType: leave.type,
                    fromDate: fromDate.format('YYYY-MM-DD'),
                    toDate: toDate.format('YYYY-MM-DD'),
                    description: leave.description || 'No description'
                });
                currentDate.add(1, 'day');
            }
        });

        console.log('📋 Total processed leave days:', processedLeaves.length);

        // Group by department and date
        const departmentLeaves: Record<string, Record<string, DepartmentLeaveData>> = {};
        const totalLeavesByDate: Record<string, TotalLeaveData> = {};

        processedLeaves.forEach(leave => {
            const dept = leave.department;
            const date = leave.leaveDate;

            // Department grouping
            if (!departmentLeaves[dept]) {
                departmentLeaves[dept] = {};
            }
            if (!departmentLeaves[dept][date]) {
                departmentLeaves[dept][date] = {
                    leaveHours: 0,
                    leaveCount: 0,
                    employees: []
                };
            }

            departmentLeaves[dept][date].leaveHours += 9; // 9 hours per person per day
            departmentLeaves[dept][date].leaveCount += 1;
            departmentLeaves[dept][date].employees.push({
                name: leave.employeeName,
                employeeId: typeof leave.employeeId === 'object'
                    ? (leave.employeeId.employeeId || leave.employeeId._id)
                    : leave.employeeId,
                leaveType: leave.leaveType,
                fromDate: leave.fromDate,
                toDate: leave.toDate,
                description: leave.description
            });

            // Total by date
            if (!totalLeavesByDate[date]) {
                totalLeavesByDate[date] = {
                    totalLeaveHours: 0,
                    totalLeaveCount: 0
                };
            }
            totalLeavesByDate[date].totalLeaveHours += 9;
            totalLeavesByDate[date].totalLeaveCount += 1;
        });

        console.log('🏢 Departments found:', Object.keys(departmentLeaves));

        // Convert to required format
        const departmentLeavesArray = Object.keys(departmentLeaves).map(dept => ({
            department: dept,
            dateData: Object.keys(departmentLeaves[dept]).map(date => ({
                date,
                ...departmentLeaves[dept][date]
            })).sort((a, b) => a.date.localeCompare(b.date)), // Sort dates
            totalLeaveHours: Object.values(departmentLeaves[dept])
                .reduce((sum: number, dayData: DepartmentLeaveData) => sum + dayData.leaveHours, 0)
        })).sort((a, b) => a.department.localeCompare(b.department));

        const totalLeavesByDateArray = Object.keys(totalLeavesByDate).map(date => ({
            date,
            ...totalLeavesByDate[date]
        })).sort((a, b) => a.date.localeCompare(b.date));

        console.log('✅ Report generated successfully:', {
            departments: departmentLeavesArray.length,
            totalDays: totalLeavesByDateArray.length
        });

        return {
            message: 'Leaves data retrieved successfully',
            data: {
                departmentLeaves: departmentLeavesArray,
                totalLeavesByDate: totalLeavesByDateArray,
                summary: {
                    totalDepartments: departmentLeavesArray.length,
                    totalLeaveDays: totalLeavesByDateArray.length,
                    totalLeaveHours: totalLeavesByDateArray.reduce((sum, day) => sum + day.totalLeaveHours, 0),
                    totalLeaveCount: totalLeavesByDateArray.reduce((sum, day) => sum + day.totalLeaveCount, 0)
                }
            },
            noOfRecord: departmentLeavesArray.length
        };

    } catch (error: any) {
        console.error('❌ Leaves API Error:', error);
        return {
            message: 'Something went wrong',
            error: error.message,
            data: {
                departmentLeaves: [],
                totalLeavesByDate: [],
                summary: {
                    totalDepartments: 0,
                    totalLeaveDays: 0,
                    totalLeaveHours: 0,
                    totalLeaveCount: 0
                }
            }
        };
    }
}








export const getEmployeeTotalLeaves = async (employeeId: string) => {
    try {
        const leaveStats = await Leave.aggregate([
            {
                $match: {
                    employeeId: new mongoose.Types.ObjectId(employeeId), // Convert to Mongoose ObjectId
                    isDeleted: false // Exclude deleted leaves
                }
            },
            {
                $project: {
                    _id: 0,
                    daysTaken: {
                        $add: [
                            { $subtract: [{ $dayOfYear: "$to" }, { $dayOfYear: "$from" }] },
                            1 // Include the starting day
                        ]
                    }
                }
            },
            {
                $group: {
                    _id: employeeId,
                    totalLeaveDays: { $sum: "$daysTaken" } // Sum up all leave days
                }
            }
        ]);

        const totalLeaveDays = leaveStats.length > 0 ? leaveStats[0].totalLeaveDays : 0;
        const remainingLeaves = Math.max(21 - totalLeaveDays, 0); // Calculate remaining leaves (max 21 per year)
        const extraLeaves = Math.max(totalLeaveDays - 21, 0); // Calculate extra leaves if any

        return {
            message: 'Successful',
            report: {
                employeeId,
                totalLeaveDays,
                remainingLeaves,
                extraLeaves,
                hasTakenLeave: totalLeaveDays > 0
            }
        };

    } catch (error) {
        console.error(error);
        return { message: 'Something went wrong' };
    }
};
