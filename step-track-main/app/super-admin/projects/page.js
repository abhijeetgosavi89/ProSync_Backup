import React from "react";
import Project from "./components/Project";
import RequirePermission from "@/app/components/RequirePermission";

export default function page() {
  return (
    <RequirePermission permissionKey="project.view">
      <Project />
    </RequirePermission>
  );
}
