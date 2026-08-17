"use client";

import { Button } from "@heroui/button";
import {
  Autocomplete,
  AutocompleteItem,
  Checkbox,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Textarea,
} from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";

const AddError = ({
  isOpen,
  onClose,
  For,
  selectedError,
  setSelectedError,
  reLoad,
}) => {
  const user = useSelector((state) => state.user.user);
  const [errorDetails, setErrorDetails] = useState({});
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectColor, setSelectColor] = useState(true);
  const colorRef = useRef(null);

  useEffect(() => {
    getCategories();
    if (For === "edit" && selectedError) {
      setErrorDetails({
        errorTypeId: selectedError.errorTypeId,
        description: selectedError.description,
        _id: selectedError._id,
      });
      if (colorRef.current) {
        colorRef.current.value = selectedError.textColor || "#000000";
      }
      setSelectedCategoryId(selectedError?.category?._id || selectedError?.category);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [For, selectedError]);

  const handelAddErrorCode = async () => {
    setLoading(true);
    try {
      let obj = {
        category: selectedCategoryId || undefined,
        errorTypeId: errorDetails.errorTypeId,
        description: errorDetails.description,
        textColor: selectColor === false ? colorRef.current?.value : undefined,
        createdBy: user._id,
      };
      await PostCall("error", obj, user.token);
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
      reLoad();
      handelOnClose();
    }
  };

  const handelOnClose = () => {
    setSelectedError(null);
    setErrorDetails({});
    setSelectedCategoryId(null);
    onClose();
  };

  const handelUpdateEmployee = async () => {
    try {
      let obj = {
        id: selectedError._id,
        category: selectedCategoryId || undefined,
        errorTypeId: errorDetails.errorTypeId,
        description: errorDetails.description,
        textColor: selectColor === false ? colorRef.current?.value : undefined,
        updatedBy: user._id,
      };

      await PutCall("error", obj, user.token);
    } catch (error) {
      console.log(error);
    } finally {
      reLoad();
      handelOnClose();
    }
  };



  const getCategories = async () => {
    setCategoriesLoading(true);
    try {
      const res = await GetCall("error-category", null, user.token);
      if (res?.data?.success) {
        setCategories(res.data.data || []);
      } else {
        setCategories([]);
      }
    } catch (error) {
      console.log(error);
      setCategories([]);
    } finally {
      setCategoriesLoading(false);
    }
  };

  return (
    <Modal backdrop={"blur"} isOpen={isOpen} onClose={handelOnClose} size="lg">
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1">
              {For === "edit" ? "Edit Error" : "Add Error"}
            </ModalHeader>
            <ModalBody className="flex flex-col gap-2 items-center">
              <div className="flex gap-3 flex-col w-full">
                {/* Error Category Selection (Optional) */}
                <Autocomplete
                  label="Error Category"
                  isLoading={categoriesLoading}
                  defaultSelectedKey={selectedError?.category?._id || selectedError?.category}
                  selectedKey={selectedCategoryId}
                  onSelectionChange={(e) => setSelectedCategoryId(e)}
                  placeholder="Select Error Category"
                >
                  {categories.map((cat) => (
                    <AutocompleteItem key={cat._id} textValue={cat.name}>
                      <div className="flex items-center gap-2">
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span>{cat.name}</span>
                        <span className="text-xs text-gray-400">({cat.code})</span>
                      </div>
                    </AutocompleteItem>
                  ))}
                </Autocomplete>

                <Input
                  onChange={(e) => {
                    setErrorDetails({
                      ...errorDetails,
                      errorTypeId: e.target.value,
                    });
                  }}
                  size="md"
                  label="Error Code"
                  placeholder="e.g. DIM-001"
                  type="text"
                  value={errorDetails.errorTypeId || ""}
                />
                <Textarea
                  onChange={(e) => {
                    setErrorDetails({
                      ...errorDetails,
                      description: e.target.value,
                    });
                  }}
                  minRows={4}
                  size="md"
                  label="Description"
                  placeholder="Describe the error..."
                  type="text"
                  value={errorDetails.description || ""}
                />
                <div className="flex flex-row gap-2 items-center">
                  <Checkbox
                    isSelected={selectColor}
                    onChange={() => {
                      setSelectColor(!selectColor);
                    }}
                  >
                    Auto Generate Color Code
                  </Checkbox>

                  <input
                    disabled={selectColor}
                    ref={colorRef}
                    defaultValue="#6366F1"
                    type="color"
                    className="w-8 h-8 rounded cursor-pointer"
                  />
                </div>
              </div>
            </ModalBody>
            <ModalFooter>
              <Button
                color="danger"
                variant="light"
                onPress={() => {
                  handelOnClose();
                }}
              >
                Close
              </Button>
              {For === "add" && (
                <Button
                  isLoading={loading}
                  color="primary"
                  onPress={() => {
                    handelAddErrorCode();
                  }}
                  isDisabled={
                    !errorDetails.errorTypeId ||
                    !errorDetails.description
                  }
                >
                  Add
                </Button>
              )}
              {For === "edit" && (
                <Button
                  isLoading={loading}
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

export default AddError;
