"use client";

import React, { useState, useEffect } from "react";
import {
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Button,
    Input,
    Textarea,
    Select,
    SelectItem,
} from "@heroui/react";
import { useSelector } from "react-redux";
import { PostCall } from "@/app/assets/apicall";
import { addToast } from "@heroui/toast";
import { FolderKanban, Save, X } from "lucide-react";

/**
 * AddITProject - Modal for creating/editing IT projects
 * Only Super Admin and Super Developer can add/edit
 */
export default function AddITProject({
    isOpen,
    onClose,
    forPurpose = "add",
    selectedProject = null,
    onSuccess,
    kind = "support",
}) {
    const isDev = kind === "development";
    const noun = isDev ? "Development project" : "IT Support project";
    const user = useSelector((state) => state.user.user);
    const [loading, setLoading] = useState(false);

    // Form state
    const [projectName, setProjectName] = useState("");
    const [description, setDescription] = useState("");
    const [category, setCategory] = useState("Software");

    // Category options for IT Projects
    const categoryOptions = isDev ? [
        { key: "Software", label: "Software / Web app" },
        { key: "Automation", label: "Automation & Scripts" },
        { key: "Integration", label: "Integrations & APIs" },
        { key: "Data", label: "Data & Reports" },
        { key: "Infrastructure", label: "Cloud & Devops" },
        { key: "Other", label: "Other" },
    ] : [
        { key: "Software", label: "Software & Licences" },
        { key: "Hardware", label: "Hardware Infrastructure" },
        { key: "Network", label: "Network & Systems" },
        { key: "Security", label: "Cybersecurity & Access" },
        { key: "Support", label: "IT Support / Helpdesk" },
        { key: "Infrastructure", label: "Cloud & Devops" },
        { key: "Other", label: "Other" },
    ];

    // Populate form when editing
    useEffect(() => {
        if (forPurpose === "edit" && selectedProject) {
            setProjectName(selectedProject.projectName || "");
            setDescription(selectedProject.description || "");
            setCategory(selectedProject.category || "Software");
        } else {
            // Reset form for new project
            setProjectName("");
            setDescription("");
            setCategory("Software");
        }
    }, [forPurpose, selectedProject, isOpen]);

    const handleSubmit = async () => {
        if (!projectName.trim()) {
            addToast({
                title: "Validation Error",
                description: "Project name is required",
                color: "danger",
            });
            return;
        }

        setLoading(true);
        try {
            const payload = {
                projectName: projectName.trim(),
                description: description.trim(),
                category,
                ...(forPurpose === "edit" ? {} : { projectKind: isDev ? "development" : "support" }),
            };

            let res;
            if (forPurpose === "edit" && selectedProject) {
                res = await PostCall(
                    "it-project/update",
                    { ...payload, projectId: selectedProject._id },
                    user.token,
                    "PUT"
                );
            } else {
                res = await PostCall("it-project/create", payload, user.token);
            }

            if (res.status === 200 || res.status === 201) {
                addToast({
                    title: "Success",
                    description: forPurpose === "edit"
                        ? `${noun} updated successfully`
                        : `${noun} created successfully`,
                    color: "success",
                });
                onSuccess?.();
                onClose();
            } else {
                addToast({
                    title: "Error",
                    description: res.data?.message || "Failed to save project",
                    color: "danger",
                });
            }
        } catch (error) {
            console.error("Error saving IT project:", error);
            addToast({
                title: "Error",
                description: "An error occurred while saving",
                color: "danger",
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="md">
            <ModalContent>
                <ModalHeader className="flex items-center gap-2">
                    <FolderKanban className="w-5 h-5 text-primary" />
                    {forPurpose === "edit" ? `Edit ${noun}` : `Add ${noun}`}
                </ModalHeader>
                <ModalBody>
                    <div className="space-y-4">
                        <Input
                            label="Project Name"
                            placeholder="Enter project name"
                            value={projectName}
                            onChange={(e) => setProjectName(e.target.value)}
                            isRequired
                            maxLength={200}
                            description={`${projectName.length}/200 characters`}
                        />

                        <Textarea
                            label="Description"
                            placeholder="Enter project description (optional)"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            maxLength={500}
                            description={`${description.length}/500 characters`}
                            minRows={2}
                            maxRows={4}
                        />

                        <Select
                            label="Category"
                            selectedKeys={[category]}
                            onSelectionChange={(keys) => setCategory(Array.from(keys)[0])}
                        >
                            {categoryOptions.map((opt) => (
                                <SelectItem key={opt.key}>{opt.label}</SelectItem>
                            ))}
                        </Select>
                    </div>
                </ModalBody>
                <ModalFooter>
                    <Button variant="light" onPress={onClose} startContent={<X size={16} />}>
                        Cancel
                    </Button>
                    <Button
                        color="primary"
                        onPress={handleSubmit}
                        isLoading={loading}
                        startContent={!loading && <Save size={16} />}
                    >
                        {forPurpose === "edit" ? "Update" : "Create"}
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}
