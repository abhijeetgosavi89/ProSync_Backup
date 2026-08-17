"use client";
import { DeleteCall, GetCall } from "@/app/assets/apicall";
import { Button } from "@heroui/button";
import { Chip, Tab, Tabs } from "@heroui/react";
import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import CustomTable from "@/app/components/CustomTable";
import moment from "moment";
import { addToast } from "@heroui/toast";
import { DeleteIcon, EditIcon } from "@/app/utilities/icons";

export default function Project() {
  const [currentTab, setCurrentTab] = useState("Training Project");
  const [projectList, setProjectList] = useState([]);
  const [trainingProjectList, setTrainingProjectList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [selectedProject, setSelectedProject] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [addProjectModal, setAddProjectModal] = useState(false);
  const [addTrainingProject, setAddTrainingProject] = useState(false);
  const [forPurpose, setForPurpose] = useState("add");
  const [theme, setTheme] = useState("light");

  const user = useSelector((state) => state.user.user);

  useEffect(() => {
    getProject();
    getTrainingProject();

    // Check if there's a theme preference stored
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme) {
      setTheme(savedTheme);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light";
    setTheme(newTheme);
    localStorage.setItem("theme", newTheme);
  };

  const getProject = async () => {
    setLoading(true);
    try {
      const res = await GetCall("project/all", "", user.token);
      if (res.status == 200) {
        setProjectList(res.data.projects);
      }
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  const getTrainingProject = async () => {
    setLoading(true);
    try {
      const res = await GetCall("training-project/all", {}, user.token);
      if (res.status == 200) {
        setTrainingProjectList(res.data.projects);
      }
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  // Define columns for Live Project table
  const liveProjectColumns = [
    { name: "Project Number", key: "projectNumber", isBold: true },
    { name: "Project Name", key: "projectName" },
    { name: "Client Name", key: "clientName" },
    { name: "Department", key: "clientDepartment" },
    { name: "Project Type", key: "projectType" },
    { name: "Project Owner", key: "taskOwnerName" },
    { name: "Project Date", key: "projectDate" },
    { name: "Status", key: "status", align: "center" },
  ];

  // Define columns for Training Project table
  const trainingProjectColumns = [
    { name: "Client Name", key: "clientName", isBold: true },
    { name: "Project Name", key: "projectName" },
    { name: "Project Owner", key: "recordOwnerName" },
  ];

  // Format data for Live Project table
  const formattedLiveProjectData = projectList.map((item) => ({
    id: item._id,
    projectNumber: item.projectNumber,
    projectName: item.projectName,
    clientName: item.clientName,
    clientDepartment: item.clientDepartment,
    projectType: item.projectType,
    taskOwnerName: item.taskOwnerName,
    projectDate: moment(item.projectDate).format("MMMM DD, YYYY"),
    status: null, // Will be rendered in custom row
    isDeleted: item.isDeleted,
    originalData: item, // Keep original data for edit and delete
  }));

  // Format data for Training Project table
  const formattedTrainingProjectData = trainingProjectList.map((item) => ({
    id: item._id,
    clientName: item.clientName,
    projectName: item.projectName,
    recordOwnerName: item.recordOwnerName,
    originalData: item, // Keep original data for edit and delete
  }));

  // Custom row rendering for Live Project
  const renderLiveProjectRow = (item, index, styles) => (
    <tr key={index} className={styles.tr}>
      <td className={styles.tdBold}>{item.projectNumber}</td>
      <td className={styles.td}>{item.projectName}</td>
      <td className={styles.td}>{item.clientName}</td>
      <td className={styles.td}>{item.clientDepartment}</td>
      <td className={styles.td}>{item.projectType}</td>
      <td className={styles.td}>{item.taskOwnerName}</td>
      <td className={styles.td}>{item.projectDate}</td>
      <td className={`${styles.td} text-center`}>
        {item.isDeleted ? (
          <Chip size="sm" color="danger" variant="faded">
            Deleted
          </Chip>
        ) : (
          <Chip size="sm" color="success" variant="faded">
            Present
          </Chip>
        )}
      </td>
    </tr>
  );

  // Custom row rendering for Training Project
  const renderTrainingProjectRow = (item, index, styles) => (
    <tr key={index} className={styles.tr}>
      <td className={styles.tdBold}>{item.clientName}</td>
      <td className={styles.td}>{item.projectName}</td>
      <td className={styles.td}>{item.recordOwnerName}</td>
    </tr>
  );

  const handleSelection = (e) => {
    setCurrentTab(e);
  };

  const LiveProject = () => {
    return (
      <div className="mt-4">
        <CustomTable
          columns={liveProjectColumns}
          data={formattedLiveProjectData}
          loading={loading}
          renderRow={renderLiveProjectRow}
          theme={theme}
        />
      </div>
    );
  };

  const TrainingProject = () => {
    return (
      <div className="mt-4">
        <CustomTable
          columns={trainingProjectColumns}
          data={formattedTrainingProjectData}
          loading={loading}
          renderRow={renderTrainingProjectRow}
          theme={theme}
        />
      </div>
    );
  };

  return (
    <>
      <div
        className={`flex flex-col p-4 gap-2 w-full rounded-2xl backdrop-blur-xl border border-white/10`}
        style={{
          background: 'rgba(30, 30, 40, 0.4)',
        }}
      >

        <div className="flex flex-col w-full">
          <Tabs
            aria-label="Project Types"
            onSelectionChange={handleSelection}
            classNames={{
              tabList: "bg-white/5 border border-white/10 backdrop-blur-md rounded-xl p-1",
              cursor: "bg-white/20 backdrop-blur-md",
              tab: "text-gray-300 data-[selected=true]:text-white",
              tabContent: "group-data-[selected=true]:text-white"
            }}
          >
            <Tab key="Live Project" title="Live Project">
              <LiveProject />
            </Tab>
            <Tab key="Training Project" title="Training Project">
              <TrainingProject />
            </Tab>
          </Tabs>
        </div>
      </div>

    </>
  );
}
