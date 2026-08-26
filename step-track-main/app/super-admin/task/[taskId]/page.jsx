"use client";
import React, { use } from "react";
import { useParams } from "next/navigation";
import isAuth from "@/components/hooksandhoc/IsAuth";
import TaskDetailPage from "@/app/components/TaskDetailPage";

function AdminTaskDetailPage({ params }) {
  const routeParams = useParams();
  const resolvedParams = params ? (typeof params.then === "function" ? use(params) : params) : null;
  const taskId = routeParams?.taskId || resolvedParams?.taskId;
  return <TaskDetailPage taskId={taskId} isAdmin={true} />;
}

export default isAuth(AdminTaskDetailPage, ["admin", "Super", "Super Developer"]);
