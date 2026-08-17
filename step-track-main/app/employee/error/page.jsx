"use client";

import React from "react";
import ErrorSynopsis from "../components/ErrorSynopsis";
import isAuth from "@/components/hooksandhoc/IsAuth";

function ErrorPage() {
  return <ErrorSynopsis />;
}

export default isAuth(ErrorPage);
