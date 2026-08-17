"use client";
import { SelectorIcon } from "@/app/utilities/icons";
import { Button } from "@heroui/button";
import {
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Textarea,
  DatePicker,
  Chip,
} from "@heroui/react";
import moment from "moment";
import { useEffect, useState, useMemo } from "react";
import { parseDate } from "@internationalized/date";
import { PostCall, PutCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import { heroUiDateFormatter } from "@/app/utilities/globalFunctions";
import { MdAdd, MdClose } from "react-icons/md";

export function capitalizeFirstLetter(val) {
  if (!val) return "";
  return String(val).charAt(0).toUpperCase() + String(val).slice(1);
}

const DEPARTMENTS = [
  { label: "HR", key: "HR" },
  { label: "IT", key: "IT" },
  { label: "Finance", key: "Finance" },
  { label: "Admin", key: "Admin" },
  { label: "Marketing", key: "Marketing" },
  { label: "Design", key: "Design" },
  { label: "Sales", key: "Sales" },
  { label: "Operations", key: "Operations" },
];

const JOB_TYPES = [
  { label: "Full-time", key: "full-time" },
  { label: "Part-time", key: "part-time" },
  { label: "Contract", key: "contract" },
  { label: "Internship", key: "internship" },
];

const EXPERIENCE_LEVELS = [
  { label: "Intern (0 years)", key: "0 years" },
  { label: "Entry Level (0-1 years)", key: "0-1 years" },
  { label: "Junior (1-3 years)", key: "1-3 years" },
  { label: "Mid-level (3-5 years)", key: "3-5 years" },
  { label: "Senior (5-8 years)", key: "5-8 years" },
  { label: "Lead (8+ years)", key: "8+ years" },
];

const LOCATIONS = [
  // { label: "New York, NY", key: "New York, NY" },
  // { label: "San Francisco, CA", key: "San Francisco, CA" },
  // { label: "Remote", key: "Remote" },
  // { label: "Hybrid", key: "Hybrid" },
  // { label: "London, UK", key: "London, UK" },
  { label: "Pune, India", key: "Pune, India" },
];

const AddVaccancy = ({
  isOpen,
  onClose,
  For,
  job,
  setSelectedJob,
  reLoad,
}) => {
  const [loading, setLoading] = useState(false);
  const [applicationDeadline, setApplicationDeadline] = useState(null);
  const [jobDetails, setJobDetails] = useState({});
  const [skills, setSkills] = useState([]);
  const [newSkill, setNewSkill] = useState("");
  const [requirements, setRequirements] = useState([]);
  const [newRequirement, setNewRequirement] = useState("");
  const [responsibilities, setResponsibilities] = useState([]);
  const [newResponsibility, setNewResponsibility] = useState("");

  const user = useSelector((state) => state.user.user);

  useEffect(() => {
    if (For === "edit" && job) {
      console.log("Editing job:", job);
      setJobDetails({
        jobId: job.id || job._id,
        _id: job._id,
        title: job?.title || "",
        department: job?.department || "",
        location: job?.location || "",
        jobType: job?.jobType || "",
        experience: job?.experience || "",
        description: job?.description || "",
        minSalary: job?.salary?.min || "",
        maxSalary: job?.salary?.max || "",
        currency: job?.salary?.currency || "USD",
      });

      setSkills(job?.skills || []);
      setRequirements(job?.requirements || []);
      setResponsibilities(job?.responsibilities || []);

      if (job.applicationDeadline) {
        setApplicationDeadline(
          parseDate(moment(job.applicationDeadline).format("YYYY-MM-DD"))
        );
      }
    } else {
      // Set default deadline to 30 days from now for new jobs
      const defaultDeadline = moment().add(30, 'days');
      setApplicationDeadline(
        parseDate(defaultDeadline.format("YYYY-MM-DD"))
      );
    }
  }, [For, job]);

  const handleOnClose = () => {
    setSelectedJob(null);
    setJobDetails({});
    setApplicationDeadline(null);
    setSkills([]);
    setRequirements([]);
    setResponsibilities([]);
    setNewSkill("");
    setNewRequirement("");
    setNewResponsibility("");
    onClose();
  };

  const addSkill = () => {
    if (newSkill.trim() && !skills.includes(newSkill.trim())) {
      setSkills([...skills, newSkill.trim()]);
      setNewSkill("");
    }
  };

  const removeSkill = (skillToRemove) => {
    setSkills(skills.filter(skill => skill !== skillToRemove));
  };

  const addRequirement = () => {
    if (newRequirement.trim() && !requirements.includes(newRequirement.trim())) {
      setRequirements([...requirements, newRequirement.trim()]);
      setNewRequirement("");
    }
  };

  const removeRequirement = (requirementToRemove) => {
    setRequirements(requirements.filter(req => req !== requirementToRemove));
  };

  const addResponsibility = () => {
    if (newResponsibility.trim() && !responsibilities.includes(newResponsibility.trim())) {
      setResponsibilities([...responsibilities, newResponsibility.trim()]);
      setNewResponsibility("");
    }
  };

  const removeResponsibility = (responsibilityToRemove) => {
    setResponsibilities(responsibilities.filter(resp => resp !== responsibilityToRemove));
  };

  const handleAddJob = async () => {
    setLoading(true);
    try {
      const obj = {
        _id:user?._id,
        title: jobDetails?.title,
        department: jobDetails?.department,
        location: jobDetails?.location,
        jobType: jobDetails?.jobType,
        experience: jobDetails?.experience,
        description: jobDetails?.description,
        requirements,
        responsibilities,
        skills,
        salary: {
          min: jobDetails?.minSalary ? parseInt(jobDetails.minSalary) : null,
          max: jobDetails?.maxSalary ? parseInt(jobDetails.maxSalary) : null,
          currency: jobDetails?.currency || "INR"
        },
        applicationDeadline: heroUiDateFormatter(applicationDeadline, "save"),
        postedBy: user._id,
        isActive: true
      };

      const res = await PostCall("jobs", obj, user.token);
      if (res?.status === 201 || res?.status === 200) {
        reLoad();
        handleOnClose();
      }
    } catch (e) {
      console.log("Error adding job:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateJob = async () => {
    setLoading(true);
    try {
      const obj = {
        id: job._id,
        title: jobDetails?.title,
        department: jobDetails?.department,
        location: jobDetails?.location,
        jobType: jobDetails?.jobType,
        experience: jobDetails?.experience,
        description: jobDetails?.description,
        requirements,
        responsibilities,
        skills,
        salary: {
          min: jobDetails?.minSalary ? parseInt(jobDetails.minSalary) : null,
          max: jobDetails?.maxSalary ? parseInt(jobDetails.maxSalary) : null,
          currency: jobDetails?.currency || "USD"
        },
        applicationDeadline: heroUiDateFormatter(applicationDeadline, "save"),
      };

      const res = await PutCall(`jobs/${job._id}`, obj, user.token);
      if (res?.status === 200) {
        reLoad();
        handleOnClose();
      }
    } catch (error) {
      console.log("Error updating job:", error);
    } finally {
      setLoading(false);
    }
  };

  const isButtonDisabled = useMemo(() => {
    return !(
      jobDetails.title &&
      jobDetails.department &&
      jobDetails.location &&
      jobDetails.jobType &&
      jobDetails.experience &&
      jobDetails.description &&
      applicationDeadline
    );
  }, [
    jobDetails.title,
    jobDetails.department,
    jobDetails.location,
    jobDetails.jobType,
    jobDetails.experience,
    jobDetails.description,
    applicationDeadline,
  ]);

  const handleInputChange = (field, value) => {
    setJobDetails({
      ...jobDetails,
      [field]: value,
    });
  };

  return (
    <Modal 
      backdrop={"blur"} 
      isOpen={isOpen} 
      onClose={handleOnClose} 
      size="2xl"
      scrollBehavior="inside"
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex flex-col gap-1">
              {For === "add" ? "Create Job Vacancy" : "Edit Job Vacancy"}
            </ModalHeader>
            <ModalBody className="flex flex-col gap-4">
              {/* Basic Job Information */}
              <div className="space-y-4">
                <h4 className="text-lg font-semibold text-gray-700 dark:text-gray-300">
                  Basic Information
                </h4>
                
                <Input
                  label="Job Title"
                  placeholder="e.g., Senior Software Engineer"
                  value={jobDetails.title || ""}
                  onChange={(e) => handleInputChange("title", e.target.value)}
                  isRequired
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Select
                    label="Department"
                    placeholder="Select department"
                    selectedKeys={jobDetails?.department ? [jobDetails.department] : []}
                    onChange={(e) => handleInputChange("department", e.target.value)}
                    isRequired
                  >
                    {DEPARTMENTS.map((item) => (
                      <SelectItem key={item.key}>{item.label}</SelectItem>
                    ))}
                  </Select>

                  <Select
                    label="Location"
                    placeholder="Select location"
                    selectedKeys={jobDetails?.location ? [jobDetails.location] : []}
                    onChange={(e) => handleInputChange("location", e.target.value)}
                    isRequired
                  >
                    {LOCATIONS.map((item) => (
                      <SelectItem key={item.key}>{item.label}</SelectItem>
                    ))}
                  </Select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Select
                    label="Job Type"
                    placeholder="Select job type"
                    selectedKeys={jobDetails?.jobType ? [jobDetails.jobType] : []}
                    onChange={(e) => handleInputChange("jobType", e.target.value)}
                    isRequired
                  >
                    {JOB_TYPES.map((item) => (
                      <SelectItem key={item.key}>{item.label}</SelectItem>
                    ))}
                  </Select>

                  <Select
                    label="Experience Required"
                    placeholder="Select experience level"
                    selectedKeys={jobDetails?.experience ? [jobDetails.experience] : []}
                    onChange={(e) => handleInputChange("experience", e.target.value)}
                    isRequired
                  >
                    {EXPERIENCE_LEVELS.map((item) => (
                      <SelectItem key={item.key}>{item.label}</SelectItem>
                    ))}
                  </Select>
                </div>

                <DatePicker
                  label="Application Deadline"
                  value={applicationDeadline}
                  onChange={setApplicationDeadline}
                  selectorIcon={<SelectorIcon />}
                  minValue={parseDate(moment().format("YYYY-MM-DD"))}
                  isRequired
                />
              </div>

              {/* Salary Information */}
              <div className="space-y-4">
                <h4 className="text-lg font-semibold text-gray-700 dark:text-gray-300">
                  Salary Range (Optional)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Input
                    label="Minimum Salary"
                    type="number"
                    placeholder="50000"
                    value={jobDetails.minSalary || ""}
                    onChange={(e) => handleInputChange("minSalary", e.target.value)}
                  />
                  <Input
                    label="Maximum Salary"
                    type="number"
                    placeholder="80000"
                    value={jobDetails.maxSalary || ""}
                    onChange={(e) => handleInputChange("maxSalary", e.target.value)}
                  />
                  <Select
                    label="Currency"
                    selectedKeys={jobDetails?.currency ? [jobDetails.currency] : ["USD"]}
                    onChange={(e) => handleInputChange("currency", e.target.value)}
                  >
                    <SelectItem key="USD">USD</SelectItem>
                    <SelectItem key="EUR">EUR</SelectItem>
                    <SelectItem key="GBP">GBP</SelectItem>
                    <SelectItem key="INR">INR</SelectItem>
                  </Select>
                </div>
              </div>

              {/* Job Description */}
              <div className="space-y-4">
                <h4 className="text-lg font-semibold text-gray-700 dark:text-gray-300">
                  Job Description
                </h4>
                <Textarea
                  label="Job Description"
                  placeholder="Describe the role, company culture, and what makes this position exciting..."
                  value={jobDetails.description || ""}
                  onChange={(e) => handleInputChange("description", e.target.value)}
                  minRows={4}
                  isRequired
                />
              </div>

              {/* Skills */}
              <div className="space-y-4">
                <h4 className="text-lg font-semibold text-gray-700 dark:text-gray-300">
                  Required Skills
                </h4>
                <div className="flex gap-2">
                  <Input
                    placeholder="Add a skill (e.g., React, Node.js)"
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && addSkill()}
                  />
                  <Button
                    color="primary"
                    size="sm"
                    onPress={addSkill}
                    isIconOnly
                  >
                    <MdAdd />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {skills.map((skill, index) => (
                    <Chip
                      key={index}
                      color="primary"
                      variant="flat"
                      onClose={() => removeSkill(skill)}
                    >
                      {skill}
                    </Chip>
                  ))}
                </div>
              </div>

              {/* Requirements */}
              <div className="space-y-4">
                <h4 className="text-lg font-semibold text-gray-700 dark:text-gray-300">
                  Job Requirements
                </h4>
                <div className="flex gap-2">
                  <Input
                    placeholder="Add a requirement (e.g., Bachelor's degree in CS)"
                    value={newRequirement}
                    onChange={(e) => setNewRequirement(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && addRequirement()}
                  />
                  <Button
                    color="secondary"
                    size="sm"
                    onPress={addRequirement}
                    isIconOnly
                  >
                    <MdAdd />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {requirements.map((req, index) => (
                    <Chip
                      key={index}
                      color="secondary"
                      variant="flat"
                      onClose={() => removeRequirement(req)}
                    >
                      {req}
                    </Chip>
                  ))}
                </div>
              </div>

              {/* Responsibilities */}
              <div className="space-y-4">
                <h4 className="text-lg font-semibold text-gray-700 dark:text-gray-300">
                  Job Responsibilities
                </h4>
                <div className="flex gap-2">
                  <Input
                    placeholder="Add a responsibility (e.g., Lead development team)"
                    value={newResponsibility}
                    onChange={(e) => setNewResponsibility(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && addResponsibility()}
                  />
                  <Button
                    color="success"
                    size="sm"
                    onPress={addResponsibility}
                    isIconOnly
                  >
                    <MdAdd />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {responsibilities.map((resp, index) => (
                    <Chip
                      key={index}
                      color="success"
                      variant="flat"
                      onClose={() => removeResponsibility(resp)}
                    >
                      {resp}
                    </Chip>
                  ))}
                </div>
              </div>
            </ModalBody>
            <ModalFooter>
              <Button
                color="danger"
                variant="light"
                onPress={handleOnClose}
              >
                Cancel
              </Button>
              {For === "add" ? (
                <Button
                  color="primary"
                  onPress={handleAddJob}
                  isDisabled={isButtonDisabled}
                  isLoading={loading}
                >
                  Create Job
                </Button>
              ) : (
                <Button
                  color="primary"
                  onPress={handleUpdateJob}
                  isDisabled={isButtonDisabled}
                  isLoading={loading}
                >
                  Update Job
                </Button>
              )}
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};

export default AddVaccancy;
