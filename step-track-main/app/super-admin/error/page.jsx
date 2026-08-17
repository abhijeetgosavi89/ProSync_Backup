"use client";
import React from "react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import ErrorSynopsis from "@/app/employee/components/ErrorSynopsis";

function AdminErrorPage() {
  return <ErrorSynopsis />;
}

export default isAuth(AdminErrorPage, ["admin", "Super", "Super Developer"]);
