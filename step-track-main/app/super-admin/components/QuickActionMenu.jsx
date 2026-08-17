"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Plus,
    ClipboardList,
    Users,
    Building2,
    AlertTriangle,
    Tag,
    FileText,
    CalendarDays,
    Keyboard,
    X,
} from "lucide-react";

/**
 * QuickActionMenu - Floating action button for quick navigation
 * Reduces click-depth for common actions
 */
export default function QuickActionMenu() {
    const router = useRouter();
    const [isShortcutDialogOpen, setIsShortcutDialogOpen] = useState(false);

    const quickActions = [
        {
            label: "New Task",
            icon: ClipboardList,
            href: "/super-admin/taskScheduleV2",
            shortcut: "T",
            color: "text-blue-500",
        },
        {
            label: "Add Employee",
            icon: Users,
            href: "/super-admin/employee",
            shortcut: "E",
            color: "text-green-500",
        },
        {
            label: "Add Project",
            icon: Building2,
            href: "/super-admin/projects",
            shortcut: "P",
            color: "text-purple-500",
        },
        {
            label: "Add Error Code",
            icon: AlertTriangle,
            href: "/super-admin/error",
            shortcut: "Q",
            color: "text-red-500",
        },
        {
            label: "Order Types",
            icon: Tag,
            href: "/super-admin/order-types",
            shortcut: "O",
            color: "text-amber-500",
        },
        {
            label: "Reports",
            icon: FileText,
            href: "/super-admin/reports",
            shortcut: "R",
            color: "text-cyan-500",
        },
        {
            label: "Manage Leave",
            icon: CalendarDays,
            href: "/super-admin/manageLeave",
            shortcut: "L",
            color: "text-violet-500",
        },
    ];

    // Keyboard shortcuts
    React.useEffect(() => {
        const handleKeyDown = (e) => {
            // Check if user is typing in an input
            if (
                e.target.tagName === "INPUT" ||
                e.target.tagName === "TEXTAREA" ||
                e.target.isContentEditable
            ) {
                return;
            }

            // Alt + Key shortcuts
            if (e.altKey) {
                const action = quickActions.find(
                    (a) => a.shortcut.toLowerCase() === e.key.toLowerCase()
                );
                if (action) {
                    e.preventDefault();
                    router.push(action.href);
                }

                // Alt + / to show shortcuts
                if (e.key === "/") {
                    e.preventDefault();
                    setIsShortcutDialogOpen(true);
                }
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [router, quickActions]);

    return (
        <>
            {/* Floating Action Button */}
            <div className="fixed bottom-6 right-6 z-50">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            size="lg"
                            className="rounded-full w-14 h-14 shadow-lg bg-gradient-to-br from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 transition-all duration-300 hover:scale-110"
                        >
                            <Plus className="w-6 h-6 text-white" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56 mb-2">
                        <DropdownMenuLabel className="flex items-center justify-between">
                            Quick Actions
                            <span className="text-xs text-gray-400">Alt + Key</span>
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {quickActions.map((action) => (
                            <DropdownMenuItem
                                key={action.href}
                                onClick={() => router.push(action.href)}
                                className="cursor-pointer"
                            >
                                <action.icon className={`w-4 h-4 mr-2 ${action.color}`} />
                                <span className="flex-1">{action.label}</span>
                                <kbd className="ml-2 px-1.5 py-0.5 text-xs font-mono bg-gray-100 dark:bg-gray-700 rounded">
                                    Alt+{action.shortcut}
                                </kbd>
                            </DropdownMenuItem>
                        ))}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            onClick={() => setIsShortcutDialogOpen(true)}
                            className="cursor-pointer text-gray-500"
                        >
                            <Keyboard className="w-4 h-4 mr-2" />
                            <span>View All Shortcuts</span>
                            <kbd className="ml-auto px-1.5 py-0.5 text-xs font-mono bg-gray-100 dark:bg-gray-700 rounded">
                                Alt+/
                            </kbd>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* Keyboard Shortcuts Dialog */}
            <Dialog open={isShortcutDialogOpen} onOpenChange={setIsShortcutDialogOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Keyboard className="w-5 h-5" />
                            Keyboard Shortcuts
                        </DialogTitle>
                        <DialogDescription>
                            Use these shortcuts to navigate quickly
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-4">
                        {quickActions.map((action) => (
                            <div
                                key={action.href}
                                className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800"
                            >
                                <div className="flex items-center gap-2">
                                    <action.icon className={`w-4 h-4 ${action.color}`} />
                                    <span className="text-sm">{action.label}</span>
                                </div>
                                <kbd className="px-2 py-1 text-xs font-mono bg-gray-100 dark:bg-gray-700 rounded">
                                    Alt + {action.shortcut}
                                </kbd>
                            </div>
                        ))}
                        <div className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 border-t pt-4 mt-4">
                            <div className="flex items-center gap-2">
                                <Keyboard className="w-4 h-4 text-gray-500" />
                                <span className="text-sm">Show this dialog</span>
                            </div>
                            <kbd className="px-2 py-1 text-xs font-mono bg-gray-100 dark:bg-gray-700 rounded">
                                Alt + /
                            </kbd>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
