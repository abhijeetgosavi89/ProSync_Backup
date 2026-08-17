"use client";
import React from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, AlertTriangle, Trash2, CheckCircle2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * ConfirmDialog - Reusable confirmation dialog for delete/actions
 * Uses Dialog component instead of AlertDialog for React 19 compatibility
 */
export function ConfirmDialog({
    isOpen,
    onClose,
    onConfirm,
    title = "Are you sure?",
    description = "This action cannot be undone.",
    confirmText = "Confirm",
    cancelText = "Cancel",
    variant = "danger", // danger, warning, info, success
    isLoading = false,
}) {
    const variantConfig = {
        danger: {
            icon: Trash2,
            iconBg: "bg-red-100 dark:bg-red-900/30",
            iconColor: "text-red-600",
            buttonClass: "bg-red-600 hover:bg-red-700 text-white",
        },
        warning: {
            icon: AlertTriangle,
            iconBg: "bg-amber-100 dark:bg-amber-900/30",
            iconColor: "text-amber-600",
            buttonClass: "bg-amber-600 hover:bg-amber-700 text-white",
        },
        info: {
            icon: CheckCircle2,
            iconBg: "bg-blue-100 dark:bg-blue-900/30",
            iconColor: "text-blue-600",
            buttonClass: "bg-blue-600 hover:bg-blue-700 text-white",
        },
        success: {
            icon: CheckCircle2,
            iconBg: "bg-green-100 dark:bg-green-900/30",
            iconColor: "text-green-600",
            buttonClass: "bg-green-600 hover:bg-green-700 text-white",
        },
    };

    const config = variantConfig[variant] || variantConfig.danger;
    const Icon = config.icon;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <div className="flex items-start gap-4">
                        <div className={cn("p-3 rounded-full", config.iconBg)}>
                            <Icon className={cn("w-6 h-6", config.iconColor)} />
                        </div>
                        <div className="flex-1">
                            <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
                            <DialogDescription className="mt-2 text-sm text-muted-foreground">
                                {description}
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>
                <DialogFooter className="flex-row justify-end gap-2 sm:gap-2">
                    <Button
                        variant="outline"
                        onClick={() => onClose(false)}
                        disabled={isLoading}
                    >
                        {cancelText}
                    </Button>
                    <Button
                        className={config.buttonClass}
                        onClick={onConfirm}
                        disabled={isLoading}
                    >
                        {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                        {confirmText}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * DeleteConfirmDialog - Specialized for delete operations
 */
export function DeleteConfirmDialog({
    isOpen,
    onClose,
    onConfirm,
    itemName = "this item",
    isLoading = false,
}) {
    return (
        <ConfirmDialog
            isOpen={isOpen}
            onClose={onClose}
            onConfirm={onConfirm}
            title="Delete Confirmation"
            description={`Are you sure you want to delete ${itemName}? This action cannot be undone.`}
            confirmText="Delete"
            cancelText="Cancel"
            variant="danger"
            isLoading={isLoading}
        />
    );
}

/**
 * SuccessDialog - For success confirmations
 */
export function SuccessDialog({
    isOpen,
    onClose,
    title = "Success!",
    description = "Operation completed successfully.",
}) {
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <div className="flex flex-col items-center text-center">
                        <div className="p-3 rounded-full bg-green-100 dark:bg-green-900/30 mb-4">
                            <CheckCircle2 className="w-8 h-8 text-green-600" />
                        </div>
                        <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
                        <DialogDescription className="mt-2 text-sm text-muted-foreground">
                            {description}
                        </DialogDescription>
                    </div>
                </DialogHeader>
                <DialogFooter className="justify-center">
                    <Button onClick={() => onClose(false)}>OK</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * ErrorDialog - For error messages
 */
export function ErrorDialog({
    isOpen,
    onClose,
    title = "Error",
    description = "Something went wrong. Please try again.",
}) {
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <div className="flex flex-col items-center text-center">
                        <div className="p-3 rounded-full bg-red-100 dark:bg-red-900/30 mb-4">
                            <XCircle className="w-8 h-8 text-red-600" />
                        </div>
                        <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
                        <DialogDescription className="mt-2 text-sm text-muted-foreground">
                            {description}
                        </DialogDescription>
                    </div>
                </DialogHeader>
                <DialogFooter className="justify-center">
                    <Button onClick={() => onClose(false)}>OK</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export default ConfirmDialog;
