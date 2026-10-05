"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import ProfilePage from "@/app/components/profile/ProfilePage";
import HrGuard from "../../components/HrGuard";

/** Any employee's full profile — HR Access and Super Developer. */
export default function HrEmployeeProfilePage() {
    const { id } = useParams();
    return (
        <HrGuard>
            <Suspense fallback={null}>
                <ProfilePage employeeId={id} backHref="/hr/records" />
            </Suspense>
        </HrGuard>
    );
}
