"use client";
import React, { useEffect, useState, useMemo } from "react";
import { useSelector } from "react-redux";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Loader2, Search, Check, GraduationCap, Building2, Settings, FolderKanban, Plus } from "lucide-react";
import QuickProjectForm from "./QuickProjectForm";

// Shadcn UI Components
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

export default function SelectProjectModal({
  isOpen,
  onClose,
  setSelectedProject,
  from,
}) {
  const user = useSelector((state) => state.user.user);
  const [allProjects, setAllProjects] = useState([]);
  const [filteredProjects, setFilteredProjects] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedKey, setSelectedKey] = useState(null);
  const [searchProject, setSearchProject] = useState("");
  const [activeTab, setActiveTab] = useState("all"); // "all", "live", "training", "management"
  const [creating, setCreating] = useState(false); // inline "New project" form

  useEffect(() => {
    if (isOpen) {
      if (from === "training") {
        // Training only mode - keep existing behavior
        getTrainingProject();
      } else {
        // Live mode - fetch both live AND training projects
        getAllProjectsCombined();
      }
      setSelectedKey(null);
      setSearchProject("");
      setActiveTab("all");
      setCreating(false);
    }
  }, [isOpen]);

  // A project created (or picked as an existing duplicate) inside the form goes straight to the task.
  const pickProject = (project) => {
    setAllProjects((prev) => (prev.some((p) => p._id === project._id) ? prev : [project, ...prev]));
    setSelectedProject(project);
    setCreating(false);
    onClose();
  };
  const isSuperUser = user?.userRole === "Super" || user?.userRole === "Super Developer";

  useEffect(() => {
    // Filter projects based on search term and active tab
    if (allProjects.length > 0) {
      let filtered = allProjects;

      // Filter by tab
      if (activeTab === "live") {
        filtered = filtered.filter(p => !p.isTrainingProject && !p.isManagementProject && !p.isITProject);
      } else if (activeTab === "dev") {
        filtered = filtered.filter(p => p.isITProject && p.projectKind === "development");
      } else if (activeTab === "training") {
        filtered = filtered.filter(p => p.isTrainingProject);
      } else if (activeTab === "management") {
        filtered = filtered.filter(p => p.isManagementProject);
      } else if (activeTab === "it") {
        filtered = filtered.filter(p => p.isITProject && p.projectKind !== "development");
      }

      // Filter by search
      if (searchProject) {
        filtered = filtered.filter((project) =>
          project.projectName.toLowerCase().includes(searchProject.toLowerCase()) ||
          project.projectNumber?.toLowerCase().includes(searchProject.toLowerCase()) ||
          project.clientName?.toLowerCase().includes(searchProject.toLowerCase())
        );
      }

      setFilteredProjects(filtered);
    }
  }, [searchProject, allProjects, activeTab]);

  // Fetch live, training, management, and IT projects
  const getAllProjectsCombined = async () => {
    setLoading(true);
    try {
      const isSuper = user?.userRole === 'Super' || user?.userRole === 'Super Developer';
      const promises = [
        GetCall("project/all", "", user.token),
        GetCall("training-project/all", "", user.token),
        GetCall("management-project/active", "", user.token)
      ];

      if (isSuper) {
        promises.push(GetCall("it-project/active", "", user.token));
      }

      const results = await Promise.all(promises);
      const [liveRes, trainingRes, managementRes, itRes] = results;

      let combined = [];

      if (liveRes.status === 200 && liveRes.data.projects) {
        combined = liveRes.data.projects.map(p => ({
          ...p,
          isTrainingProject: false,
          isManagementProject: false,
          isITProject: false
        }));
      }

      if (trainingRes.status === 200 && trainingRes.data.projects) {
        const trainingProjects = trainingRes.data.projects.map(p => ({
          ...p,
          isTrainingProject: true,
          isManagementProject: false,
          isITProject: false,
          projectNumber: p.projectNumber || `TRAIN-${p._id?.slice(-6).toUpperCase() || 'XXX'}`
        }));
        combined = [...combined, ...trainingProjects];
      }

      if (managementRes.status === 200 && managementRes.data.projects) {
        const managementProjects = managementRes.data.projects.map(p => ({
          ...p,
          isTrainingProject: false,
          isManagementProject: true,
          isITProject: false,
          projectNumber: `MGMT-${p._id?.slice(-6).toUpperCase() || 'XXX'}`,
          clientName: p.category || 'Management'
        }));
        combined = [...combined, ...managementProjects];
      }

      if (isSuper && itRes && itRes.status === 200 && itRes.data.projects) {
        const itProjects = itRes.data.projects.map(p => ({
          ...p,
          isTrainingProject: false,
          isManagementProject: false,
          isITProject: true,
          projectKind: p.projectKind === "development" ? "development" : "support",
          projectNumber: `IT-${p._id?.slice(-6).toUpperCase() || 'XXX'}`,
          clientName: p.category || (p.projectKind === "development" ? 'Development' : 'IT Support')
        }));
        combined = [...combined, ...itProjects];
      }

      setAllProjects(combined);
      setFilteredProjects(combined);
    } catch (error) {
      console.log("Error fetching projects:", error);
    } finally {
      setLoading(false);
    }
  };

  const getTrainingProject = async () => {
    setLoading(true);
    try {
      const res = await GetCall("training-project/all", "", user.token);
      if (res.status === 200) {
        const trainingProjects = res.data.projects.map(p => ({
          ...p,
          isTrainingProject: true,
          projectNumber: p.projectNumber || `TRAIN-${p._id?.slice(-6).toUpperCase() || 'XXX'}`
        }));
        setAllProjects(trainingProjects);
        setFilteredProjects(trainingProjects);
      }
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectProject = () => {
    if (selectedKey) {
      const selectedProject = allProjects.find(
        (project) => project._id === selectedKey,
      );
      setSelectedProject(selectedProject);
      onClose();
    }
  };

  // Count for badges
  const liveCount = useMemo(() => allProjects.filter(p => !p.isTrainingProject && !p.isManagementProject && !p.isITProject).length, [allProjects]);
  const trainingCount = useMemo(() => allProjects.filter(p => p.isTrainingProject).length, [allProjects]);
  const managementCount = useMemo(() => allProjects.filter(p => p.isManagementProject).length, [allProjects]);
  const itCount = useMemo(() => allProjects.filter(p => p.isITProject && p.projectKind !== "development").length, [allProjects]);
  const devCount = useMemo(() => allProjects.filter(p => p.isITProject && p.projectKind === "development").length, [allProjects]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[650px] h-[85vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-6 py-4 border-b shrink-0">
          <DialogTitle className="flex items-center gap-2">
            {creating ? "Add Task — New Project" : "Select Project"}
            {from !== "training" && (trainingCount > 0 || managementCount > 0) && (
              <Badge variant="secondary" className="bg-blue-100 text-blue-700 border-blue-300">
                {allProjects.length} Total
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        {creating ? (
          <div className="flex-1 min-h-0 overflow-hidden">
            <QuickProjectForm
              user={user}
              defaultKind={from === "training" ? "training" : ["live", "training", "management", "it", "dev"].includes(activeTab) ? activeTab : "live"}
              trainingOnly={from === "training"}
              allowIT={isSuperUser}
              initialText={searchProject}
              onCreated={pickProject}
              onUseExisting={pickProject}
              onCancel={() => setCreating(false)}
            />
          </div>
        ) : (<>
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Top Bar: Tabs, Search & Selected Project */}
          <div className="p-4 space-y-3 border-b bg-muted/30">
            {/* Tab Filter - only show for live mode with combined results */}
            {from !== "training" && (trainingCount > 0 || managementCount > 0 || itCount > 0) && (
              <div className="flex gap-2 flex-wrap">
                <Button
                  size="sm"
                  variant={activeTab === "all" ? "default" : "outline"}
                  onClick={() => setActiveTab("all")}
                  className="h-8"
                >
                  All ({allProjects.length})
                </Button>
                <Button
                  size="sm"
                  variant={activeTab === "live" ? "default" : "outline"}
                  onClick={() => setActiveTab("live")}
                  className="h-8"
                >
                  <Building2 className="w-3.5 h-3.5 mr-1.5" />
                  Live ({liveCount})
                </Button>
                {trainingCount > 0 && (
                  <Button
                    size="sm"
                    variant={activeTab === "training" ? "secondary" : "outline"}
                    onClick={() => setActiveTab("training")}
                    className={cn(
                      "h-8",
                      activeTab === "training" && "bg-orange-100 text-orange-700 border-orange-300 hover:bg-orange-200"
                    )}
                  >
                    <GraduationCap className="w-3.5 h-3.5 mr-1.5" />
                    Training ({trainingCount})
                  </Button>
                )}
                {managementCount > 0 && (
                  <Button
                    size="sm"
                    variant={activeTab === "management" ? "secondary" : "outline"}
                    onClick={() => setActiveTab("management")}
                    className={cn(
                      "h-8",
                      activeTab === "management" && "bg-purple-100 text-purple-700 border-purple-300 hover:bg-purple-200"
                    )}
                  >
                    <Settings className="w-3.5 h-3.5 mr-1.5" />
                    Management ({managementCount})
                  </Button>
                )}
                {itCount > 0 && (
                  <Button
                    size="sm"
                    variant={activeTab === "it" ? "secondary" : "outline"}
                    onClick={() => setActiveTab("it")}
                    className={cn(
                      "h-8",
                      activeTab === "it" && "bg-red-100 text-red-700 border-red-300 hover:bg-red-200"
                    )}
                  >
                    <FolderKanban className="w-3.5 h-3.5 mr-1.5" />
                    IT Support ({itCount})
                  </Button>
                )}
                {devCount > 0 && (
                  <Button
                    size="sm"
                    variant={activeTab === "dev" ? "secondary" : "outline"}
                    onClick={() => setActiveTab("dev")}
                    className={cn(
                      "h-8",
                      activeTab === "dev" && "bg-indigo-100 text-indigo-700 border-indigo-300 hover:bg-indigo-200"
                    )}
                  >
                    <FolderKanban className="w-3.5 h-3.5 mr-1.5" />
                    Development ({devCount})
                  </Button>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by project name, number, or client..."
                  className="pl-9 bg-background"
                  value={searchProject}
                  onChange={(e) => setSearchProject(e.target.value)}
                />
              </div>
              <Button type="button" variant="outline" className="gap-1.5 shrink-0 border-dashed border-blue-400 text-blue-700 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-950/40" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> New project
              </Button>
            </div>

            {selectedKey && (
              <div className="flex items-center">
                <span className="text-sm font-medium mr-2 text-muted-foreground">Selected:</span>
                {(() => {
                  const project = allProjects.find((p) => p._id === selectedKey);
                  return project ? (
                    <Badge
                      variant="default"
                      className={cn(
                        "text-sm py-1",
                        project.isTrainingProject && "bg-orange-500 hover:bg-orange-600",
                        project.isITProject && "bg-red-500 hover:bg-red-600"
                      )}
                    >
                      {project.isTrainingProject && <GraduationCap className="w-3 h-3 mr-1" />}
                      {project.projectName} - #{project.projectNumber}
                    </Badge>
                  ) : null;
                })()}
              </div>
            )}
          </div>

          {/* Project List */}
          <ScrollArea className="flex-1 p-2">
            {loading ? (
              <div className="flex justify-center items-center h-40">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div className="space-y-1">
                {filteredProjects.map((project) => {
                  const isSelected = selectedKey === project._id;
                  const isTraining = project.isTrainingProject;
                  const isManagement = project.isManagementProject;
                  const isIT = project.isITProject;

                  return (
                    <div
                      key={project._id}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-lg cursor-pointer transition-all border-2",
                        // Training projects get orange styling
                        isTraining
                          ? isSelected
                            ? "bg-orange-50 border-orange-400 shadow-sm"
                            : "border-orange-200 hover:bg-orange-50 hover:border-orange-300"
                          : isManagement
                            ? isSelected
                              ? "bg-purple-50 border-purple-400 shadow-sm"
                              : "border-purple-200 hover:bg-purple-50 hover:border-purple-300"
                            : isIT
                              ? isSelected
                                ? "bg-red-50 border-red-400 shadow-sm"
                                : "border-red-200 hover:bg-red-50 hover:border-red-300"
                              : isSelected
                                ? "bg-primary/5 border-primary/30"
                                : "border-transparent hover:bg-muted hover:border-muted-foreground/20"
                      )}
                      onClick={() => setSelectedKey(project._id)}
                    >
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                          {isTraining && (
                            <GraduationCap className="w-4 h-4 text-orange-500 shrink-0" />
                          )}
                          {isManagement && (
                            <Settings className="w-4 h-4 text-purple-500 shrink-0" />
                          )}
                          {isIT && (
                            <FolderKanban className="w-4 h-4 text-red-500 shrink-0" />
                          )}
                          <span className="font-semibold text-sm">
                            {project.projectName}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] h-5 px-1.5 font-normal",
                              isTraining
                                ? "text-orange-600 border-orange-300"
                                : isIT
                                  ? "text-red-600 border-red-300"
                                  : "text-muted-foreground"
                            )}
                          >
                            #{project.projectNumber}
                          </Badge>
                          {isTraining && (
                            <Badge className="bg-orange-100 text-orange-700 border-orange-300 text-[10px] h-5 px-1.5">
                              Training
                            </Badge>
                          )}
                          {isManagement && (
                            <Badge className="bg-purple-100 text-purple-700 border-purple-300 text-[10px] h-5 px-1.5">
                              Management
                            </Badge>
                          )}
                          {isIT && (
                            <Badge className="bg-red-100 text-red-700 border-red-300 text-[10px] h-5 px-1.5">
                              {project.projectKind === "development" ? "Development" : "IT Support"}
                            </Badge>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground mt-1">
                          {project.clientName} {project?.clientDepartment ? `• ${project.clientDepartment}` : ""}
                        </span>
                      </div>
                      {isSelected && <Check className={cn("h-4 w-4", isTraining ? "text-orange-500" : isManagement ? "text-purple-500" : isIT ? "text-red-500" : "text-primary")} />}
                    </div>
                  );
                })}
                {filteredProjects.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground text-sm space-y-3">
                    <p>No projects found{searchProject ? <> matching "{searchProject}"</> : null}</p>
                    <Button type="button" size="sm" className="gap-1.5" onClick={() => setCreating(true)}>
                      <Plus className="h-4 w-4" /> {searchProject ? `Create “${searchProject}”` : "Create a new project"}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </ScrollArea>
        </div>

        <DialogFooter className="px-6 py-4 border-t bg-muted/10 shrink-0">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleSelectProject}
            disabled={!selectedKey}
            className={cn(
              selectedKey && allProjects.find(p => p._id === selectedKey)?.isTrainingProject
              && "bg-orange-500 hover:bg-orange-600",
              selectedKey && allProjects.find(p => p._id === selectedKey)?.isManagementProject
              && "bg-purple-500 hover:bg-purple-600",
              selectedKey && allProjects.find(p => p._id === selectedKey)?.isITProject
              && "bg-red-500 hover:bg-red-600"
            )}
          >
            Select Project
          </Button>
        </DialogFooter>
        </>)}
      </DialogContent>
    </Dialog>
  );
}
