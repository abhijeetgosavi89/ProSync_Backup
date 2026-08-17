"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { GetCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";

/**
 * 🔗 useLinkedProjects - Hook to manage linked project awareness
 * 
 * Fetches all projects and builds a mapping of linked project numbers.
 * When a user searches for a project number, this hook will expand the search
 * to include all linked project numbers, ensuring unified results.
 * 
 * Usage:
 *   const { getLinkedProjectNumbers, isProjectLinked, linkedBadge } = useLinkedProjects();
 *   
 *   // In search filter:
 *   const expandedSearch = getLinkedProjectNumbers(searchTerm);
 *   const matchesProject = expandedSearch.some(num => 
 *     task.project?.projectNumber?.toUpperCase().includes(num)
 *   );
 */
export function useLinkedProjects() {
    const user = useSelector((state) => state.user.user);
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(false);

    // Fetch all projects on mount
    useEffect(() => {
        const fetchProjects = async () => {
            if (!user?.token) return;
            setLoading(true);
            try {
                const res = await GetCall("project/all", {}, user.token);
                const data = res?.data?.projects || res?.data || [];
                if (Array.isArray(data)) {
                    setProjects(data);
                }
            } catch (err) {
                console.error("[useLinkedProjects] Error fetching projects:", err);
            } finally {
                setLoading(false);
            }
        };
        fetchProjects();
    }, [user?.token]);

    // Build linked project lookup: projectNumber -> [linkedProjectNumbers]
    const linkedMap = useMemo(() => {
        const map = new Map();

        projects.forEach(project => {
            const linkedIds = project.linkedProjectIds || [];
            if (linkedIds.length === 0) return;

            // Find linked projects by their IDs
            const linkedNumbers = linkedIds
                .map(linkedId => {
                    const linkedProj = projects.find(p => 
                        p._id === linkedId || p._id?.toString() === linkedId?.toString()
                    );
                    return linkedProj?.projectNumber;
                })
                .filter(Boolean);

            if (linkedNumbers.length > 0) {
                map.set(project.projectNumber?.toUpperCase(), linkedNumbers.map(n => n.toUpperCase()));
            }
        });

        return map;
    }, [projects]);

    /**
     * Given a search term, returns all project numbers that should be included.
     * If the search matches a linked project, all linked siblings are returned.
     */
    const getLinkedProjectNumbers = useCallback((searchTerm) => {
        if (!searchTerm?.trim()) return [];
        const term = searchTerm.trim().toUpperCase();

        const matchingNumbers = new Set();

        // Check each project to see if the search term matches it or any linked project
        linkedMap.forEach((linkedNumbers, projectNumber) => {
            const allRelated = [projectNumber, ...linkedNumbers];
            const matches = allRelated.some(num => num.includes(term));
            
            if (matches) {
                allRelated.forEach(num => matchingNumbers.add(num));
            }
        });

        return [...matchingNumbers];
    }, [linkedMap]);

    /**
     * Check if a specific project number has linked siblings
     */
    const isProjectLinked = useCallback((projectNumber) => {
        if (!projectNumber) return false;
        return linkedMap.has(projectNumber.toUpperCase());
    }, [linkedMap]);

    /**
     * Get all linked project numbers for a given project number
     */
    const getLinkedNumbers = useCallback((projectNumber) => {
        if (!projectNumber) return [];
        return linkedMap.get(projectNumber.toUpperCase()) || [];
    }, [linkedMap]);

    /**
     * Enhanced task search filter that respects linked projects.
     * Returns true if the task's project matches the search term OR
     * if any linked project matches the search term.
     */
    const taskMatchesLinkedProject = useCallback((task, searchTerm) => {
        if (!searchTerm?.trim()) return true;
        const term = searchTerm.trim().toUpperCase();
        
        const taskProjectNumber = (task?.project?.projectNumber || "").toUpperCase();
        
        // Direct match
        if (taskProjectNumber.includes(term)) return true;

        // Check if searchTerm matches any linked sibling of this task's project
        const linkedNumbers = getLinkedProjectNumbers(term);
        if (linkedNumbers.length > 0) {
            return linkedNumbers.some(num => taskProjectNumber.includes(num) || num.includes(taskProjectNumber));
        }

        return false;
    }, [getLinkedProjectNumbers]);

    return {
        projects,
        loading,
        linkedMap,
        getLinkedProjectNumbers,
        isProjectLinked,
        getLinkedNumbers,
        taskMatchesLinkedProject,
    };
}

export default useLinkedProjects;
