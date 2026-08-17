"use client";
import { MailIcon } from "@/app/utilities/icons";
import { Button } from "@heroui/button";
import {
  addToast,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Textarea,
  Select,
  SelectItem,
  Chip,
} from "@heroui/react";
import { useEffect, useState } from "react";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";

const AddClientModal = ({
  isOpen,
  onClose,
  For,
  client,
  setSelectedClient,
  reLoad,
}) => {
  const user = useSelector((state) => state.user.user);
  const [clientDetails, setClientDetails] = useState({});
  const [teams, setTeams] = useState([]);
  const [selectedTeams, setSelectedTeams] = useState(new Set([]));
  const [loadingTeams, setLoadingTeams] = useState(false);

  // Fetch teams
  useEffect(() => {
    const fetchTeams = async () => {
      try {
        setLoadingTeams(true);
        // Team fetching logic removed as teams are no longer used in client creation
        setTeams([]);
      } catch (error) {
        console.log("Error fetching teams:", error);
      } finally {
        setLoadingTeams(false);
      }
    };
    if (user?.token) {
      fetchTeams();
    }
  }, [user?.token]);

  useEffect(() => {
    if (For === "edit") {
      setClientDetails({
        id: client._id,
        name: client.name,
        shortName: client.shortName || "",
        email: client.email,
        phone: client.phone,
        address: client.address,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [For]);

  const handelAddEmployee = async () => {
    try {
      // Define required fields
      const requiredFields = ['name', 'email', 'phone', 'address'];

      // Check if all required fields are present and not empty
      const missingFields = [];
      const emptyFields = [];

      requiredFields.forEach(field => {
        // Check if field exists
        if (!(field in clientDetails)) {
          missingFields.push(field);
        }
        // Check if field is empty (handles null, undefined, empty string)
        else if (
          clientDetails[field] === null ||
          clientDetails[field] === undefined ||
          clientDetails[field] === ''
        ) {
          emptyFields.push(field);
        }
      });

      // If validation fails, show error and return
      if (missingFields.length > 0 || emptyFields.length > 0) {
        addToast({
          title: 'Validation Error',
          description: `Please fill in all required fields: ${[...missingFields, ...emptyFields].join(', ')}`,
          color: 'danger',
        });
        return;
      }

      // Specific validation checks
      if (clientDetails.name && clientDetails.name.length < 2) {
        addToast({
          title: 'Validation Error',
          description: 'Client name must be at least 2 characters',
          color: 'danger',
        });
        return;
      }

      if (clientDetails.phone && clientDetails.phone.length < 10) {
        addToast({
          title: 'Validation Error',
          description: 'Phone number must be at least 10 digits',
          color: 'danger',
        });
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (clientDetails.email && !emailRegex.test(clientDetails.email)) {
        addToast({
          title: 'Validation Error',
          description: 'Please enter a valid email address',
          color: 'danger',
        });
        return;
      }

      if (!user?._id) {
        addToast({
          title: "System Error",
          description: "User ID not found. Please try refreshing.",
          color: "danger",
        });
        return;
      }

      let obj = {
        name: clientDetails.name,
        shortName: clientDetails.shortName?.trim().toUpperCase(),
        email: clientDetails.email,
        phone: clientDetails.phone,
        address: clientDetails.address,
        ModifyBy: user._id,
      };

      const res = await PostCall("client", obj, user.token);

      if (res?.status === 201) {
        addToast({
          title: "Success",
          description: "Client added successfully",
          color: "success",
        });
        reLoad(); // Refresh list
        handelOnClose();
      } else {
        // Handle backend errors specifically
        const errorMsg = res?.data?.error || res?.data?.message || "Failed to add client";
        addToast({
          title: "Error",
          description: errorMsg,
          color: "danger",
        });
      }
    } catch (e) {
      console.log(e);
      addToast({
        title: "Error",
        description: "An unexpected error occurred",
        color: "danger",
      });
    }
  };

  const handelOnClose = () => {
    setSelectedClient(null);
    setClientDetails({}); // Reset form
    onClose();
  };

  const handelUpdateEmployee = async () => {
    try {
      console.log('clientDetails----', clientDetails)

      // Define required fields
      const requiredFields = ['name', 'email', 'phone', 'address'];

      // Check if all required fields are present and not empty
      const missingFields = [];
      const emptyFields = [];

      requiredFields.forEach(field => {
        // Check if field exists
        if (!(field in clientDetails)) {
          missingFields.push(field);
        }
        // Check if field is empty (handles null, undefined, empty string, empty array)
        else if (
          clientDetails[field] === null ||
          clientDetails[field] === undefined ||
          clientDetails[field] === '' ||
          (Array.isArray(clientDetails[field]) && clientDetails[field].length === 0)
        ) {
          emptyFields.push(field);
        }
      });

      // If validation fails, show error and return
      if (missingFields.length > 0) {
        addToast({
          title: 'Validation Error',
          description: `Missing fields: ${missingFields.join(', ')}`,
          type: 'error',
        });
        return;
      }

      if (emptyFields.length > 0) {
        addToast({
          title: 'Validation Error',
          description: `Please fill in: ${emptyFields.join(', ')}`,
          type: 'error',
        });
        return;
      }


      let obj = {
        id: client._id,
        name: clientDetails.name,
        shortName: clientDetails.shortName?.trim().toUpperCase(),
        email: clientDetails.email,
        phone: clientDetails.phone,
        address: clientDetails.address,
        ModifyBy: user._id,
      };

      const res = await PutCall("client", obj, user.token);
      if (res) {
        reLoad();
        handelOnClose();
      }
    } catch (error) {
      console.log(error);
    } finally {
    }
  };
  const getShouldDisableStatus = () => {
    return (
      Object.keys(clientDetails).length === 0
    );
  };

  return (
    <Modal backdrop={"blur"} isOpen={isOpen} onClose={handelOnClose} size="lg">
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1">
              Add Client
            </ModalHeader>
            <ModalBody className="flex flex-col gap-2 items-center">
              <div className="flex gap-3 flex-col w-full">
                <Input
                  onChange={(e) => {
                    setClientDetails({
                      ...clientDetails,
                      name: e.target.value,
                    });
                  }}
                  size="md"
                  placeholder="Name"
                  type="text"
                  value={clientDetails.name || ""}
                />

                <Input
                  onChange={(e) => {
                    setClientDetails({
                      ...clientDetails,
                      shortName: e.target.value.toUpperCase(),
                    });
                  }}
                  size="md"
                  placeholder="Short Name (Optional)"
                  type="text"
                  value={clientDetails.shortName || ""}
                  maxLength={10}
                />

                <Input
                  onChange={(e) => {
                    setClientDetails({
                      ...clientDetails,
                      email: e.target.value,
                    });
                  }}
                  value={clientDetails.email}
                  endContent={
                    <div className="pointer-events-none flex items-center">
                      <span className="text-default-400 text-small">
                        @gmail.com
                      </span>
                    </div>
                  }
                  placeholder="Email"
                  startContent={
                    <MailIcon className="text-xl text-default-400 pointer-events-none flex-shrink-0" />
                  }
                />
                <Input
                  onChange={(e) => {
                    setClientDetails({
                      ...clientDetails,
                      phone: e.target.value,
                    });
                  }}
                  size="md"
                  placeholder="Phone"
                  type="number"
                  value={clientDetails.phone}
                />


                <Textarea
                  onChange={(e) => {
                    setClientDetails({
                      ...clientDetails,
                      address: e.target.value,
                    });
                  }}
                  minRows={4}
                  size="md"
                  placeholder="Address"
                  type="text"
                  value={clientDetails.address}
                />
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
                  color="primary"
                  onPress={() => {
                    handelAddEmployee();
                  }}
                  isDisabled={getShouldDisableStatus()}
                >
                  Add
                </Button>
              )}
              {For == "edit" && (
                <Button
                  color="primary"
                  onPress={() => {
                    handelUpdateEmployee();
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

export default AddClientModal;
