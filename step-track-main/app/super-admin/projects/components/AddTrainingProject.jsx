"use client";
import { Button } from "@heroui/button";
import {
  Autocomplete,
  AutocompleteItem,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
} from "@heroui/react";
import { useEffect, useState } from "react";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";

const AddTrainingProject = ({
  isOpen,
  onClose,
  For,
  selectedProject,
  setSelectedProject,
  reLoad,
}) => {
  const user = useSelector((state) => state.user.user);
  const [projectDetails, setProjectDetails] = useState({});
  const [loading, setLoading] = useState(false);
  const [employee, setEmployee] = useState([]);
  const [client, setClient] = useState([]);
  const [validationErrors, setValidationErrors] = useState({});

  // Validate form before submission
  const validateForm = () => {
    const errors = {};

    if (!projectDetails.client || !projectDetails.client._id) {
      errors.client = "Please select a client. This is required to associate the project.";
    }

    if (!projectDetails.projectName || projectDetails.projectName.trim() === "") {
      errors.projectName = "Please enter a project name. This is required.";
    } else if (projectDetails.projectName.trim().length < 2) {
      errors.projectName = "Project name must be at least 2 characters long.";
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Clear validation error when field changes
  const clearValidationError = (field) => {
    if (validationErrors[field]) {
      setValidationErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  useEffect(() => {
    if (isOpen) {
      getEmployee();
      getClient();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (For === "edit" && selectedProject) {
      console.log('selectedProject=====>', selectedProject);
      console.log('clientId=====>', selectedProject?.clientId);

      // ✅ FIXED: Correct data structure access
      setProjectDetails({
        projectName: selectedProject?.projectName || "",
        client: {
          // ✅ FIX: Based on your console.log, it seems clientId might be populated or a string
          name: selectedProject?.clientName || selectedProject?.clientId?.name,
          _id: selectedProject?.clientId?._id || selectedProject?.clientId, // Handle both cases
        },
        id: selectedProject?._id,
      });
    } else if (For === "add") {
      setProjectDetails({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [For, selectedProject]);

  const handelAddProject = async () => {
    // Validate before submission
    if (!validateForm()) {
      addToast({
        title: "Validation Error",
        description: "Please fill in all required fields correctly.",
        color: "warning",
      });
      return;
    }

    setLoading(true);
    console.log('projectDetails', projectDetails);
    try {
      let obj = {
        projectName: projectDetails.projectName.trim(),
        clientName: projectDetails.client?.name,
        clientId: projectDetails.client?._id,
        createdBy: user?._id
      };

      const res = await PostCall("training-project", obj, user.token);
      if (res.status === 201) {
        addToast({
          title: "Success",
          description: "Project added successfully",
          color: "success",
        });
        reLoad();
        handelOnClose();
      } else if (res.status === 409) {
        // Duplicate project
        addToast({
          title: "Duplicate Project",
          description: `A project with name "${projectDetails.projectName}" already exists for this client.`,
          color: "warning",
        });
      } else {
        addToast({
          title: "Error",
          description: res.data?.message || "Failed to create project",
          color: "danger",
        });
      }
    } catch (e) {
      console.log(e);
      addToast({
        title: "Error",
        description: e?.response?.data?.message || "An error occurred while creating project",
        color: "danger",
      });
    } finally {
      setLoading(false);
    }
  };

  const handelUpdateProject = async () => {
    setLoading(true);

    try {
      let obj = {
        projectId: selectedProject?._id,
        projectName: projectDetails.projectName,
        clientName: projectDetails.client?.name,
        clientId: projectDetails.client?._id,
        updatedBy: user?._id
      };

      const res = await PutCall("training-project", obj, user.token);

      if (res.status === 200) {
        addToast({
          title: "Success",
          description: "Project updated successfully",
          color: "success",
        });
        reLoad();
        handelOnClose();
      } else {
        addToast({
          title: "Error",
          description: res.data?.message || "Failed to update project",
          color: "danger",
        });
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: error?.response?.data?.message || "An error occurred while updating project",
        color: "danger",
      });
    } finally {
      setLoading(false);
    }
  };

  const getEmployee = async () => {
    try {
      const res = await GetCall("user/all/1", "", user.token);
      if (res.status == 200) {
        setEmployee(res.data.users || []);
      }
    } catch (error) {
      console.log(error);
      setEmployee([]);
    }
  };

  const getClient = async () => {
    try {
      const res = await GetCall("client/all", "", user.token);
      if (res.status == 200 || res.status == 304) {
        setClient(res.data.data.clients || []);
      }
    } catch (error) {
      console.log(error);
      setClient([]);
    }
  };

  const handelOnClose = () => {
    setSelectedProject(null);
    setProjectDetails({});
    onClose();
  };

  const handelChange = (e, from) => {
    setProjectDetails({
      ...projectDetails,
      [from]: e.target.value,
    });
  };

  const handelSelect = (e, from) => {
    if (from == "client") {
      if (client && client.length > 0) {
        client.map((item) => {
          if (item._id === e.target.value) {
            setProjectDetails({
              ...projectDetails,
              [from]: item,
            });
          }
        });
      }
    }
  };

  // ✅ FIXED: Get the correct client ID for defaultSelectedKeys
  const getSelectedClientId = () => {
    if (For === "edit" && selectedProject) {
      // Try different possible structures
      const clientId = selectedProject?.clientId?._id ||
        selectedProject?.clientId ||
        projectDetails?.client?._id;

      console.log('Client ID for selection:', clientId); // Debug log
      return clientId ? [clientId] : [];
    }
    return [];
  };

  return (
    <Modal backdrop={"blur"} isOpen={isOpen} onClose={handelOnClose} size="lg">
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1">
              {For === "edit" ? "Edit Project" : "Add Project"}
            </ModalHeader>
            <ModalBody className="flex flex-col gap-2 items-center">
              <div className="flex gap-3 flex-col w-full">
                <div className="flex flex-row gap-2">
                  {/* Client Selection - Required */}
                  <Select
                    key={`${For}-${selectedProject?._id || 'new'}`}
                    label="Client"
                    size="md"
                    isRequired
                    isInvalid={!!validationErrors.client}
                    errorMessage={validationErrors.client}
                    defaultSelectedKeys={getSelectedClientId()}
                    placeholder="Select a Client *"
                    description="Select the client this project belongs to"
                    onChange={(e) => {
                      handelSelect(e, "client");
                      clearValidationError("client");
                    }}
                  >
                    {(client || []).map((item) => (
                      <SelectItem key={item._id}>{item.name}</SelectItem>
                    ))}
                  </Select>
                </div>
                <div className="flex flex-row gap-2">
                  <Input
                    label="Project Name"
                    isRequired
                    isInvalid={!!validationErrors.projectName}
                    errorMessage={validationErrors.projectName}
                    onChange={(e) => {
                      handelChange(e, "projectName");
                      clearValidationError("projectName");
                    }}
                    size="md"
                    placeholder="Enter project name *"
                    description="Unique name for this training project"
                    type="text"
                    value={projectDetails.projectName || ""}
                  />
                </div>

                {/* ✅ DEBUG INFO - Remove this after fixing */}
                {/* <div style={{fontSize: '10px', background: '#f0f0f0', padding: '5px'}}>
                  <div>Debug Info:</div>
                  <div>Selected Project ID: {selectedProject?._id}</div>
                  <div>Client ID from selectedProject: {JSON.stringify(selectedProject?.clientId)}</div>
                  <div>Project Details Client: {JSON.stringify(projectDetails.client)}</div>
                  <div>Default Selected Keys: {JSON.stringify(getSelectedClientId())}</div>
                  <div>Available Clients: {client.length}</div>
                </div> */}
              </div>
            </ModalBody>
            <ModalFooter>
              <Button
                color="danger"
                variant="light"
                onPress={() => {
                  onClose();
                }}
              >
                Close
              </Button>
              {For == "add" && (
                <Button
                  isLoading={loading}
                  color="primary"
                  onPress={() => {
                    handelAddProject();
                  }}
                >
                  Add
                </Button>
              )}
              {For == "edit" && (
                <Button
                  isLoading={loading}
                  color="primary"
                  onPress={() => {
                    handelUpdateProject();
                  }}
                >
                  Update
                </Button>
              )}
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};

export default AddTrainingProject;
