import mongoose, { type PipelineStage } from "mongoose";
import Task from "../models/taskModel/task.model";
import ITTask from "../models/taskModel/it.task.model";

/** One work-log row from a matched task (range-filtered to the requested window). */
export type EmployeeLogSheetWorkRow = {
  taskId: mongoose.Types.ObjectId;
  empId: mongoose.Types.ObjectId;
  wlDate: Date | null;
  wlHours: number;
  wlQcHours: number;
  project: unknown;
  scheduleType?: string;
};

export type EmployeeLogSheetTaskSummary = {
  _id: mongoose.Types.ObjectId;
  draftingHours: number;
  qcHours: number;
  project: unknown;
  employee?: any[];
  empWorkLogSum: number;
};

/**
 * Single round-trip: employee IDs on matched tasks, flattened worklog rows for daily stats,
 * and per-task hour totals for debug/mismatch logs (Phase B — employee log sheet).
 *
 * DESIGN: Tasks can span multiple days. `workLogs.date` is the authoritative source for
 * WHICH day each employee worked. `assignedDate` on the task is just a creation/start date
 * and is NOT used to determine per-employee per-day hours.
 *
 * IST BUFFER: The match window is expanded by ±6h so that worklogs stored just before
 * UTC midnight (e.g., 00:01 IST = 18:31 previous day UTC) are pulled in. The downstream
 * IST conversion places them on the correct calendar date.
 */
export async function aggregateEmployeeLogSheetPayload(
  start: Date,
  end: Date,
  maxTimeMS: number = 45000,
  options?: { assignedClients?: string[]; requesterId?: string }
): Promise<{
  employeeIds: mongoose.Types.ObjectId[];
  workRows: EmployeeLogSheetWorkRow[];
  taskSummaries: EmployeeLogSheetTaskSummary[];
}> {
  // ✅ IST timezone buffer: expand ±6h to catch worklogs stored as prior/next UTC day
  const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
  const matchStart = new Date(start.getTime() - SIX_HOURS_MS);
  const matchEnd   = new Date(end.getTime()   + SIX_HOURS_MS);

  const matchStage: PipelineStage = {
    $match: {
      $and: [
        {
          $or: [
            { assignedDate: { $gte: matchStart, $lte: matchEnd } },
            { "employee.workLogs.date": { $gte: matchStart, $lte: matchEnd } },
          ],
        },
      ],
    },
  };

  // ✅ Restricted Admin Filter: Only show assigned clients OR tasks assigned to the admin themselves
  if (options?.assignedClients && options.assignedClients.length > 0) {
    const adminOrFilter: any[] = [
      { "project.clientName": { $in: options.assignedClients } },
    ];

    if (options.requesterId) {
      adminOrFilter.push({ "employee._id": new mongoose.Types.ObjectId(options.requesterId) });
    }

    (matchStage.$match as any).$and.push({ $or: adminOrFilter });
  }

  const pipeline: PipelineStage[] = [
    matchStage,
    {
      $facet: {
        employeeIds: [
          { $unwind: { path: "$employee", preserveNullAndEmptyArrays: false } },
          { $group: { _id: null, ids: { $addToSet: "$employee._id" } } },
        ],
        workRows: [
          { $unwind: { path: "$employee", preserveNullAndEmptyArrays: false } },
          { $unwind: { path: "$employee.workLogs", preserveNullAndEmptyArrays: false } },
          // ✅ FIX: Filter worklogs to the IST-buffered window BEFORE projecting.
          {
            $match: {
              "employee.workLogs.date": { $gte: matchStart, $lte: matchEnd },
            },
          },
          {
            $project: {
              _id: 0,
              taskId: "$_id",
              empId: "$employee._id",
              wlDate: "$employee.workLogs.date",
              wlHours: { $ifNull: ["$employee.workLogs.hours", 0] },
              wlQcHours: { $ifNull: ["$employee.workLogs.qcHours", 0] },
              project: "$project",
              scheduleType: "$scheduleType",
            },
          },
        ],
        taskSummaries: [
          {
            $project: {
              _id: 1,
              draftingHours: { $ifNull: ["$draftingHours", 0] },
              qcHours: { $ifNull: ["$qcHours", 0] },
              project: 1,
              employee: 1,
              scheduleType: 1,
              empWorkLogSum: {
                $reduce: {
                  input: { $ifNull: ["$employee", []] },
                  initialValue: 0,
                  in: {
                    $add: [
                      "$$value",
                      {
                        $reduce: {
                          input: { $ifNull: ["$$this.workLogs", []] },
                          initialValue: 0,
                          in: {
                            $add: [
                              "$$value",
                              {
                                $add: [
                                  { $ifNull: ["$$this.hours", 0] },
                                  { $ifNull: ["$$this.qcHours", 0] },
                                ],
                              },
                            ],
                          },
                        },
                      },
                    ],
                  },
                },
              },
            },
          },
        ],
      },
    },
  ];

  // ✅ Build separate pipeline for ITTask model (which doesn't have QC logs, and hardcodes project config)
  const itMatchStage: PipelineStage = {
    $match: {
      $and: [
        {
          $or: [
            { assignedDate: { $gte: matchStart, $lte: matchEnd } },
            { "employee.workLogs.date": { $gte: matchStart, $lte: matchEnd } },
          ],
        },
      ],
    },
  };

  const itPipeline: PipelineStage[] = [
    itMatchStage,
    {
      $facet: {
        employeeIds: [
          { $unwind: { path: "$employee", preserveNullAndEmptyArrays: false } },
          { $group: { _id: null, ids: { $addToSet: "$employee._id" } } },
        ],
        workRows: [
          { $unwind: { path: "$employee", preserveNullAndEmptyArrays: false } },
          { $unwind: { path: "$employee.workLogs", preserveNullAndEmptyArrays: false } },
          {
            $match: {
              "employee.workLogs.date": { $gte: matchStart, $lte: matchEnd },
            },
          },
          {
            $project: {
              _id: 0,
              taskId: "$_id",
              empId: "$employee._id",
              wlDate: "$employee.workLogs.date",
              wlHours: { $ifNull: ["$employee.workLogs.hours", 0] },
              wlQcHours: { $literal: 0 },
              project: {
                _id: "$projectId",
                projectName: "$projectName",
                clientName: { $literal: "IT" },
                projectType: { $literal: "it" },
                projectNumber: { $literal: "IT-Project" },
                isITProject: { $literal: true }
              },
              scheduleType: { $literal: "it" }
            },
          },
        ],
        taskSummaries: [
          {
            $project: {
              _id: 1,
              draftingHours: { $ifNull: ["$draftingHours", 0] },
              qcHours: { $literal: 0 },
              project: {
                _id: "$projectId",
                projectName: "$projectName",
                clientName: { $literal: "IT" },
                projectType: { $literal: "it" },
                projectNumber: { $literal: "IT-Project" },
                isITProject: { $literal: true }
              },
              employee: 1,
              scheduleType: { $literal: "it" },
              empWorkLogSum: {
                $reduce: {
                  input: { $ifNull: ["$employee", []] },
                  initialValue: 0,
                  in: {
                    $add: [
                      "$$value",
                      {
                        $reduce: {
                          input: { $ifNull: ["$$this.workLogs", []] },
                          initialValue: 0,
                          in: {
                            $add: [
                              "$$value",
                              { $ifNull: ["$$this.hours", 0] }
                            ],
                          },
                        },
                      },
                    ],
                  },
                },
              },
            },
          },
        ],
      },
    },
  ];

  const [facetArr, itFacetArr] = await Promise.all([
    Task.aggregate(pipeline).allowDiskUse(true).option({ maxTimeMS }),
    ITTask.aggregate(itPipeline).allowDiskUse(true).option({ maxTimeMS })
  ]);

  const facetResult = facetArr[0] ?? {};
  const itFacetResult = itFacetArr[0] ?? {};

  const idBucket = facetResult.employeeIds?.[0];
  const itIdBucket = itFacetResult.employeeIds?.[0];

  const employeeIdsSet = new Set<string>();
  (idBucket?.ids ?? []).forEach((id: any) => employeeIdsSet.add(id.toString()));
  (itIdBucket?.ids ?? []).forEach((id: any) => employeeIdsSet.add(id.toString()));
  const employeeIds = Array.from(employeeIdsSet).map(idStr => new mongoose.Types.ObjectId(idStr));

  const workRows = [
    ...(facetResult.workRows ?? []),
    ...(itFacetResult.workRows ?? [])
  ] as EmployeeLogSheetWorkRow[];

  const taskSummaries = [
    ...(facetResult.taskSummaries ?? []),
    ...(itFacetResult.taskSummaries ?? [])
  ] as EmployeeLogSheetTaskSummary[];

  return {
    employeeIds,
    workRows,
    taskSummaries,
  };
}
