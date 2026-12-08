import Error from "../models/errorModel/errorModel"
import ErrorCategory from "../models/errorCategoryModel/errorCategory.model"

/**
 * What a picker for NEW errors may offer: not deleted, not disabled, and not in a disabled category.
 * Errors already recorded on tasks are never filtered by this (reports and stats read them by code).
 */
export async function selectableErrorCondition() {
  const off: any[] = await ErrorCategory.find({ isActive: false }, { _id: 1 }).lean();
  return {
    isDeleted: { $ne: true },
    isActive: { $ne: false },
    ...(off.length ? { category: { $nin: off.map((c) => c._id) } } : {}),
  } as any;
}

/** Of these error codes, the ones that exist in the catalog but are disabled (or in a disabled category) right now. */
export async function disabledErrorCodes(codes: string[]): Promise<string[]> {
  const uniq = [...new Set(codes.map((c) => String(c || "").trim().toUpperCase()).filter(Boolean))];
  if (!uniq.length) return [];
  const ok: any[] = await Error.find({ errorTypeId: { $in: uniq }, ...(await selectableErrorCondition()) }, { errorTypeId: 1 }).lean();
  const okSet = new Set(ok.map((e) => String(e.errorTypeId).toUpperCase()));
  const known: any[] = await Error.find({ errorTypeId: { $in: uniq }, isDeleted: { $ne: true } }, { errorTypeId: 1 }).lean();
  // unknown codes (older free-typed ones) are left alone; only known-but-not-selectable codes are refused
  return known.map((e) => String(e.errorTypeId).toUpperCase()).filter((c) => !okSet.has(c));
}

/** Disable / enable one catalog error. Nothing recorded on tasks changes. */
export async function setErrorActive(errorId: string, on: boolean, by?: string) {
  if (!errorId || errorId.length !== 24) return null;
  return Error.findByIdAndUpdate(
    errorId,
    on ? { isActive: true, disabledAt: null, disabledBy: null, updatedAt: new Date() } : { isActive: false, disabledAt: new Date(), disabledBy: by || null, updatedAt: new Date() },
    { new: true }
  );
}


const getColor = (type: string) => {
  const baseType = type.replace(/[0-9]/g, '').toLowerCase();
  switch (baseType) {
    case 'n':
      return '#008000'; // green
    case 'e':
    case 's-el':
      return '#800080'; // purple
    case 'sd':
    case 's-sd':
      return '#A52A2A'; // brown
    case 'l':
    case 's-l':
      return '#FFC0CB'; // pink
    case 'p':
      return '#808080'; // grey
    case 'g':
    case 's-g':
      return '#654321'; // dark brown
    case 'mw':
      return '#4B0082'; // indigo
    case 'str':
      return '#DAA520'; // light golden
    default:
      return '#DB5D08'; // default color (black)

  }
}

export const addError = async (body: any, createdBy?: string) => {
  try {
    const { errorTypeId, description, category } = body;
    if (!errorTypeId || !description) {
      return 'Error Type ID and Description are required';
    }

    const errorStatus = await Error.find({ errorTypeId, isDeleted: false });
    if (errorStatus.length > 0) {
      console.log(errorStatus)
      return 'Error already exists';
    } else {
      let textColor = "";
      if (body.textColor) {
        textColor = body.textColor
      } else {
        textColor = getColor(errorTypeId)
      }

      const errorObj = new Error({
        description,
        errorTypeId,
        textColor,
        category: category || undefined, // Optional - shows as "Uncategorized" if not set
        createdBy: createdBy || body.createdBy,
        updatedBy: createdBy || body.updatedBy || body.createdBy,
        createdAt: new Date(),
        updatedAt: new Date(),
        isDeleted: false
      })

      await errorObj.save();
      if (!errorObj) {
        return "Error creating error"
      }
      return errorObj._id;
    }
  } catch (error) {
    console.log("Error adding error in service", error)
    return "Error creating error";
  }
}

// export const editError = async (errorId: string, error: any) => {
//     try {
//         if (Object.keys(error).length === 1) {
//             return 'Some fields are missing';
//         }
//         if (errorId.length !== 24) {
//             return "Id must be of 24 character"
//         }
//         // let textColor = "";
//         //     if (error.textColor) {
//         //         textColor = body.textColor
//         //     } else {
//         //         textColor = getColor(errorTypeId)
//         //     }
//         const updatedError = await Error.findByIdAndUpdate(errorId, error, { new: true });
//         if (!updatedError) {
//             return 'Error not Saved';
//         }
//         return updatedError._id;
//     } catch (error) {
//         console.error('Error editing error:', error);
//         return 'Error editing error';
//     }
// }


export const getAllErrors_V2 = async (
  page: number = 1,
  limit: number = 10,
  search: string = '',
  filter: string = 'active',
  groupBy: string = ''
) => {
  try {
    const skip = (page - 1) * limit;
    let matchCondition: any = {};

    // Build search condition
    if (search && search.trim() !== '') {
      matchCondition.$or = [
        { errorTypeId: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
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
      case 'selectable':
        // for adding errors to tasks: hides disabled errors and errors of disabled categories
        Object.assign(matchCondition, await selectableErrorCondition());
        break;
      case 'all':
      default:
        // No additional filter for 'all'
        break;
    }

    if (groupBy === 'errorCode' || groupBy === 'category') {
      // Grouped response
      if (groupBy === 'category') {
        // Category-based grouping with lookup
        const groupedData = await Error.aggregate([
          { $match: matchCondition },
          {
            $lookup: {
              from: 'errorcategories',
              localField: 'category',
              foreignField: '_id',
              as: 'categoryInfo'
            }
          },
          {
            $addFields: {
              categoryName: {
                $ifNull: [
                  { $arrayElemAt: ['$categoryInfo.name', 0] },
                  'Uncategorized'
                ]
              },
              categoryColor: {
                $ifNull: [
                  { $arrayElemAt: ['$categoryInfo.color', 0] },
                  '#6B7280'
                ]
              },
              categoryCode: {
                $ifNull: [
                  { $arrayElemAt: ['$categoryInfo.code', 0] },
                  'UNCAT'
                ]
              }
            }
          },
          {
            $group: {
              _id: '$categoryName',
              errors: { $push: '$$ROOT' },
              count: { $sum: 1 },
              categoryColor: { $first: '$categoryColor' },
              categoryCode: { $first: '$categoryCode' }
            }
          },
          {
            $project: {
              groupName: '$_id',
              errors: 1,
              count: 1,
              categoryColor: 1,
              categoryCode: 1,
              _id: 0
            }
          },
          { $sort: { groupName: 1 } }
        ]);

        const totalGroups = groupedData.length;

        return {
          success: true,
          grouped: true,
          groupBy,
          data: groupedData,
          pagination: {
            totalGroups,
            totalItems: groupedData.reduce((sum: number, group: any) => sum + group.count, 0)
          }
        };
      } else {
        // ErrorCode grouping
        const groupedData = await Error.aggregate([
          { $match: matchCondition },
          {
            $group: {
              _id: '$errorTypeId',
              errors: { $push: '$$ROOT' },
              count: { $sum: 1 }
            }
          },
          {
            $project: {
              groupName: '$_id',
              errors: 1,
              count: 1,
              _id: 0
            }
          },
          { $sort: { groupName: 1 } }
        ]);

        const totalGroups = groupedData.length;

        return {
          success: true,
          grouped: true,
          groupBy,
          data: groupedData,
          pagination: {
            totalGroups,
            totalItems: groupedData.reduce((sum: number, group: any) => sum + group.count, 0)
          }
        };
      }
    } else {
      // Regular paginated response
      const totalCount = await Error.countDocuments(matchCondition);

      const errors = await Error.find(matchCondition)
        .populate('category', 'name code color isActive')
        .sort({ errorTypeId: 1 })
        .skip(skip)
        .limit(limit)
        .lean();

      return {
        success: true,
        grouped: false,
        errors,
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
    console.error('Error in getAllErrors_V2:', error);
    throw error;
  }
};


export const getErrorById = async (errorId: string) => {
  try {
    if (errorId.length !== 24) {
      return "Id must be of 24 character"
    }
    const errorStatus = await Error.findById(errorId);
    if (!errorStatus) {
      return "Error not found";
    }
    return errorStatus;
  } catch (error) {
    console.error("Error getting error:", error);
    return "Error getting error";
  }
}

// Get all errors grouped by category (for task schedule error selection)
export const getAllErrorsByCategory = async () => {
  try {
    const groupedData = await Error.aggregate([
      { $match: await selectableErrorCondition() },
      {
        $lookup: {
          from: 'errorcategories',
          localField: 'category',
          foreignField: '_id',
          as: 'categoryInfo'
        }
      },
      {
        $addFields: {
          categoryName: {
            $ifNull: [
              { $arrayElemAt: ['$categoryInfo.name', 0] },
              'Uncategorized'
            ]
          },
          categoryColor: {
            $ifNull: [
              { $arrayElemAt: ['$categoryInfo.color', 0] },
              '#6B7280'
            ]
          },
          categoryCode: {
            $ifNull: [
              { $arrayElemAt: ['$categoryInfo.code', 0] },
              'UNCAT'
            ]
          },
          categoryId: { $arrayElemAt: ['$categoryInfo._id', 0] }
        }
      },
      {
        $group: {
          _id: '$categoryName',
          errors: {
            $push: {
              _id: '$_id',
              errorTypeId: '$errorTypeId',
              description: '$description',
              textColor: '$textColor',
              category: '$category'
            }
          },
          count: { $sum: 1 },
          categoryColor: { $first: '$categoryColor' },
          categoryCode: { $first: '$categoryCode' },
          categoryId: { $first: '$categoryId' }
        }
      },
      {
        $project: {
          categoryName: '$_id',
          errors: 1,
          count: 1,
          categoryColor: 1,
          categoryCode: 1,
          categoryId: 1,
          _id: 0
        }
      },
      // Sort: "Uncategorized" goes last
      {
        $sort: {
          categoryName: 1
        }
      }
    ]);

    // Move "Uncategorized" to the end if it exists
    const uncatIndex = groupedData.findIndex((g: any) => g.categoryName === 'Uncategorized');
    if (uncatIndex > -1) {
      const uncategorized = groupedData.splice(uncatIndex, 1)[0];
      groupedData.push(uncategorized);
    }

    return {
      success: true,
      categories: groupedData,
      totalCategories: groupedData.length,
      totalErrors: groupedData.reduce((sum: number, g: any) => sum + g.count, 0)
    };
  } catch (error) {
    console.error("Error getting errors by category:", error);
    return { success: false, message: "Error getting errors by category" };
  }
}


// ✅ Enhanced removeError with updatedBy support (soft delete)
export const removeError = async (errorId: string, deletedBy?: string) => {
  try {
    if (errorId.length !== 24) {
      return "Id must be of 24 character"
    }

    const errorStatus = await Error.findOneAndUpdate(
      { _id: errorId },
      {
        $set: {
          isDeleted: true,
          updatedBy: deletedBy,
          updatedAt: new Date()
        }
      },
      { new: true }
    );

    if (!errorStatus) {
      return 'Error not found';
    }
    return 'Error removed successfully';
  } catch (error) {
    console.error('Error removing error:', error);
    return 'Error removing error';
  }
}

// ✅ Keep all existing functions as they are...
export const getAllErrors = async (showDeleted: string) => {
  try {
    if (showDeleted === "1") {
      const erros = await Error.find();
      if (!erros) {
        return 'No error found';
      }
      return { erros, noOfRecords: erros.length };
    } else {
      const erros = await Error.find({ isDeleted: false });
      if (!erros) {
        return 'No error found';
      }
      return { erros, noOfRecords: erros.length };
    }
  } catch (error) {
    console.error('Error getting clients:', error);
    return 'Error getting clients';
  }
}





export const bulkCreateErrors = async (
  errors: any[],
  createdBy: string,
  skipDuplicates: boolean = true
) => {
  interface BulkErrorResult {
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

  try {
    // ✅ Validate each error data
    const validationErrors: string[] = [];

    errors.forEach((error, index) => {
      const requiredFields = ['clientId', 'clientName', 'errorTypeId', 'description'];
      const missingFields = requiredFields.filter(field => !error[field]);

      if (missingFields.length > 0) {
        validationErrors.push(`Error ${index + 1}: Missing fields - ${missingFields.join(', ')}`);
      }

      // Validate clientId format (24 character ObjectId)
      if (error.clientId && error.clientId.length !== 24) {
        validationErrors.push(`Error ${index + 1}: Client ID must be 24 characters`);
      }

      // Validate errorTypeId format
      if (error.errorTypeId && error.errorTypeId.length < 1) {
        validationErrors.push(`Error ${index + 1}: Error type ID is required`);
      }

      // Validate description length
      if (error.description && error.description.length < 3) {
        validationErrors.push(`Error ${index + 1}: Description must be at least 3 characters`);
      }
    });

    if (validationErrors.length > 0) {
      console.error('Validation errors:', validationErrors);
      return 'Validation errors found';
    }

    // ✅ Initialize results
    const results: BulkErrorResult = {
      successful: [],
      failed: [],
      duplicates: [],
      summary: {
        total: errors.length,
        created: 0,
        failed: 0,
        duplicates: 0,
      }
    };

    // ✅ Check for existing errors in bulk
    const errorTypeIds = errors.map(e => e.errorTypeId);
    const existingErrors = await Error.find({
      errorTypeId: { $in: errorTypeIds },
      isDeleted: false
    }, { errorTypeId: 1 }).lean();

    const existingErrorTypeIds = new Set(existingErrors.map(e => e.errorTypeId));

    // ✅ Process each error
    for (let i = 0; i < errors.length; i++) {
      const errorData = errors[i];

      try {
        // Check for duplicate errorTypeId
        if (existingErrorTypeIds.has(errorData.errorTypeId)) {
          if (skipDuplicates) {
            results.duplicates.push({
              index: i + 1,
              errorTypeId: errorData.errorTypeId,
              clientName: errorData.clientName,
              reason: "Error type ID already exists",
              errorData: errorData
            });
            results.summary.duplicates++;
            continue;
          } else {
            results.failed.push({
              index: i + 1,
              errorTypeId: errorData.errorTypeId,
              reason: "Error type ID already exists",
              errorData: errorData
            });
            results.summary.failed++;
            continue;
          }
        }

        // ✅ Create single error
        const errorBody = {
          ...errorData,
          createdBy,
          updatedBy: createdBy
        };

        const createdErrorId = await addError(errorBody, createdBy);

        if (typeof createdErrorId === 'string' && createdErrorId.includes('Error')) {
          results.failed.push({
            index: i + 1,
            errorTypeId: errorData.errorTypeId,
            reason: createdErrorId,
            errorData: errorData
          });
          results.summary.failed++;
          continue;
        }

        // ✅ Add to successful results
        results.successful.push({
          index: i + 1,
          errorId: createdErrorId,
          errorTypeId: errorData.errorTypeId,
          clientName: errorData.clientName,
          description: errorData.description,
          errorData: errorData
        });

        results.summary.created++;

        // Add to existing set to prevent duplicates in same batch
        existingErrorTypeIds.add(errorData.errorTypeId);

      } catch (error: any) {
        console.error(`Error creating error ${i + 1}:`, error);
        results.failed.push({
          index: i + 1,
          errorTypeId: errorData.errorTypeId,
          reason: error.message || "Unknown error occurred",
          errorData: errorData
        });
        results.summary.failed++;
      }
    }

    if (results.summary.total === 0) {
      return 'No valid errors to process';
    }

    return results;

  } catch (error: any) {
    console.error('Error in bulk error creation:', error);
    return 'Error in bulk error creation';
  }
};

// ✅ Enhanced editError with updatedBy support
export const editError = async (errorId: string, error: any, updatedBy?: string) => {
  try {
    if (Object.keys(error).length === 1) {
      return 'Some fields are missing';
    }
    if (errorId.length !== 24) {
      return "Id must be of 24 character"
    }

    // Add updatedBy and updatedAt
    const updateData = {
      ...error,
      updatedBy: updatedBy || error.updatedBy,
      updatedAt: new Date()
    };

    const updatedError = await Error.findByIdAndUpdate(errorId, updateData, { new: true });
    if (!updatedError) {
      return 'Error not Saved';
    }
    return updatedError._id;
  } catch (error) {
    console.error('Error editing error:', error);
    return 'Error editing error';
  }
}

