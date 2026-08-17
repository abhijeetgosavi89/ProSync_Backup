import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/react";
import { MdDeleteOutline } from "react-icons/md";

const DeleteConfirm = ({ isOpen, onClose, handelDelete, deleteLoading }) => {
  return (
    <Modal backdrop={"blur"} isOpen={isOpen} onClose={onClose}>
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1">
              Are you Sure?
            </ModalHeader>
            <ModalBody className="flex flex-col gap-2 items-center">
              <MdDeleteOutline className="text-5xl text-red-500" />
              <p className="text-center">
                Are you sure you want to delete? This action is
                irreversible.
              </p>
            </ModalBody>
            <ModalFooter>
              <Button color="primary" onPress={onClose}>
                Close
              </Button>
              <Button
                isLoading={deleteLoading}
                color="danger"
                variant="light"
                onPress={() => {
                  handelDelete();
                  onClose();
                }}
              >
                Delete
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};

export default DeleteConfirm;
