import mongoose from "mongoose";
import Employee from "../models/employeeModel/employee.model";
import { editUser } from "./userService";
import TrainingProject from "../models/projectModel/training.project.model";
import TrainingTask from "../models/taskModel/training.task.model";

interface ProjectData {
  clientName?: string;
  clientId?: string;
  projectName?: string;
  createdBy: string;
  updatedBy: string;
  isDeleted?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const getRequiredProjectFields = (data: ProjectData) => {
  const requiredFields: ProjectData = {
    createdBy: data.createdBy,
    updatedBy: data.updatedBy || data.createdBy, // If updatedBy is not provided, use createdBy
  };

  if (data.clientName) requiredFields.clientName = data.clientName;
  if (data.clientId) requiredFields.clientId = data.clientId;
  if (data.projectName) requiredFields.projectName = data.projectName;
  if (data.clientName) requiredFields.clientName = data.clientName;

  return requiredFields;
};

export const createTrainingProject = async (body: ProjectData) => {
  try {
    const projectStatus = await TrainingProject.findOne({
      clientId: body.clientId,
      projectName: body.projectName,
    });
    if (projectStatus) {
      return "Project already exists";
    }
    const reqFields = getRequiredProjectFields(body);
    const project = new TrainingProject({
      ...reqFields,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await project.save();
    if (!project) {
      return "Error creating project";
    }
    return project._id;
  } catch (error) {
    console.error("Error creating project:", error);
    return "Error creating project";
  }
};

export const updateTrainingProject = async (
  projectId: string,
  project: any
) => {
  try {
    if (Object.keys(project).length <= 1) {
      return "Some fields are missing";
    }
    if (projectId.length !== 24) {
      return "Id must be of 24 character";
    }
    if (!projectId) {
      return "Project id is missing";
    }
    const updatedProject = await TrainingProject.findByIdAndUpdate(
      projectId,
      project,
      { new: true }
    );
    if (!updatedProject) {
      return "Project not found";
    }
    return updatedProject._id;
  } catch (error) {
    console.error("Error Updating project:", error);
    return "Error Updating project";
  }
};

export const getTrainingProjectById = async (projectId: string) => {
  try {
    if (projectId.length !== 24) {
      return "Id must be of 24 character";
    }
    const project = await TrainingProject.findOne({ _id: projectId });
    if (!project) {
      return "Project not found";
    }
    return project;
  } catch (error) {
    console.error("Error fetching project:", error);
    return "Error fetching project";
  }
};

export const getAllTrainingProjects = async () => {
  try {
    // ✅ FIXED: Filter out soft-deleted projects
    const projects = await TrainingProject.find({ isDeleted: { $ne: true } });
    if (!projects) {
      return "No projects found";
    }
    return {
      projects,
      noOfRecord: projects.length,
    };
  } catch (error) {
    console.error("Error fetching projects:", error);
    return "Error fetching projects";
  }
};

export const getAllTrainingProjects_V2 = async (
  page: number = 1,
  limit: number = 10,
  search: string = "",
  groupBy: string = ""
) => {
  try {
    const skip = (page - 1) * limit;
    let matchCondition: any = {};

    // Filter for non-deleted projects
    matchCondition.isDeleted = { $ne: true };

    // Build search condition for training projects
    if (search && search.trim() !== "") {
      matchCondition.$or = [
        { clientName: { $regex: search, $options: "i" } },
        { projectName: { $regex: search, $options: "i" } },
        { recordOwnerName: { $regex: search, $options: "i" } },
      ];
    }

    if (groupBy && groupBy !== "") {
      // Grouped response for training projects
      let groupField: string;
      switch (groupBy) {
        case "client":
          groupField = "$clientName";
          break;
        case "recordOwner":
          groupField = "$recordOwnerName";
          break;
        default:
          groupField = "$clientName";
      }

      const groupedData = await TrainingProject.aggregate([
        { $match: matchCondition },
        {
          $group: {
            _id: groupField,
            projects: { $push: "$$ROOT" },
            count: { $sum: 1 },
          },
        },
        {
          $project: {
            groupName: "$_id",
            projects: 1,
            count: 1,
            _id: 0,
          },
        },
        { $sort: { groupName: 1 } },
      ]);

      const totalProjects = groupedData.reduce(
        (sum: number, group: any) => sum + group.count,
        0
      );

      return {
        success: true,
        grouped: true,
        groupBy,
        data: groupedData,
        pagination: {
          totalGroups: groupedData.length,
          totalItems: totalProjects,
        },
      };
    } else {
      // Regular paginated response for training projects
      const totalCount = await TrainingProject.countDocuments(matchCondition);

      const projects = await TrainingProject.find(matchCondition)
        .populate("clientId", "name")
        .populate("createdBy", "firstName lastName")
        .sort({ clientName: 1, projectName: 1 })
        .skip(skip)
        .limit(limit)
        .lean();

      return {
        success: true,
        grouped: false,
        projects,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(totalCount / limit),
          totalItems: totalCount,
          itemsPerPage: limit,
          hasNextPage: page < Math.ceil(totalCount / limit),
          hasPreviousPage: page > 1,
        },
      };
    }
  } catch (error) {
    console.error("Error in getAllTrainingProjects_V2:", error);
    throw error;
  }
};

// ✅ Delete Training Project Service (Soft Delete)
export const deleteTrainingProject = async (projectId: any, deletedBy: any) => {
  try {
    if (!projectId || projectId.length !== 24) {
      return "Invalid project ID";
    }

    // Check for existing tasks
    const activeTasksCount = await TrainingTask.countDocuments({
      projectId: projectId,
      isDeleted: { $ne: true }
    });

    if (activeTasksCount > 0) {
      return "Cannot delete project with active tasks";
    }

    const deletedProject = await TrainingProject.findByIdAndUpdate(
      projectId,
      {
        isDeleted: true,
        updatedBy: deletedBy, // ✅ Added
        updatedAt: new Date(),
      },
      { new: true }
    );

    if (!deletedProject) {
      return "Project not found";
    }

    return "Project deleted successfully";
  } catch (error) {
    console.error("Error deleting training project:", error);
    return "Error deleting project";
  }
};

// ✅ Bulk Create Training Projects Service - FIXED
export const bulkCreateTrainingProjects = async (
  projects: ProjectData[],
  createdBy: string,
  skipDuplicates = true
) => {
  // Define result item types
  type DuplicateResult = {
    index: number;
    projectName: string | undefined;
    clientName: string | undefined;
    reason: string;
    projectData: ProjectData;
  };

  type FailedResult = {
    index: number;
    projectName: string | undefined;
    reason: string;
    projectData: ProjectData;
  };

  type SuccessfulResult = {
    index: number;
    projectId: string | mongoose.Types.ObjectId;
    projectName: string | undefined;
    clientName: string | undefined;
    projectData: ProjectData;
  };

  try {
    // ✅ Validation
    const validationErrors: string[] = [];
    projects.forEach((project, index) => {
      const requiredFields = ["projectName", "clientName", "clientId"];
      const missingFields = requiredFields.filter(
        (field) => !project[field as keyof ProjectData]
      );

      if (missingFields.length > 0) {
        validationErrors.push(
          `Project ${index + 1}: Missing fields - ${missingFields.join(", ")}`
        );
      }
    });

    if (validationErrors.length > 0) {
      return `Validation errors: ${validationErrors.join(", ")}`;
    }

    // ✅ Initialize results structure
    const results: {
      successful: SuccessfulResult[];
      failed: FailedResult[];
      duplicates: DuplicateResult[];
      summary: {
        total: number;
        created: number;
        failed: number;
        duplicates: number;
      };
    } = {
      successful: [],
      failed: [],
      duplicates: [],
      summary: {
        total: projects.length,
        created: 0,
        failed: 0,
        duplicates: 0,
      },
    };

    // ✅ Check for existing projects
    const existingProjects = await TrainingProject.find({
      $or: projects.map((p) => ({
        clientId: p.clientId,
        projectName: p.projectName,
        isDeleted: false,
      })),
    }).lean();

    const existingCombos = new Set(
      existingProjects.map((p) => `${p.clientId}|${p.projectName}`)
    );

    // ✅ Process each project
    for (let i = 0; i < projects.length; i++) {
      const projectData = projects[i];

      try {
        const comboKey = `${projectData.clientId}|${projectData.projectName}`;

        // ✅ Check for duplicate
        if (existingCombos.has(comboKey)) {
          if (skipDuplicates) {
            // ✅ FIXED: Add to duplicates array (not failed)
            results.duplicates.push({
              index: i + 1,
              projectName: projectData.projectName,
              clientName: projectData.clientName,
              reason: "Project already exists",
              projectData: projectData,
            });
            results.summary.duplicates++;
            continue;
          } else {
            // ✅ Add to failed array if not skipping duplicates
            results.failed.push({
              index: i + 1,
              projectName: projectData.projectName,
              reason: "Project already exists",
              projectData: projectData,
            });
            results.summary.failed++;
            continue;
          }
        }

        // ✅ FIXED: Create project with proper data structure
        const projectBody: ProjectData = {
          projectName: projectData.projectName,
          clientName: projectData.clientName,
          clientId: projectData.clientId,
          createdBy,
          updatedBy: createdBy,
        };

        // ✅ Create single project
        const createdProjectId = await createTrainingProject(projectBody);

        // ✅ FIXED: Check if project creation failed
        if (
          typeof createdProjectId === "string" &&
          createdProjectId.includes("Error")
        ) {
          results.failed.push({
            index: i + 1,
            projectName: projectData.projectName,
            reason: createdProjectId,
            projectData: projectData,
          });
          results.summary.failed++;
          continue;
        }

        // ✅ FIXED: Add to successful results
        results.successful.push({
          index: i + 1,
          projectId: createdProjectId,
          projectName: projectData.projectName,
          clientName: projectData.clientName,
          projectData: projectData,
        });

        results.summary.created++;
        existingCombos.add(comboKey);

      } catch (error: any) {
        console.error(`Error creating project ${i + 1}:`, error);
        results.failed.push({
          index: i + 1,
          projectName: projectData.projectName,
          reason: error.message || "Unknown error occurred",
          projectData: projectData,
        });
        results.summary.failed++;
      }
    }

    return results;

  } catch (error: any) {
    console.error("Error in bulk training project creation:", error);
    return "Error in bulk training project creation";
  }
};
