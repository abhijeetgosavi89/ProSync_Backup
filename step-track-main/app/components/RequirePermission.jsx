"use client";
import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import { Shield } from "lucide-react";
import { Button } from "@heroui/react";

const RequirePermission = ({ permissionKey, children }) => {
    const user = useSelector((state) => state.user.user);
    const [isAuthorized, setIsAuthorized] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        if (user) {
            const role = user.userRole;
            const isSuperAdmin = role === "Super" || role === "Super Developer";

            // Grant access if super admin or has specific permission
            if (isSuperAdmin || (user.permissions && user.permissions.includes(permissionKey))) {
                setIsAuthorized(true);
            } else {
                setIsAuthorized(false);
            }
            setIsLoading(false);
        }
    }, [user, permissionKey]);

    if (isLoading) {
        return (
            <div className="w-full h-screen flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
        );
    }

    if (!isAuthorized) {
        return (
            <div className="w-full h-full min-h-[500px] flex flex-col items-center justify-center p-8 text-center animate-fade-in">
                <div className="bg-red-50 dark:bg-red-900/20 p-6 rounded-full mb-6">
                    <Shield className="w-16 h-16 text-red-500" />
                </div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Access Denied</h2>
                <p className="text-gray-600 dark:text-gray-400 max-w-md mb-8">
                    You do not have permission to view this page. If you believe this is an error, please contact your system administrator.
                </p>
                <Button
                    color="primary"
                    variant="flat"
                    onPress={() => router.back()}
                >
                    Go Back
                </Button>
            </div>
        );
    }

    return <>{children}</>;
};

export default RequirePermission;
