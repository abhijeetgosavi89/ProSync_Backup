const mongoose = require('mongoose');
require('dotenv').config({ path: '.env' });

const run = async () => {
    await mongoose.connect(process.env.DB_URI_PROD);
    const taskSchema = new mongoose.Schema({}, { strict: false });
    const Task = mongoose.model('Task', taskSchema, 'tasks');

    const tasks = await Task.aggregate([
        {
            $match: {
                draftingStatus: { $ne: 'Completed' }
            }
        },
        {
            $lookup: {
                from: 'clients',
                localField: 'project.clientName',
                foreignField: 'name',
                as: 'clientDetails',
            },
        },
        {
            $unwind: {
                path: '$clientDetails',
                preserveNullAndEmptyArrays: true,
            },
        },
        {
            $lookup: {
                from: 'coordinators',
                localField: 'coordinatorId',
                foreignField: '_id',
                as: 'coordinatorDetails',
            },
        },
        {
            $unwind: {
                path: '$coordinatorDetails',
                preserveNullAndEmptyArrays: true,
            },
        },
        {
            $addFields: {
                "project.clientShortName": "$clientDetails.shortName",
                coordinatorName: '$coordinatorDetails.firstName',
                coordinatorId: '$coordinatorDetails._id',
            },
        },
        {
            $group: {
                _id: {
                    clientName: '$project.clientName',
                    clientDepartment: '$project.clientDepartment',
                },
                tasks: {
                    $push: {
                        $mergeObjects: [
                            '$$ROOT',
                            {
                                coordinatorName: '$coordinatorName',
                                coordinatorId: '$coordinatorId',
                            },
                        ],
                    },
                },
            },
        },
        {
            $project: {
                _id: 0,
                clientName: '$_id.clientName',
                departmentName: '$_id.clientDepartment',
                tasks: 1,
            },
        },
        {
            $match: {
                'clientName': 'CQ Structural'
            }
        },
        { $limit: 1 }
    ]);

    if (tasks.length > 0 && tasks[0].tasks.length > 0) {
        console.log("CQ Structural Task 0 Project schema:");
        console.log(JSON.stringify(tasks[0].tasks[0].project, null, 2));
    }
    process.exit(0);
};
run();
