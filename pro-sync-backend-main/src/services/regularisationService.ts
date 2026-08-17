import mongoose from 'mongoose';
import RegularisationRequest from '../models/regularisationModel/regularisationRequest.model';
import AttendanceRecord from '../models/attendanceModel/attendanceRecord.model';
import AttendanceSettings from '../models/attendanceSettingsModel/attendanceSettings.model';
import Employee from '../models/employeeModel/employee.model';

/**
 * 📝 Regularisation Service
 * Handles the full lifecycle of attendance regularisation requests:
 * Employee raises → Designated approver reviews → Attendance record updated.
 * Only Super Admin-configured approvers can approve/reject.
 * All actions are audited.
 */

// ========== RAISE REQUEST ==========

/**
 * Raise a regularisation request
 */
export const raiseRegularisationRequest = async (
    employeeId: string,
    data: {
        date: Date;
        reason: string;
        requestedCheckIn?: Date;
        requestedCheckOut?: Date;
        type?: string;
    }
) => {
    try {
        // Get employee details
        const employee = await Employee.findById(employeeId, 'firstName lastName reportingTo').lean();
        if (!employee) throw new Error('Employee not found');

        // Find the appropriate approver
        const settings: any = await AttendanceSettings.getSettings();
        let approverId: string | null = null;

        // Check if employee has a direct reportingTo
        if (employee.reportingTo) {
            // Verify the reportingTo is a valid approver
            const isApprover = settings.approvers?.some(
                (a: any) => a.employeeId.toString() === employee.reportingTo?.toString()
            );
            if (isApprover) {
                approverId = employee.reportingTo.toString();
            }
        }

        // If no reportingTo or reportingTo is not an approver, find an approver
        if (!approverId && settings.approvers?.length > 0) {
            const emp = await Employee.findById(employeeId, 'department').lean();

            // Find approver with matching scope
            for (const approver of settings.approvers) {
                if (approver.scope === 'all') {
                    approverId = approver.employeeId.toString();
                    break;
                }
                if (approver.scope === 'department' && emp?.department && approver.departments?.includes(emp.department)) {
                    approverId = approver.employeeId.toString();
                    break;
                }
                if (approver.scope === 'specific' && approver.specificEmployees?.some(
                    (id: any) => id.toString() === employeeId
                )) {
                    approverId = approver.employeeId.toString();
                    break;
                }
            }

            // Fallback to first approver
            if (!approverId) {
                approverId = settings.approvers[0].employeeId.toString();
            }
        }

        if (!approverId) {
            throw new Error('No approver configured. Please contact Super Admin to set up attendance approvers.');
        }

        // Check for existing pending request on same date
        const existing = await RegularisationRequest.findOne({
            employeeId: new mongoose.Types.ObjectId(employeeId),
            date: data.date,
            status: 'pending'
        });

        if (existing) {
            throw new Error('A pending regularisation request already exists for this date');
        }

        // Create request
        const request = await RegularisationRequest.create({
            employeeId: new mongoose.Types.ObjectId(employeeId),
            date: data.date,
            reason: data.reason,
            requestedCheckIn: data.requestedCheckIn || null,
            requestedCheckOut: data.requestedCheckOut || null,
            type: data.type || 'missing_punch',
            approverId: new mongoose.Types.ObjectId(approverId),
            status: 'pending',
            auditLog: [{
                action: 'created',
                performedBy: new mongoose.Types.ObjectId(employeeId),
                performedAt: new Date(),
                details: `Regularisation request raised for ${new Date(data.date).toDateString()}. Reason: ${data.reason}`,
                previousStatus: '',
                newStatus: 'pending'
            }]
        });

        console.log(`📝 [REGULARISATION] Request ${request._id} created by employee ${employeeId} for ${new Date(data.date).toDateString()}`);

        return { success: true, request };
    } catch (error: any) {
        console.error('❌ [REGULARISATION] Error raising request:', error.message);
        return { success: false, error: error.message };
    }
};

// ========== APPROVE / REJECT ==========

/**
 * Approve a regularisation request
 * Only designated approvers can approve (verified in controller)
 */
export const approveRegularisationRequest = async (
    requestId: string,
    approvedBy: string
) => {
    try {
        const request = await RegularisationRequest.findById(requestId);
        if (!request) throw new Error('Request not found');
        if (request.status !== 'pending') throw new Error(`Request is already ${request.status}`);

        // Verify approver is the designated approver
        if (request.approverId.toString() !== approvedBy) {
            // Also check if approvedBy is a configured approver
            const settings: any = await AttendanceSettings.getSettings();
            const isApprover = settings.approvers?.some(
                (a: any) => a.employeeId.toString() === approvedBy
            );
            if (!isApprover) {
                throw new Error('You are not authorized to approve this request');
            }
        }

        // Update request
        request.status = 'approved';
        request.approvedBy = new mongoose.Types.ObjectId(approvedBy);
        request.approvedAt = new Date();
        request.auditLog.push({
            action: 'approved',
            performedBy: new mongoose.Types.ObjectId(approvedBy),
            performedAt: new Date(),
            details: 'Request approved',
            previousStatus: 'pending',
            newStatus: 'approved'
        });

        await request.save();

        // Update the attendance record
        const normalizedDate = new Date(request.date);
        normalizedDate.setHours(0, 0, 0, 0);

        const attendanceUpdate: any = {
            isRegularised: true,
            regularisationId: request._id,
            status: 'regularised',
        };

        // If check-in/check-out times are provided, update them
        if (request.requestedCheckIn) {
            attendanceUpdate.firstPunch = request.requestedCheckIn;
        }
        if (request.requestedCheckOut) {
            attendanceUpdate.lastPunch = request.requestedCheckOut;
        }

        // Recalculate worked hours if both times provided
        if (request.requestedCheckIn && request.requestedCheckOut) {
            const workedMinutes = Math.round(
                (new Date(request.requestedCheckOut).getTime() - new Date(request.requestedCheckIn).getTime()) / 60000
            );
            const hours = Math.floor(workedMinutes / 60);
            const mins = workedMinutes % 60;
            attendanceUpdate.workedMinutes = workedMinutes;
            attendanceUpdate.workedHours = parseFloat((workedMinutes / 60).toFixed(2));
            attendanceUpdate.workedDisplay = `${hours}h ${mins}m`;
            attendanceUpdate.isLate = false;
            attendanceUpdate.lateByMinutes = 0;
        }

        // Add modification history
        attendanceUpdate.$push = {
            modificationHistory: {
                modifiedBy: new mongoose.Types.ObjectId(approvedBy),
                modifiedAt: new Date(),
                action: 'regularised',
                previousStatus: 'absent',
                newStatus: 'regularised',
                reason: `Regularisation approved by ${approvedBy}`
            }
        };

        const updateOps = { ...attendanceUpdate };
        const pushOps = updateOps.$push;
        delete updateOps.$push;

        await AttendanceRecord.findOneAndUpdate(
            {
                employeeId: request.employeeId,
                date: normalizedDate
            },
            {
                $set: updateOps,
                ...(pushOps ? { $push: pushOps } : {})
            },
            { upsert: true }
        );

        console.log(`✅ [REGULARISATION] Request ${requestId} approved by ${approvedBy}`);

        return { success: true, request };
    } catch (error: any) {
        console.error('❌ [REGULARISATION] Error approving request:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * Reject a regularisation request
 */
export const rejectRegularisationRequest = async (
    requestId: string,
    rejectedBy: string,
    rejectionReason: string = ''
) => {
    try {
        const request = await RegularisationRequest.findById(requestId);
        if (!request) throw new Error('Request not found');
        if (request.status !== 'pending') throw new Error(`Request is already ${request.status}`);

        // Verify authority
        if (request.approverId.toString() !== rejectedBy) {
            const settings: any = await AttendanceSettings.getSettings();
            const isApprover = settings.approvers?.some(
                (a: any) => a.employeeId.toString() === rejectedBy
            );
            if (!isApprover) {
                throw new Error('You are not authorized to reject this request');
            }
        }

        request.status = 'rejected';
        request.rejectedBy = new mongoose.Types.ObjectId(rejectedBy);
        request.rejectedAt = new Date();
        request.rejectionReason = rejectionReason;
        request.auditLog.push({
            action: 'rejected',
            performedBy: new mongoose.Types.ObjectId(rejectedBy),
            performedAt: new Date(),
            details: `Request rejected. Reason: ${rejectionReason || 'No reason provided'}`,
            previousStatus: 'pending',
            newStatus: 'rejected'
        });

        await request.save();

        console.log(`❌ [REGULARISATION] Request ${requestId} rejected by ${rejectedBy}`);

        return { success: true, request };
    } catch (error: any) {
        console.error('❌ [REGULARISATION] Error rejecting request:', error.message);
        return { success: false, error: error.message };
    }
};

// ========== QUERIES ==========

/**
 * Get all requests for an approver
 */
export const getRequestsForApprover = async (approverId: string) => {
    const requests = await RegularisationRequest.find({
        approverId: new mongoose.Types.ObjectId(approverId)
    })
        .populate('employeeId', 'firstName lastName email department designation initials color')
        .sort({ createdAt: -1 })
        .lean();

    return requests;
};

/**
 * Get all requests by an employee
 */
export const getEmployeeRequests = async (employeeId: string) => {
    const requests = await RegularisationRequest.find({
        employeeId: new mongoose.Types.ObjectId(employeeId)
    })
        .populate('approverId', 'firstName lastName email')
        .populate('approvedBy', 'firstName lastName email')
        .populate('rejectedBy', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .lean();

    return requests;
};

/**
 * Get all requests (admin view) with filters
 */
export const getAllRequests = async (filters: {
    status?: string;
    startDate?: Date;
    endDate?: Date;
    employeeId?: string;
    limit?: number;
    skip?: number;
}) => {
    const query: any = {};

    if (filters.status) query.status = filters.status;
    if (filters.employeeId) query.employeeId = new mongoose.Types.ObjectId(filters.employeeId);
    if (filters.startDate || filters.endDate) {
        query.date = {};
        if (filters.startDate) query.date.$gte = filters.startDate;
        if (filters.endDate) query.date.$lte = filters.endDate;
    }

    const [requests, total] = await Promise.all([
        RegularisationRequest.find(query)
            .populate('employeeId', 'firstName lastName email department designation initials color')
            .populate('approverId', 'firstName lastName email')
            .populate('approvedBy', 'firstName lastName email')
            .sort({ createdAt: -1 })
            .skip(filters.skip || 0)
            .limit(filters.limit || 50)
            .lean(),
        RegularisationRequest.countDocuments(query)
    ]);

    return { requests, total };
};

/**
 * Check if user is an approved approver
 */
export const isUserApprover = async (userId: string): Promise<boolean> => {
    const settings: any = await AttendanceSettings.getSettings();
    return settings.approvers?.some(
        (a: any) => a.employeeId.toString() === userId
    ) || false;
};
