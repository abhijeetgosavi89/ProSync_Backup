"use client";
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
} from "@heroui/react";
import { useState, useMemo, useEffect } from "react"; // Added useEffect
import { PostCall, GetCall, PutCall } from "@/app/assets/apicall"; // Added GetCall, PutCall
import { useSelector } from "react-redux";

const AddCoordinatorModal = ({ isOpen, onClose, reLoad, initialData }) => {
  const [coordinatorDetails, setCoordinatorDetails] = useState({});
  const [clients, setClients] = useState([]);

  useEffect(() => {
    if (initialData) {
      setCoordinatorDetails({
        fullName: initialData.fullName,
        client: initialData.client?._id || initialData.client
      });
    } else {
      setCoordinatorDetails({});
    }
  }, [initialData, isOpen]);

  const user = useSelector((state) => state.user.user);

  useEffect(() => {
    const fetchClients = async () => {
      try {
        const res = await PostCall('/client/get-all-clients-v2', { limit: 1000, filter: "all" }, user.token);
        if (res?.data?.clients) {
          setClients(res.data.clients);
        } else if (res?.data?.data) {
          setClients(res.data.data);
        }
      } catch (err) {
        console.error("Failed to fetch clients", err);
      }
    };
    if (isOpen) fetchClients();
  }, [isOpen]);


  const handleAddCoordinator = async () => {
    try {
      if (initialData?._id) {
        // Edit Mode
        const obj = {
          fullName: coordinatorDetails?.fullName,
          client: coordinatorDetails?.client,
          updatedBy: user._id
        };
        const res = await PutCall(`coordinator/${initialData._id}`, obj, user.token);
        if (res?.status === 200) {
          reLoad();
          handleOnClose();
        }
      } else {
        // Add Mode
        const obj = {
          fullName: coordinatorDetails?.fullName,
          client: coordinatorDetails?.client,
          createdBy: user._id,
        };
        const res = await PostCall("coordinator", obj, user.token);
        if (res?.status === 201 || res?.status === 200) {
          reLoad();
          handleOnClose();
        }
      }
    } catch (error) {
      console.log("Error adding/updating coordinator:", error);
    }
  };

  const handleOnClose = () => {
    setCoordinatorDetails({});
    onClose();
  };

  const isButtonDisabled = useMemo(() => {
    return !coordinatorDetails.fullName;
  }, [coordinatorDetails.fullName]);

  return (
    <Modal backdrop="blur" isOpen={isOpen} onClose={handleOnClose} size="lg">
      <ModalContent>
        {() => (
          <>
            <ModalHeader>{initialData ? "Edit Coordinator" : "Add Coordinator"}</ModalHeader>
            <ModalBody className="flex flex-col gap-3">
              <Input
                value={coordinatorDetails.fullName || ""}
                onChange={(e) => setCoordinatorDetails(prev => ({ ...prev, fullName: e.target.value }))}
                placeholder="Full Name"
              />
              <Select
                label="Select Client"
                placeholder="Select a client"
                selectedKeys={coordinatorDetails.client ? [coordinatorDetails.client] : []}
                onChange={(e) => setCoordinatorDetails(prev => ({ ...prev, client: e.target.value }))}
              >
                {clients.map((client) => (
                  <SelectItem key={client._id} value={client._id}>
                    {client.name}
                  </SelectItem>
                ))}
              </Select>
            </ModalBody>
            <ModalFooter>
              <Button color="danger" variant="light" onPress={handleOnClose}>
                Close
              </Button>
              <Button
                isDisabled={isButtonDisabled}
                color="primary"
                onPress={handleAddCoordinator}
              >
                {initialData ? "Update" : "Add"}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};

export default AddCoordinatorModal;
