import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Team from '../models/teamModel/team.model';
import Client from '../models/clientModel/client.model';
import '../models/employeeModel/employee.model';
import { teamFields } from '../services/team/teamPayload';

const PEOPLE = 'firstName middleName lastName email initials color';
const person = (e: any) => (e && typeof e === 'object' ? { ...e, fullName: [e.firstName, e.middleName, e.lastName].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() } : e);

/** Team as the screens need it: people with names/colours, clients with names, and a plain isActive flag. */
const shape = (t: any) => ({
    ...t,
    isActive: t.isActive !== false,
    members: (t.members || []).map(person),
    leaders: (t.leaders || []).map(person),
    clients: t.clients || [],
});

const load = (filter: any) =>
    Team.find(filter)
        .populate('members', PEOPLE)
        .populate('leaders', PEOPLE)
        .populate('clients', 'name shortName')
        .sort({ name: 1 })
        .lean();

/** Keep Client.teams in step with Team.clients (the client document still lists its teams). */
async function mirrorClients(teamId: any, before: string[], after: string[]) {
    const add = after.filter((c) => !before.includes(c));
    const drop = before.filter((c) => !after.includes(c));
    if (add.length) await Client.updateMany({ _id: { $in: add } }, { $addToSet: { teams: teamId } });
    if (drop.length) await Client.updateMany({ _id: { $in: drop } }, { $pull: { teams: teamId } });
}

const badId = (req: Request, res: Response) => {
    if (mongoose.isValidObjectId(req.params.id)) return false;
    res.status(400).json({ success: false, message: 'Invalid team id' });
    return true;
};

export const teamController = {
    // Create new team
    createTeam: async (req: Request, res: Response) => {
        try {
            const f = teamFields(req.body);
            if (!f.name) return res.status(400).json({ success: false, error: 'Team name is required' });
            const team = await Team.create({ ...f, createdBy: (req as any).user?._id });
            if (f.clients?.length) await mirrorClients(team._id, [], f.clients);
            res.status(201).json({ success: true, team });
        } catch (error: any) {
            console.error("Create Team Error:", error);
            const msg = error?.code === 11000 ? 'A team with this name already exists (it may be disabled: enable it instead)' : error.message;
            res.status(400).json({ success: false, error: msg });
        }
    },

    // Active teams for pickers; ?includeInactive=1 returns every team (disabled ones carry isActive:false)
    getAllTeams: async (req: Request, res: Response) => {
        try {
            const flag = String(req.query.includeInactive || '');
            const all = flag === '1' || flag === 'true';
            const teams = (await load(all ? {} : { isActive: { $ne: false } })).map(shape);
            res.status(200).json({ success: true, teams });
        } catch (error: any) {
            console.error("Error in getAllTeams:", error);
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Get single team (disabled teams too, so old links keep working)
    getTeamById: async (req: Request, res: Response) => {
        try {
            if (badId(req, res)) return;
            const [team] = await load({ _id: req.params.id });
            if (!team) {
                return res.status(404).json({ success: false, message: 'Team not found' });
            }
            res.status(200).json({ success: true, team: shape(team) });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Update team: only name, description, members, leaders and clients can change here
    updateTeam: async (req: Request, res: Response) => {
        try {
            if (badId(req, res)) return;
            const current: any = await Team.findById(req.params.id).lean();
            if (!current) return res.status(404).json({ success: false, message: 'Team not found' });
            const f = teamFields(req.body, current);
            if ('name' in f && !f.name) return res.status(400).json({ success: false, error: 'Team name is required' });
            const team = await Team.findByIdAndUpdate(req.params.id, { ...f, updatedBy: (req as any).user?._id, updatedAt: new Date() }, { new: true, runValidators: true });
            if (f.clients) await mirrorClients(current._id, (current.clients || []).map(String), f.clients);
            res.status(200).json({ success: true, team });
        } catch (error: any) {
            const msg = error?.code === 11000 ? 'A team with this name already exists' : error.message;
            res.status(400).json({ success: false, error: msg });
        }
    },

    // Disable / enable. Never deletes: tasks, order types and reports keep the team.
    setStatus: async (req: Request, res: Response) => {
        try {
            if (badId(req, res)) return;
            if (typeof req.body?.isActive !== 'boolean') return res.status(400).json({ success: false, message: 'isActive (true/false) is required' });
            const on = req.body.isActive;
            const team = await Team.findByIdAndUpdate(
                req.params.id,
                on ? { isActive: true, disabledAt: null, disabledBy: null } : { isActive: false, disabledAt: new Date(), disabledBy: (req as any).user?._id },
                { new: true }
            );
            if (!team) return res.status(404).json({ success: false, message: 'Team not found' });
            res.status(200).json({ success: true, team, message: on ? 'Team enabled' : 'Team disabled' });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // DELETE keeps its old meaning (soft): it disables the team
    deleteTeam: async (req: Request, res: Response) => {
        try {
            if (badId(req, res)) return;
            const team = await Team.findByIdAndUpdate(req.params.id, { isActive: false, disabledAt: new Date(), disabledBy: (req as any).user?._id }, { new: true });
            if (!team) {
                return res.status(404).json({ success: false, message: 'Team not found' });
            }
            res.status(200).json({ success: true, message: 'Team disabled' });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    }
};
