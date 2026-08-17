import mongoose from "mongoose";
import Employee from "../models/employeeModel/employee.model";
import Project from "../models/projectModel/project.model";
import Task from "../models/taskModel/task.model";
import { editUser } from "./userService";

interface ProjectData {
  projectDate?: Date;
  projectName?: string;
  projectNumber?: string;
  clientName?: string;
  clientDepartment?: string;
  clientId?: string | mongoose.Types.ObjectId;
  projectType?: string;
  isDeleted?: boolean;
  createdBy?: string | mongoose.Types.ObjectId;
  updatedBy?: string | mongoose.Types.ObjectId;
}

export const getRequiredProjectFields = (data: ProjectData) => {
  const requiredFields: ProjectData = {};

  if (data.projectDate) requiredFields.projectDate = data.projectDate;
  if (data.projectName) requiredFields.projectName = data.projectName;
  if (data.projectNumber) requiredFields.projectNumber = data.projectNumber;
  if (data.clientName) requiredFields.clientName = data.clientName;
  if (data.clientDepartment) requiredFields.clientDepartment = data.clientDepartment;
  if (data.clientId) requiredFields.clientId = data.clientId;
  if (data.projectType) requiredFields.projectType = data.projectType;
  if (data.isDeleted !== undefined) requiredFields.isDeleted = data.isDeleted;

  return requiredFields;
}


// export const createProject = async (body:ProjectData) => {

//     try {
//         const checkProject = await Project.findOne({ projectNumber:body.projectNumber, projectType:body.projectType });
//         if (checkProject) {
//             return 'Project already exists';
//         }
//         const reqFields = getRequiredProjectFields(body)
//         const project = new Project({
//             ...reqFields,
//             createdAt: new Date(),
//             updatedAt: new Date()
//         });
//         await project.save();
//         if (!project) {
//             return 'Error creating project';
//         }
//         return project._id;
//     } catch (error) {
//         console.error('Error creating project:', error);
//         return 'Error creating project';
//     }
// }



// ✅ Enhanced createProject with proper createdBy/updatedBy
export const createProject = async (body: ProjectData, createdByObjectId?: any) => {
  try {
    const checkProject = await Project.findOne({
      projectNumber: body.projectNumber,
      projectType: body.projectType
    });
    if (checkProject) {
      return 'Project already exists';
    }

    const reqFields = getRequiredProjectFields(body);
    const project = new Project({
      ...reqFields,
      createdBy: createdByObjectId || body.createdBy,
      updatedBy: createdByObjectId || body.updatedBy || body.createdBy,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    await project.save();

    if (!project) {
      return 'Error creating project';
    }

    return project._id;
  } catch (error) {
    console.error('Error creating project:', error);
    return 'Error creating project';
  }
};


export const editProject = async (projectId: string, project: any) => {
  try {
    if (Object.keys(project).length === 1) {
      return 'Some fields are missing';
    }
    if (projectId.length !== 24) {
      return "Id must be of 24 character"
    }
    if (!projectId) {
      return 'Project id is missing';
    }
    const updatedProject = await Project.findByIdAndUpdate(projectId, project, { new: true });
    if (!updatedProject) {
      return 'Project not found';
    }
    return updatedProject._id;
  } catch (error) {
    console.error('Error editing project:', error);
    return 'Error editing project';
  }
}

export const removeProject = async (projectId: string, updatedBy: string) => {
  try {
    if (projectId.length !== 24) {
      return "Id must be of 24 character"
    }

    // First, find the project to get the current projectNumber
    const project = await Project.findOne({ _id: projectId });
    if (!project) {
      return 'Project not found';
    }

    // Check for existing tasks
    // Live tasks store project as a subdocument 'project' with an '_id' field
    // We strictly check for ANY task existence, as requested.
    const activeTasksCount = await Task.countDocuments({
      'project._id': projectId
    });

    if (activeTasksCount > 0) {
      return "Cannot delete project with active tasks";
    }

    // Modify projectNumber by adding '+old' suffix
    const updatedProjectNumber = `${project.projectNumber}+old`;

    // Update project with isDeleted flag and modified projectNumber
    const updatedProject = await Project.findOneAndUpdate(
      { _id: projectId },
      {
        $set: {
          isDeleted: true,
          projectNumber: updatedProjectNumber,
          updatedBy: updatedBy,
          updatedAt: new Date()
        }
      },
      { new: true }
    );

    return 'Project removed successfully';
  } catch (error) {
    console.error('Error removing project:', error);
    return 'Error removing project';
  }
}


// ============================================================================
// PROJECT LINKING - Symmetric peer-linking for project number changes
// ============================================================================

/**
 * Link two projects together (symmetric bidirectional).
 * Both projects will have each other's ID in their linkedProjectIds array.
 * This is idempotent — calling it twice has no side effect.
 */
export const linkProjects = async (
  projectIdA: string,
  projectIdB: string,
  userId?: string,
  userName?: string,
  userEmail?: string
) => {
  try {
    if (!projectIdA || !projectIdB) return 'Both project IDs are required';
    if (projectIdA === projectIdB) return 'Cannot link a project to itself';
    if (projectIdA.length !== 24 || projectIdB.length !== 24) return 'Invalid project ID format';

    const objectIdA = new mongoose.Types.ObjectId(projectIdA);
    const objectIdB = new mongoose.Types.ObjectId(projectIdB);

    // Verify both projects exist
    const [projectA, projectB] = await Promise.all([
      Project.findOne({ _id: objectIdA, isDeleted: false }),
      Project.findOne({ _id: objectIdB, isDeleted: false })
    ]);

    if (!projectA) return 'Project A not found';
    if (!projectB) return 'Project B not found';

    // Atomically add each to the other's linkedProjectIds (idempotent via $addToSet)
    await Promise.all([
      Project.updateOne({ _id: objectIdA }, { $addToSet: { linkedProjectIds: objectIdB } }),
      Project.updateOne({ _id: objectIdB }, { $addToSet: { linkedProjectIds: objectIdA } })
    ]);

    // Create audit log
    try {
      const { createAuditLog } = await import('./auditLogService');
      await createAuditLog({
        entityType: 'project',
        entityId: projectIdA,
        entityName: projectA.projectNumber,
        action: 'PROJECT_LINKED',
        actionDescription: `Project "${projectA.projectNumber}" linked to "${projectB.projectNumber}"`,
        changes: [{
          field: 'linkedProjectIds',
          fieldLabel: 'Linked Projects',
          previousValue: null,
          newValue: projectB.projectNumber,
          changeType: 'added'
        }],
        userId: userId || projectA.createdBy?.toString() || '',
        userName: userName || 'System',
        userEmail: userEmail || 'system@prosync.com',
        metadata: {
          projectId: objectIdA,
          projectName: projectA.projectNumber,
          relatedEntities: [{
            type: 'project',
            id: objectIdB,
            name: projectB.projectNumber
          }],
          notes: `Linked "${projectA.projectNumber}" ↔ "${projectB.projectNumber}"`
        }
      });
    } catch (auditError) {
      console.error('Audit log error (non-fatal):', auditError);
    }

    console.log(`🔗 Projects linked: ${projectA.projectNumber} ↔ ${projectB.projectNumber}`);
    return {
      success: true,
      projectA: { _id: projectIdA, projectNumber: projectA.projectNumber },
      projectB: { _id: projectIdB, projectNumber: projectB.projectNumber }
    };
  } catch (error) {
    console.error('Error linking projects:', error);
    return 'Error linking projects';
  }
};

/**
 * Unlink two projects (remove from each other's linkedProjectIds).
 */
export const unlinkProjects = async (
  projectIdA: string,
  projectIdB: string,
  userId?: string,
  userName?: string,
  userEmail?: string
) => {
  try {
    if (!projectIdA || !projectIdB) return 'Both project IDs are required';
    if (projectIdA.length !== 24 || projectIdB.length !== 24) return 'Invalid project ID format';

    const objectIdA = new mongoose.Types.ObjectId(projectIdA);
    const objectIdB = new mongoose.Types.ObjectId(projectIdB);

    const [projectA, projectB] = await Promise.all([
      Project.findById(objectIdA),
      Project.findById(objectIdB)
    ]);

    if (!projectA || !projectB) return 'One or both projects not found';

    // Remove each from the other's linkedProjectIds
    await Promise.all([
      Project.updateOne({ _id: objectIdA }, { $pull: { linkedProjectIds: objectIdB } }),
      Project.updateOne({ _id: objectIdB }, { $pull: { linkedProjectIds: objectIdA } })
    ]);

    // Create audit log
    try {
      const { createAuditLog } = await import('./auditLogService');
      await createAuditLog({
        entityType: 'project',
        entityId: projectIdA,
        entityName: projectA.projectNumber,
        action: 'PROJECT_UNLINKED',
        actionDescription: `Project "${projectA.projectNumber}" unlinked from "${projectB.projectNumber}"`,
        changes: [{
          field: 'linkedProjectIds',
          fieldLabel: 'Linked Projects',
          previousValue: projectB.projectNumber,
          newValue: null,
          changeType: 'removed'
        }],
        userId: userId || '',
        userName: userName || 'System',
        userEmail: userEmail || 'system@prosync.com',
        metadata: {
          projectId: objectIdA,
          projectName: projectA.projectNumber,
          relatedEntities: [{
            type: 'project',
            id: objectIdB,
            name: projectB.projectNumber
          }],
          notes: `Unlinked "${projectA.projectNumber}" from "${projectB.projectNumber}"`
        }
      });
    } catch (auditError) {
      console.error('Audit log error (non-fatal):', auditError);
    }

    console.log(`🔓 Projects unlinked: ${projectA.projectNumber} ↔ ${projectB.projectNumber}`);
    return { success: true };
  } catch (error) {
    console.error('Error unlinking projects:', error);
    return 'Error unlinking projects';
  }
};

/**
 * Unlink a project from its entire linked group.
 * It clears its own linkedProjectIds and removes itself from all peers' linkedProjectIds.
 */
export const unlinkProjectFromGroup = async (
  projectId: string,
  userId?: string,
  userName?: string,
  userEmail?: string
) => {
  try {
    if (!projectId || projectId.length !== 24) return 'Invalid project ID format';

    const objId = new mongoose.Types.ObjectId(projectId);
    const Project = (await import('../models/projectModel/project.model')).default;
    const project = await Project.findById(objId);
    if (!project) return 'Project not found';

    const linkedIds = project.linkedProjectIds || [];
    if (linkedIds.length === 0) return { success: true, message: 'Project was not linked to any group' };

    // Remove this project from all its peers
    await Project.updateMany(
      { _id: { $in: linkedIds } },
      { $pull: { linkedProjectIds: objId } }
    );

    // Clear its own linked array
    await Project.updateOne({ _id: objId }, { $set: { linkedProjectIds: [] } });

    // Create audit log
    try {
      const { createAuditLog } = await import('./auditLogService');
      await createAuditLog({
        entityType: 'project',
        entityId: projectId,
        entityName: project.projectNumber,
        action: 'PROJECT_UNLINKED',
        actionDescription: `Project "${project.projectNumber}" unlinked from ${linkedIds.length} peers`,
        changes: [{
          field: 'linkedProjectIds',
          fieldLabel: 'Linked Projects',
          previousValue: `${linkedIds.length} peers`,
          newValue: '0 peers',
          changeType: 'removed'
        }],
        userId: userId || '',
        userName: userName || 'System',
        userEmail: userEmail || 'system@prosync.com',
        metadata: {
          projectId: objId,
          projectName: project.projectNumber,
          notes: `Unlinked "${project.projectNumber}" from entire group.`
        }
      });
    } catch (auditError) {
      console.error('Audit log error (non-fatal):', auditError);
    }

    console.log(`🔓 Project unlinked from all peers: ${project.projectNumber}`);
    return { success: true };
  } catch (error) {
    console.error('Error unlinking project from group:', error);
    return 'Error unlinking project from group';
  }
};

/**
 * Get all linked project IDs for a given project (including itself).
 * Walks the linkedProjectIds graph one level deep (sufficient for peer-links).
 */
export const getLinkedProjectIds = async (projectId: string): Promise<string[]> => {
  try {
    if (!projectId || projectId.length !== 24) return [projectId];

    const project = await Project.findById(projectId).lean();
    if (!project) return [projectId];

    const linked = (project as any).linkedProjectIds || [];
    const allIds = [projectId, ...linked.map((id: any) => id.toString())];

    // Deduplicate
    return [...new Set(allIds)];
  } catch (error) {
    console.error('Error getting linked project IDs:', error);
    return [projectId];
  }
};

/**
 * Get all linked projects with their details for a given project.
 */
export const getLinkedProjects = async (projectId: string) => {
  try {
    if (!projectId || projectId.length !== 24) return [];

    const project = await Project.findById(projectId).lean();
    if (!project) return [];

    const linked = (project as any).linkedProjectIds || [];
    if (linked.length === 0) return [];

    const linkedProjects = await Project.find({
      _id: { $in: linked },
      isDeleted: false
    }).lean();

    return linkedProjects;
  } catch (error) {
    console.error('Error getting linked projects:', error);
    return [];
  }
};

export const getProjectById = async (projectId: string) => {
  try {
    if (projectId.length !== 24) {
      return "Id must be of 24 character"
    }
    const project = await Project.findOne({ _id: projectId, isDeleted: false });
    if (!project) {
      return 'Project not found';
    }
    return project;
  } catch (error) {
    console.error('Error fetching project:', error);
    return 'Error fetching project';
  }
}

export const getAllProjects = async (assignedClients?: string[]) => {
  try {
    const filter: any = { isDeleted: false };
    if (assignedClients && assignedClients.length > 0) {
      filter.clientName = { $in: assignedClients };
    }
    const projects = await Project.find(filter).sort({ clientName: -1 });
    if (!projects) {
      return 'No projects found';
    }
    return {
      projects,
      noOfRecord: projects.length,
    };
  } catch (error) {
    console.error('Error fetching projects:', error);
    return 'Error fetching projects';
  }
}

// Live Projects Functions
export const getAllLiveProjects_V2 = async (
  page: number = 1,
  limit: number = 10,
  search: string = '',
  filter: string = 'active',
  groupBy: string = '',
  clientFilter: string = '',
  sortBy: string = 'clientName',
  sortOrder: string = 'asc',
  assignedClients?: string[]
) => {
  try {
    const skip = (page - 1) * limit;
    let matchCondition: any = {};

    // Build search condition for live projects
    if (search && search.trim() !== '') {
      matchCondition.$or = [
        { projectNumber: { $regex: search, $options: 'i' } },
        { projectName: { $regex: search, $options: 'i' } },
        { clientName: { $regex: search, $options: 'i' } },
        { clientDepartment: { $regex: search, $options: 'i' } },
        { projectType: { $regex: search, $options: 'i' } },
      ];
    }

    // Apply filter based on status
    switch (filter) {
      case 'active':
        matchCondition.isDeleted = { $ne: true };
        break;
      case 'deleted':
        matchCondition.isDeleted = true;
        break;
      case 'all':
      default:
        // No additional filter for 'all'
        break;
    }

    // Apply client filter if specified
    if (clientFilter && clientFilter.trim() !== '') {
      matchCondition.clientName = clientFilter;
    }

    // Apply restricted client scope for Admins
    if (assignedClients && assignedClients.length > 0) {
      if (matchCondition.clientName) {
        // If clientFilter is also set, only allow it if it's in assignedClients
        if (!assignedClients.includes(matchCondition.clientName)) {
           matchCondition.clientName = { $in: [] }; // Force empty result
        }
      } else {
        matchCondition.clientName = { $in: assignedClients };
      }
    }

    if (groupBy && groupBy !== '') {
      // Grouped response for live projects
      let groupField: string;
      switch (groupBy) {
        case 'client':
          groupField = '$clientName';
          break;
        case 'department':
          groupField = '$clientDepartment';
          break;
        case 'projectType':
          groupField = '$projectType';
          break;
        default:
          groupField = '$clientName';
      }

      const groupedData = await Project.aggregate([
        { $match: matchCondition },
        {
          $group: {
            _id: groupField,
            projects: { $push: '$$ROOT' },
            count: { $sum: 1 }
          }
        },
        {
          $project: {
            groupName: '$_id',
            projects: 1,
            count: 1,
            _id: 0
          }
        },
        { $sort: { groupName: 1 } }
      ]);

      const totalProjects = groupedData.reduce((sum: number, group: any) => sum + group.count, 0);

      return {
        success: true,
        grouped: true,
        groupBy,
        data: groupedData,
        pagination: {
          totalGroups: groupedData.length,
          totalItems: totalProjects
        }
      };
    } else {
      // Regular paginated response for live projects
      const totalCount = await Project.countDocuments(matchCondition);

      // Build dynamic sort object
      let sortObject: any = {};
      const order = sortOrder === 'desc' ? -1 : 1;

      switch (sortBy) {
        case 'projectNumber':
          sortObject.projectNumber = order;
          break;
        case 'projectName':
          sortObject.projectName = order;
          break;
        case 'clientName':
          sortObject.clientName = order;
          sortObject.projectName = 1; // Secondary sort
          break;
        case 'projectDate':
          sortObject.projectDate = order;
          break;
        default:
          // Default sort by client name then project name
          sortObject.clientName = 1;
          sortObject.projectName = 1;
      }

      const projects = await Project.find(matchCondition)
        .populate('clientId', 'name')
        .populate('createdBy', 'firstName lastName')
        .sort(sortObject)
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
          hasPreviousPage: page > 1
        }
      };
    }

  } catch (error) {
    console.error('Error in getAllLiveProjects_V2:', error);
    throw error;
  }
};


interface BulkProjectData {
  projectDate?: Date;
  projectName: string;
  projectNumber: string;
  clientName: string;
  clientDepartment?: string;
  clientId?: mongoose.Types.ObjectId;
  projectType: string;
}

interface BulkProjectResult {
  successful: any[];
  failed: any[];
  duplicates: any[];
  summary: {
    total: number;
    created: number;
    failed: number;
    duplicates: number;
  };
}

// ✅ NEW: Bulk Create Projects Service
export const bulkCreateProjects = async (
  projects: BulkProjectData[],
  createdBy: string,
  skipDuplicates: boolean = true
): Promise<BulkProjectResult | string> => {
  try {
    // ✅ Validate each project data
    const validationErrors: string[] = [];

    projects.forEach((project, index) => {
      const requiredFields = ['projectName', 'projectNumber', 'clientName', 'projectType'];
      const missingFields = requiredFields.filter(field => !project[field as keyof BulkProjectData]);

      if (missingFields.length > 0) {
        validationErrors.push(`Project ${index + 1}: Missing fields - ${missingFields.join(', ')}`);
      }

      // Validate projectNumber format (if you have specific requirements)
      if (project.projectNumber && project.projectNumber.length < 1) {
        validationErrors.push(`Project ${index + 1}: Project number must be at least 1 characters`);
      }

      // Validate projectName length
      if (project.projectName && project.projectName.length < 1) {
        validationErrors.push(`Project ${index + 1}: Project name must be at least 1 characters`);
      }
    });

    if (validationErrors.length > 0) {
      console.error('Validation errors:', validationErrors);
      return 'Validation errors found';
    }

    // ✅ Initialize results
    const results: BulkProjectResult = {
      successful: [],
      failed: [],
      duplicates: [],
      summary: {
        total: projects.length,
        created: 0,
        failed: 0,
        duplicates: 0,
      }
    };

    // ✅ Check for existing projects in bulk
    const projectCombinations = projects.map(p => ({
      projectNumber: p.projectNumber,
      projectType: p.projectType
    }));

    const existingProjects = await Project.find({
      $or: projectCombinations.map(combo => ({
        projectNumber: combo.projectNumber,
        projectType: combo.projectType
      }))
    }, { projectNumber: 1, projectType: 1 }).lean();

    const existingCombos = new Set(
      existingProjects.map(p => `${p.projectNumber}|${p.projectType}`)
    );

    const createdByObjectId = new mongoose.Types.ObjectId(createdBy);

    // ✅ Process each project
    for (let i = 0; i < projects.length; i++) {
      const projectData = projects[i];

      try {
        const comboKey = `${projectData.projectNumber}|${projectData.projectType}`;

        // Check for duplicate
        if (existingCombos.has(comboKey)) {
          if (skipDuplicates) {
            results.duplicates.push({
              index: i + 1,
              projectNumber: projectData.projectNumber,
              projectType: projectData.projectType,
              reason: "Project with same number and type already exists",
              projectData: projectData
            });
            results.summary.duplicates++;
            continue;
          } else {
            results.failed.push({
              index: i + 1,
              projectNumber: projectData.projectNumber,
              projectType: projectData.projectType,
              reason: "Project with same number and type already exists",
              projectData: projectData
            });
            results.summary.failed++;
            continue;
          }
        }

        // ✅ Prepare project data with proper fields
        const projectBody = {
          ...projectData,
          isDeleted: false,
          createdBy: createdByObjectId,
          updatedBy: createdByObjectId
        };

        // ✅ Create single project
        const createdProjectId = await createProject(projectBody, createdByObjectId);

        if (typeof createdProjectId === 'string' && createdProjectId.includes('Error')) {
          results.failed.push({
            index: i + 1,
            projectNumber: projectData.projectNumber,
            reason: createdProjectId,
            projectData: projectData
          });
          results.summary.failed++;
          continue;
        }

        // ✅ Add to successful results
        results.successful.push({
          index: i + 1,
          projectId: createdProjectId,
          projectNumber: projectData.projectNumber,
          projectName: projectData.projectName,
          projectData: projectData
        });

        results.summary.created++;

        // Add to existing combos to prevent duplicates in same batch
        existingCombos.add(comboKey);

      } catch (error: any) {
        console.error(`Error creating project ${i + 1}:`, error);
        results.failed.push({
          index: i + 1,
          projectNumber: projectData.projectNumber,
          reason: error.message,
          projectData: projectData
        });
        results.summary.failed++;
      }
    }

    if (results.summary.total === 0) {
      return 'No valid projects to process';
    }

    return results;

  } catch (error: any) {
    console.error('Error in bulk project creation:', error);
    return 'Error in bulk project creation';
  }
};
