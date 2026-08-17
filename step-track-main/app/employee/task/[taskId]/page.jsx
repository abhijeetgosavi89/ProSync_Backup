"use client";
import isAuth from "@/components/hooksandhoc/IsAuth";
import TaskDetailPage from "@/app/components/TaskDetailPage";

function EmployeeTaskDetailPage({ params }) {
  return <TaskDetailPage taskId={params.taskId} isAdmin={false} />;
}

export default isAuth(EmployeeTaskDetailPage, ["employee", "admin"]);
