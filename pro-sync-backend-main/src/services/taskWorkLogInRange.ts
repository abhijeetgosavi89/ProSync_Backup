import mongoose, { type PipelineStage } from "mongoose";
import Task from "../models/taskModel/task.model";

/** One flattened work-log row in a date window (matches attendance logsheet `taskLogs` shape). */
export type WorkLogFlatRow = {
  userRef: mongoose.Types.ObjectId;
  date: Date;
  hours: number;
};

/**
 * Tasks whose `employee.workLogs` fall in [start, end], flattened in the DB.
 * Shared by attendance/biometric logsheet (Phase B — same logic as previous JS loops).
 */
export async function aggregateWorkLogsInDateRange(
  start: Date,
  end: Date,
  options?: { selectedUserIds?: string[]; maxTimeMS?: number }
): Promise<WorkLogFlatRow[]> {
  const maxTimeMS = options?.maxTimeMS ?? 30000;
  const selectedRaw = options?.selectedUserIds?.filter(Boolean) ?? [];

  const pipeline: PipelineStage[] = [
    {
      $match: {
        "employee.workLogs.date": { $gte: start, $lte: end },
      },
    },
    { $unwind: { path: "$employee", preserveNullAndEmptyArrays: false } },
  ];

  if (selectedRaw.length > 0) {
    const objectIds = selectedRaw.map(
      (id) => new mongoose.Types.ObjectId(id)
    );
    pipeline.push({
      $match: { "employee._id": { $in: objectIds } },
    });
  }

  pipeline.push(
    { $unwind: { path: "$employee.workLogs", preserveNullAndEmptyArrays: false } },
    {
      $match: {
        "employee.workLogs.date": { $gte: start, $lte: end },
      },
    },
    {
      $project: {
        _id: 0,
        userRef: "$employee._id",
        date: "$employee.workLogs.date",
        hours: {
          $add: [
            { $ifNull: ["$employee.workLogs.hours", 0] },
            { $ifNull: ["$employee.workLogs.qcHours", 0] },
          ],
        },
      },
    }
  );

  const rows = await Task.aggregate(pipeline).option({ maxTimeMS });
  return rows as WorkLogFlatRow[];
}
