"use client";

import { Suspense } from "react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import ProfilePage from "@/app/components/profile/ProfilePage";

/** My profile — the shared, theme-aware profile (see app/components/profile/ProfilePage.jsx). */
function MyProfilePage() {
    return (
        <Suspense fallback={null}>
            <ProfilePage />
        </Suspense>
    );
}

// Everyone signed in has a profile — include every role (Manager / Guest were being bounced to "/").
export default isAuth(MyProfilePage, ["admin", "super", "super developer", "user", "employee", "manager", "guest"]);
