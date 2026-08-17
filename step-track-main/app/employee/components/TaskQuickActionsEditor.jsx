"use client";

import React, { useState, useEffect } from "react";
import {
  Card,
  CardBody,
  CardHeader,
  Button,
  Input,
  Switch,
  Tooltip,
  Chip,
  Divider,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
} from "@heroui/react";
import {
  FileText,
  ExternalLink,
  FolderOpen,
  AlertCircle,
  Save,
  X,
  Edit3,
  Link2,
  Check,
  HelpCircle,
  Copy,
  History,
  Pencil,
  Globe,
  Server,
} from "lucide-react";
import { addToast } from "@heroui/toast";
import { PostCall, PatchCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";

/**
 * TaskQuickActionsEditor - Professional component for employees to view & edit task quick links
 *
 * Features:
 * - View/Edit Log Sheet Link, Network Share Path
 * - Toggle Query/RFI and Project Log Sheet status
 * - Audit trail awareness
 * - Professional UI with validation
 */
export default function TaskQuickActionsEditor({
  task,
  onUpdate,
  isOpen,
  onClose,
  readOnly = false,
}) {
  const user = useSelector((state) => state.user.user);

  // Form state
  const [formData, setFormData] = useState({
    logSheetLink: "",
    networkSharePath: "",
    queryRfi: false,
    projectLogSheet: false,
  });

  const [originalData, setOriginalData] = useState({});
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});

  // Initialize form data when task changes (only on task ID change, not on every update)
  useEffect(() => {
    if (task) {
      const data = {
        logSheetLink: task.logSheetLink || "",
        networkSharePath: task.networkSharePath || "",
        queryRfi: task.queryRfi || false,
        projectLogSheet: task.projectLogSheet || false,
      };
      setFormData(data);
      setOriginalData(data);
      // Only reset editing state when task ID changes (opening a different task)
      // Don't reset if user is currently editing to avoid disrupting their session
      if (!isEditing) {
        setIsEditing(false);
        setHasChanges(false);
      }
    }
  }, [task?._id]); // Only run when task ID changes, not on every prop update

  // Check for changes
  useEffect(() => {
    const changed =
      formData.logSheetLink !== originalData.logSheetLink ||
      formData.networkSharePath !== originalData.networkSharePath ||
      formData.queryRfi !== originalData.queryRfi ||
      formData.projectLogSheet !== originalData.projectLogSheet;

    setHasChanges(changed);
  }, [formData, originalData]);

  // URL validation
  const isValidUrl = (string) => {
    if (!string) return true; // Empty is valid
    try {
      // Allow file:// protocol and network paths starting with //
      if (
        string.startsWith("file://") ||
        string.startsWith("//") ||
        string.startsWith("\\\\")
      ) {
        return true;
      }
      new URL(string);
      return true;
    } catch {
      return false;
    }
  };

  // Handle input change
  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));

    // Clear validation error on change
    if (validationErrors[field]) {
      setValidationErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  // Validate form
  const validateForm = () => {
    const errors = {};

    if (formData.logSheetLink && !isValidUrl(formData.logSheetLink)) {
      errors.logSheetLink = "Please enter a valid URL";
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Save changes
  const handleSave = async () => {
    if (!validateForm()) {
      addToast({
        title: "Validation Error",
        description: "Please fix the errors before saving",
        color: "danger",
      });
      return;
    }

    if (!hasChanges) {
      addToast({
        title: "No Changes",
        description: "No changes were made to save",
        color: "warning",
      });
      return;
    }

    setIsSaving(true);

    try {
      const response = await PatchCall(
        "task/quick-links",
        {
          taskId: task._id,
          logSheetLink: formData.logSheetLink,
          networkSharePath: formData.networkSharePath,
          queryRfi: formData.queryRfi,
          projectLogSheet: formData.projectLogSheet,
        },
        user.token
      );

      if (response.status === 200) {
        addToast({
          title: "✅ Saved Successfully",
          description: "Task links updated. Changes have been logged.",
          color: "success",
        });

        setOriginalData({ ...formData });
        setIsEditing(false);
        setHasChanges(false);

        // Callback to parent to refresh task data
        if (onUpdate) {
          onUpdate(response.data?.task);
        }
      } else {
        throw new Error(response.data?.message || "Failed to save changes");
      }
    } catch (error) {
      console.error("Error saving quick links:", error);
      addToast({
        title: "Save Failed",
        description: error.message || "Could not save changes. Please try again.",
        color: "danger",
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Cancel editing
  const handleCancel = () => {
    setFormData({ ...originalData });
    setIsEditing(false);
    setHasChanges(false);
    setValidationErrors({});
  };

  // Copy to clipboard
  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text);
    addToast({
      title: "Copied!",
      description: `${label} copied to clipboard`,
      color: "success",
    });
  };

  // Open URL in new tab
  const openUrl = (url) => {
    if (url) {
      window.open(url, "_blank");
    }
  };

  // Link field component
  const LinkField = ({ icon: Icon, label, field, placeholder, helpText }) => {
    const value = formData[field];
    const error = validationErrors[field];
    const hasValue = Boolean(value);

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300 flex items-center gap-2">
            <Icon className="h-4 w-4 text-gray-500" />
            {label}
          </label>
          {hasValue && !isEditing && (
            <div className="flex items-center gap-1">
              <Tooltip content="Copy link">
                <Button
                  size="sm"
                  variant="light"
                  isIconOnly
                  className="h-7 w-7 min-w-0"
                  onPress={() => copyToClipboard(value, label)}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </Tooltip>
              <Tooltip content="Open in new tab">
                <Button
                  size="sm"
                  variant="light"
                  isIconOnly
                  className="h-7 w-7 min-w-0"
                  onPress={() => openUrl(value)}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </Tooltip>
            </div>
          )}
        </div>

        {isEditing ? (
          <Input
            value={value}
            onChange={(e) => handleChange(field, e.target.value)}
            placeholder={placeholder}
            size="sm"
            variant="bordered"
            isInvalid={Boolean(error)}
            errorMessage={error}
            classNames={{
              input: "text-sm",
              inputWrapper:
                "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700",
            }}
            startContent={<Link2 className="h-4 w-4 text-gray-400" />}
          />
        ) : (
          <div
            className={`
            p-3 rounded-lg border transition-all
            ${hasValue
                ? "bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/20 dark:to-indigo-950/20 border-blue-200 dark:border-blue-800"
                : "bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700 border-dashed"
              }
          `}
          >
            {hasValue ? (
              <a
                href={value}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-blue-600 dark:text-blue-400 hover:underline break-all flex items-center gap-2"
              >
                <Globe className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{value}</span>
              </a>
            ) : (
              <span className="text-sm text-gray-400 italic flex items-center gap-2">
                <Link2 className="h-3.5 w-3.5" />
                Not set - Click edit to add
              </span>
            )}
          </div>
        )}

        {helpText && (
          <p className="text-xs text-gray-500 flex items-center gap-1">
            <HelpCircle className="h-3 w-3" />
            {helpText}
          </p>
        )}
      </div>
    );
  };

  // Toggle field component
  const ToggleField = ({ icon: Icon, label, field, description, color }) => {
    const value = formData[field];

    return (
      <div
        className={`
        p-4 rounded-xl border-2 transition-all duration-200
        ${value
            ? `bg-${color}-50 dark:bg-${color}-950/20 border-${color}-300 dark:border-${color}-700`
            : "bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700"
          }
      `}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`
              p-2 rounded-lg
              ${value
                  ? `bg-${color}-100 dark:bg-${color}-900/50`
                  : "bg-gray-200 dark:bg-gray-700"
                }
            `}
            >
              <Icon
                className={`h-5 w-5 ${value
                    ? `text-${color}-600 dark:text-${color}-400`
                    : "text-gray-500"
                  }`}
              />
            </div>
            <div>
              <p
                className={`font-medium ${value
                    ? `text-${color}-700 dark:text-${color}-300`
                    : "text-gray-700 dark:text-gray-300"
                  }`}
              >
                {label}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {description}
              </p>
            </div>
          </div>

          <Switch
            isSelected={value}
            onValueChange={(checked) => handleChange(field, checked)}
            isDisabled={!isEditing}
            color={color === "yellow" ? "warning" : "primary"}
            size="sm"
          />
        </div>
      </div>
    );
  };

  if (!task) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="2xl"
      scrollBehavior="inside"
      classNames={{
        base: "bg-white dark:bg-gray-900",
        header: "border-b border-gray-200 dark:border-gray-700",
        footer: "border-t border-gray-200 dark:border-gray-700",
      }}
    >
      <ModalContent>
        <ModalHeader className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg">
              <Edit3 className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Quick Actions & Links
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {task.project?.projectNumber} • {task.project?.projectName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasChanges && (
              <Chip
                size="sm"
                color="warning"
                variant="flat"
                startContent={<AlertCircle className="h-3 w-3" />}
              >
                Unsaved Changes
              </Chip>
            )}
          </div>
        </ModalHeader>

        <ModalBody className="py-6">
          <div className="space-y-6">
            {/* Status Toggles Section */}
            <div>
              <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                Task Status Flags
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <ToggleField
                  icon={HelpCircle}
                  label="Query / RFI"
                  field="queryRfi"
                  description="Request for Information pending"
                  color="yellow"
                />
                <ToggleField
                  icon={FileText}
                  label="Project Log Sheet"
                  field="projectLogSheet"
                  description="Log sheet has been created"
                  color="blue"
                />
              </div>
            </div>

            <Divider />

            {/* Links Section */}
            <div>
              <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 flex items-center gap-2">
                <Link2 className="h-4 w-4" />
                Resource Links
              </h4>
              <div className="space-y-5">
                <LinkField
                  icon={FileText}
                  label="Log Sheet Link"
                  field="logSheetLink"
                  placeholder="https://docs.google.com/spreadsheets/..."
                  helpText="Google Sheets or Excel Online link to the log sheet"
                />


                <LinkField
                  icon={Server}
                  label="Network Share Path"
                  field="networkSharePath"
                  placeholder="file:///N:/Projects/... or \\\\server\\share\\..."
                  helpText="Network folder path or file:// URL to project files"
                />
              </div>
            </div>

            {/* Audit Notice */}
            <div className="mt-4 p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-lg">
              <div className="flex items-start gap-2">
                <History className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
                    Audit Trail Enabled
                  </p>
                  <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                    All changes to these fields are automatically logged with
                    your name, timestamp, and the before/after values for
                    compliance and tracking.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </ModalBody>

        <ModalFooter>
          <div className="flex items-center justify-between w-full">
            <div className="text-xs text-gray-500">
              {isEditing
                ? "Click Save to apply changes"
                : "Click Edit to modify links"}
            </div>
            <div className="flex gap-2">
              {isEditing ? (
                <>
                  <Button
                    variant="flat"
                    onPress={handleCancel}
                    startContent={<X className="h-4 w-4" />}
                  >
                    Cancel
                  </Button>
                  <Button
                    color="primary"
                    onPress={handleSave}
                    isLoading={isSaving}
                    isDisabled={!hasChanges}
                    startContent={!isSaving && <Save className="h-4 w-4" />}
                  >
                    Save Changes
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="flat" onPress={onClose}>
                    Close
                  </Button>
                  <Button
                    color="primary"
                    variant="flat"
                    onPress={() => setIsEditing(true)}
                    startContent={<Pencil className="h-4 w-4" />}
                  >
                    Edit Links
                  </Button>
                </>
              )}
            </div>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

