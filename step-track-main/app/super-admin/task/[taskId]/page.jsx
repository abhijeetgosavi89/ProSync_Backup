"use client";
import isAuth from "@/components/hooksandhoc/IsAuth";
import TaskDetailPage from "@/app/components/TaskDetailPage";

function AdminTaskDetailPage({ params }) {
  return <TaskDetailPage taskId={params.taskId} isAdmin={true} />;
}

export default isAuth(AdminTaskDetailPage, ["admin", "Super", "Super Developer"]);
