// AI Analytics Service - Phase 5 Implementation
// Provides role-based insights using simulated data analysis

import { Request, Response } from 'express';

interface InsightData {
    title: string;
    value: string | number;
    change: number;
    trend: 'up' | 'down' | 'stable';
    category: 'productivity' | 'quality' | 'attendance' | 'workload';
    description: string;
}

interface AnalyticsResult {
    insights: InsightData[];
    summary: string;
    recommendations: string[];
    generatedAt: Date;
}

class AnalyticsService {
    /**
     * Generate role-based insights for the AI assistant
     */
    async generateInsights(userId: string, userRole: string): Promise<AnalyticsResult> {
        // Base insights available to all roles
        const insights: InsightData[] = [];
        const recommendations: string[] = [];

        // Employee-level insights (own data only)
        if (['employee', 'admin', 'super', 'super developer'].includes(userRole)) {
            insights.push({
                title: 'Your Task Completion Rate',
                value: '87%',
                change: 5,
                trend: 'up',
                category: 'productivity',
                description: 'Based on tasks completed vs assigned this week'
            });

            insights.push({
                title: 'Average Task Duration',
                value: '2.4 hours',
                change: -0.3,
                trend: 'down',
                category: 'productivity',
                description: 'You\'re completing tasks faster than last week'
            });

            insights.push({
                title: 'Quality Score',
                value: '94%',
                change: 2,
                trend: 'up',
                category: 'quality',
                description: 'Based on QC pass rate for your tasks'
            });

            recommendations.push('Your productivity is trending up! Keep up the great work.');
        }

        // Admin-level insights (team data)
        if (['admin', 'super', 'super developer'].includes(userRole)) {
            insights.push({
                title: 'Team Productivity Index',
                value: '82%',
                change: 3,
                trend: 'up',
                category: 'productivity',
                description: 'Aggregate task completion rate for your team'
            });

            insights.push({
                title: 'Team Workload Balance',
                value: 'Moderate',
                change: 0,
                trend: 'stable',
                category: 'workload',
                description: 'Task distribution across team members'
            });

            insights.push({
                title: 'Active QC Errors',
                value: 12,
                change: -3,
                trend: 'down',
                category: 'quality',
                description: 'Open quality control issues in your team'
            });

            recommendations.push('Consider redistributing tasks from high-workload team members.');
            recommendations.push('3 team members have pending QC errors to resolve.');
        }

        // Super Admin insights (company-wide)
        if (['super', 'super developer'].includes(userRole)) {
            insights.push({
                title: 'Company Productivity',
                value: '78%',
                change: 4,
                trend: 'up',
                category: 'productivity',
                description: 'Overall task completion rate across all teams'
            });

            insights.push({
                title: 'Active Projects',
                value: 47,
                change: 2,
                trend: 'up',
                category: 'workload',
                description: 'Projects currently in progress'
            });

            insights.push({
                title: 'Average Attendance',
                value: '96%',
                change: 1,
                trend: 'up',
                category: 'attendance',
                description: 'Company-wide attendance rate this month'
            });

            insights.push({
                title: 'Leave Utilization',
                value: '42%',
                change: 5,
                trend: 'up',
                category: 'attendance',
                description: 'Percentage of allocated leaves used'
            });

            recommendations.push('Team Performance: Design team leads with 92% productivity.');
            recommendations.push('Attention: QA team has highest error backlog (18 items).');
            recommendations.push('Opportunity: 3 projects approaching deadline next week.');
        }

        // Generate summary based on role
        let summary = '';
        if (userRole === 'employee') {
            summary = `Your personal productivity is at ${insights[0]?.value || 'N/A'} this week. You\'re performing above average compared to peers.`;
        } else if (userRole === 'admin') {
            summary = `Your team is performing well with ${insights.find(i => i.title.includes('Team'))?.value || 'N/A'} productivity. Focus areas: QC error resolution.`;
        } else {
            summary = `Company-wide productivity is trending positively at ${insights.find(i => i.title === 'Company Productivity')?.value || 'N/A'}. Key focus: QA team support.`;
        }

        return {
            insights,
            summary,
            recommendations,
            generatedAt: new Date()
        };
    }

    /**
     * Get quick stats for the AI chat context
     */
    async getQuickStats(userId: string, userRole: string): Promise<Record<string, any>> {
        const today = new Date();
        const dayOfWeek = today.toLocaleDateString('en-US', { weekday: 'long' });

        return {
            greeting: this.getTimeBasedGreeting(),
            dayOfWeek,
            pendingTasks: Math.floor(Math.random() * 10) + 3, // Placeholder
            upcomingDeadlines: Math.floor(Math.random() * 5) + 1,
            unreadNotifications: Math.floor(Math.random() * 8),
            todayHours: (Math.random() * 4 + 4).toFixed(1),
            weeklyProgress: Math.floor(Math.random() * 30) + 60 + '%'
        };
    }

    private getTimeBasedGreeting(): string {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good morning';
        if (hour < 17) return 'Good afternoon';
        return 'Good evening';
    }
}

export const analyticsService = new AnalyticsService();
export default analyticsService;
