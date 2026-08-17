"use client";

import { Button, Tooltip, Dropdown, DropdownTrigger, DropdownMenu, DropdownItem } from "@heroui/react";
import {
    Check,
    Clock,
    Copy,
    Trash2,
    Edit,
    MoreHorizontal,
    Calendar,
    UserPlus,
    Bell,
} from "lucide-react";

/**
 * ⚡ QuickActions - Inline action buttons for task rows
 * 
 * Shows:
 * - Quick Complete button
 * - Extend Deadline
 * - Clone Task
 * - More actions dropdown
 */
export default function QuickActions({
    task,
    onComplete,
    onEdit,
    onDelete,
    onClone,
    onExtendDeadline,
    onAssign,
    onReminder,
    compact = false,
    permissions = {},
}) {
    if (compact) {
        // Compact mode - show dropdown only
        return (
            <Dropdown placement="bottom-end">
                <DropdownTrigger>
                    <Button size="sm" variant="light" isIconOnly className="min-w-6 w-6 h-6">
                        <MoreHorizontal size={14} />
                    </Button>
                </DropdownTrigger>
                <DropdownMenu aria-label="Task actions">
                    {permissions.canEdit && (
                        <DropdownItem
                            key="edit"
                            startContent={<Edit size={14} />}
                            onPress={() => onEdit && onEdit(task)}
                        >
                            Edit Task
                        </DropdownItem>
                    )}
                    {permissions.canEdit && (
                        <DropdownItem
                            key="complete"
                            startContent={<Check size={14} />}
                            onPress={() => onComplete && onComplete(task)}
                            color={task.draftingStatus === "Completed" ? "default" : "success"}
                            isDisabled={task.draftingStatus === "Completed"}
                        >
                            {task.draftingStatus === "Completed" ? "Already Completed" : "Mark Complete"}
                        </DropdownItem>
                    )}
                    <DropdownItem
                        key="clone"
                        startContent={<Copy size={14} />}
                        onPress={() => onClone && onClone(task)}
                    >
                        Clone Task
                    </DropdownItem>
                    {permissions.canEdit && (
                        <DropdownItem
                            key="extend"
                            startContent={<Calendar size={14} />}
                            onPress={() => onExtendDeadline && onExtendDeadline(task)}
                        >
                            Extend Deadline
                        </DropdownItem>
                    )}
                    <DropdownItem
                        key="assign"
                        startContent={<UserPlus size={14} />}
                        onPress={() => onAssign && onAssign(task)}
                    >
                        Quick Assign
                    </DropdownItem>
                    <DropdownItem
                        key="reminder"
                        startContent={<Bell size={14} />}
                        onPress={() => onReminder && onReminder(task)}
                    >
                        Set Reminder
                    </DropdownItem>
                    {permissions.canDelete && (
                        <DropdownItem
                            key="delete"
                            startContent={<Trash2 size={14} />}
                            color="danger"
                            onPress={() => onDelete && onDelete(task)}
                        >
                            Delete Task
                        </DropdownItem>
                    )}
                </DropdownMenu>
            </Dropdown>
        );
    }

    // Full mode - show inline buttons
    return (
        <div className="flex items-center gap-1 opacity-60 hover:opacity-100 transition-opacity">
            {/* Quick Complete */}
            {permissions.canEdit && task.draftingStatus !== "Completed" && (
                <Tooltip content="Mark Complete">
                    <Button
                        size="sm"
                        variant="light"
                        color="success"
                        isIconOnly
                        className="min-w-7 w-7 h-7"
                        onPress={() => onComplete && onComplete(task)}
                    >
                        <Check size={14} />
                    </Button>
                </Tooltip>
            )}

            {/* Edit */}
            {permissions.canEdit && (
                <Tooltip content="Edit Task">
                    <Button
                        size="sm"
                        variant="light"
                        isIconOnly
                        className="min-w-7 w-7 h-7"
                        onPress={() => onEdit && onEdit(task)}
                    >
                        <Edit size={14} />
                    </Button>
                </Tooltip>
            )}

            {/* Clone */}
            <Tooltip content="Clone Task">
                <Button
                    size="sm"
                    variant="light"
                    isIconOnly
                    className="min-w-7 w-7 h-7"
                    onPress={() => onClone && onClone(task)}
                >
                    <Copy size={14} />
                </Button>
            </Tooltip>

            {/* More Actions */}
            <Dropdown placement="bottom-end">
                <DropdownTrigger>
                    <Button size="sm" variant="light" isIconOnly className="min-w-7 w-7 h-7">
                        <MoreHorizontal size={14} />
                    </Button>
                </DropdownTrigger>
                <DropdownMenu aria-label="More actions">
                    <DropdownItem
                        key="extend"
                        startContent={<Calendar size={14} />}
                        onPress={() => onExtendDeadline && onExtendDeadline(task)}
                    >
                        Extend Deadline
                    </DropdownItem>
                    <DropdownItem
                        key="assign"
                        startContent={<UserPlus size={14} />}
                        onPress={() => onAssign && onAssign(task)}
                    >
                        Quick Assign
                    </DropdownItem>
                    <DropdownItem
                        key="reminder"
                        startContent={<Bell size={14} />}
                        onPress={() => onReminder && onReminder(task)}
                    >
                        Set Reminder
                    </DropdownItem>
                    {permissions.canDelete && (
                        <DropdownItem
                            key="delete"
                            startContent={<Trash2 size={14} />}
                            color="danger"
                            onPress={() => onDelete && onDelete(task)}
                        >
                            Delete Task
                        </DropdownItem>
                    )}
                </DropdownMenu>
            </Dropdown>
        </div>
    );
}
