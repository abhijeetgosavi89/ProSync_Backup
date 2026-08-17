import { Request, Response } from 'express';
import Team from '../models/teamModel/team.model';

export const teamController = {
    // Create new team
    createTeam: async (req: Request, res: Response) => {
        try {
            console.log("Creating Team Payload:", req.body);
            const team = await Team.create(req.body);
            res.status(201).json({ success: true, team });
        } catch (error: any) {
            console.error("Create Team Error:", error);
            res.status(400).json({ success: false, error: error.message });
        }
    },

    // Get all teams
    getAllTeams: async (req: Request, res: Response) => {
        try {
            const teams = await Team.find({ isActive: true }).populate('members', 'fullName email');
            res.status(200).json({ success: true, teams });
        } catch (error: any) {
            console.error("Error in getAllTeams:", error);
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Get single team
    getTeamById: async (req: Request, res: Response) => {
        try {
            const team = await Team.findById(req.params.id).populate('members', 'fullName email');
            if (!team) {
                return res.status(404).json({ success: false, message: 'Team not found' });
            }
            res.status(200).json({ success: true, team });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Update team
    updateTeam: async (req: Request, res: Response) => {
        try {
            const team = await Team.findByIdAndUpdate(req.params.id, req.body, {
                new: true,
                runValidators: true
            });
            if (!team) {
                return res.status(404).json({ success: false, message: 'Team not found' });
            }
            res.status(200).json({ success: true, team });
        } catch (error: any) {
            res.status(400).json({ success: false, error: error.message });
        }
    },

    // Delete team (Soft delete)
    deleteTeam: async (req: Request, res: Response) => {
        try {
            const team = await Team.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
            if (!team) {
                return res.status(404).json({ success: false, message: 'Team not found' });
            }
            res.status(200).json({ success: true, message: 'Team deleted successfully' });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    }
};
