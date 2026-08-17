

// ------------------ Folder Structure End----------------

// /task-scheduler-app
// │
// ├── /config
// │   ├── db.js                # MongoDB Connection Setup
// │   └── passport.js          # Authentication strategy (if using passport.js for auth)
// │
// ├── /models
// │   ├── Employee.js           # Employee model (leave info, etc.)
// │   ├── Client.js             # Client model (client-related data)
// │   ├── Task.js               # Task model (task info)
// │   └── User.js               # User model (authentication, roles, etc.)
// │
// ├── /routes
// │   ├── employeeRoutes.js     # Employee related API routes
// │   ├── clientRoutes.js       # Client related API routes
// │   ├── taskRoutes.js         # Task related API routes
// │   └── authRoutes.js         # User authentication API routes
// │
// ├── /controllers
// │   ├── employeeController.js # Business logic for employee-related requests
// │   ├── clientController.js   # Business logic for client-related requests
// │   ├── taskController.js     # Business logic for task-related requests
// │   └── authController.js     # Business logic for user authentication
// │
// ├── /middleware
// │   ├── authMiddleware.js     # Authentication middleware (for protected routes)
// │   └── roleMiddleware.js     # Authorization middleware (role-based access control)
// │
// ├── /utils
// │   └── validation.js         # Utility functions (e.g., for validating inputs)
// │
// ├── app.js                    # Main Express.js app setup
// └── package.json  

// ------------------ Folder Structure End----------------


// ------------------ MongoDB Collections and Models ----------------

// import Task from "../src/models/taskModel/task.model";


// Employee.js
// const mongoose = require('mongoose');

// const employeeSchema = new mongoose.Schema({
//   name: { type: String, required: true },
//   email: { type: String, required: true, unique: true },
//   position: String,
//   department: String,
//   leaves: [{
//     startDate: Date,
//     endDate: Date,
//     type: { type: String, enum: ['sick', 'vacation', 'personal'], required: true },
//     status: { type: String, enum: ['approved', 'pending', 'rejected'], default: 'pending' }
//   }],
//   dateOfJoining: Date
// });

// module.exports = mongoose.model('Employee', employeeSchema);


// client.js
// const mongoose = require('mongoose');

// const clientSchema = new mongoose.Schema({
//   name: { type: String, required: true },
//   email: { type: String, required: true, unique: true },
//   phone: String,
//   address: String,
//   projects: [{
//     projectName: String,
//     description: String,
//     startDate: Date,
//     endDate: Date
//   }],
// });

// module.exports = mongoose.model('Client', clientSchema);

// Project.js
// const mongoose = require('mongoose');

// const projectSchema = new mongoose.Schema({
//   name: { type: String, required: true },
//   description: String,
//   client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
//   tasks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
//   errors: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Error' }],
//   startDate: Date,
//   endDate: Date,
// });

// module.exports = mongoose.model('Project', projectSchema);


// const mongoose = require('mongoose');

// const errorTeamSchema = new mongoose.Schema({
//   name: { type: String, required: true },
//   members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Employee' }],
//   taskAssigned: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
//   taskStatus: { type: String, enum: ['pending', 'in-progress', 'resolved'], default: 'pending' },
//   createdAt: { type: Date, default: Date.now },
// });

// module.exports = mongoose.model('ErrorTeam', errorTeamSchema);



// Task.js
// const mongoose = require('mongoose');

// const taskSchema = new mongoose.Schema({
//    title: { type: String, required: true },
//   description: String,
//   assignedTo: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Employee' }],
//   dueDate: Date,
//   priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
//   status: { type: String, enum: ['not-started', 'in-progress', 'completed'], default: 'not-started' },
//   taskType: { type: String, enum: ['live', 'development', 'training'], required: true },
//   project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
//   errors: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Error' }], // Link errors to the task
//   createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
//   createdAt: { type: Date, default: Date.now },
// });

// OTHER REFERENCE 

// name: { type: String, required: true },
//   email: { type: String, required: true, unique: true },
//   position: String,
//   department: String,
//   leaves: [{
//     startDate: Date,
//     endDate: Date,
//     type: { type: String, enum: ['sick', 'vacation', 'personal'], required: true },
//     status: { type: String, enum: ['approved', 'pending', 'rejected'], default: 'pending' }
//   }],
//   workHours: [{
//     task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
//     hoursWorked: { type: Number, required: true },
//   }],
//   dateOfJoining: Date

// module.exports = mongoose.model('Task', taskSchema);

// const mongoose = require('mongoose');

// const userSchema = new mongoose.Schema({
//   username: { type: String, required: true, unique: true },
//   password: { type: String, required: true },
//   role: { type: String, enum: ['admin', 'manager', 'employee'], required: true },
//   isActive: { type: Boolean, default: true },
// });

// module.exports = mongoose.model('User', userSchema);

// ERROR.js

// const mongoose = require('mongoose');

// const errorSchema = new mongoose.Schema({
//   description: { type: String, required: true },
//   task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
//   project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
//   errorType: { type: String, enum: ['task-error', 'universal-error'], default: 'task-error' }, // "universal-error" for the common error
//   createdAt: { type: Date, default: Date.now },
// });

// module.exports = mongoose.model('Error', errorSchema);


// ------------------ MongoDB Collections and Models End ----------------


// ------------------ API Routes ----------------
// employeeRoutes.js
// const express = require('express');
// const router = express.Router();
// const employeeController = require('../controllers/employeeController');

// router.get('/', employeeController.getAllEmployees);
// router.post('/', employeeController.addEmployee);
// router.get('/:id', employeeController.getEmployeeById);
// router.put('/:id', employeeController.updateEmployee);
// router.delete('/:id', employeeController.deleteEmployee);

// module.exports = router;

// taskRoutes.js

// const express = require('express');
// const router = express.Router();
// const taskController = require('../controllers/taskController');

// router.get('/', taskController.getAllTasks);
// router.post('/', taskController.createTask);
// router.get('/:id', taskController.getTaskById);
// router.put('/:id', taskController.updateTask);
// router.delete('/:id', taskController.deleteTask);

// module.exports = router;

// const express = require('express');
// const router = express.Router();
// const taskController = require('../controllers/taskController');

// // Create a task and assign multiple employees
// router.post('/', taskController.createTask);

// // Update task status or assign additional employees
// router.put('/:id', taskController.updateTask);

// // Add error to task
// router.post('/:taskId/errors', taskController.addErrorToTask);

// // Track hours worked by an employee
// router.post('/:taskId/work-hours', taskController.trackWorkHours);

// module.exports = router;

// errorRoutes.js

// const express = require('express');
// const router = express.Router();
// const errorController = require('../controllers/errorController');

// // Log an error for a task
// router.post('/:taskId', errorController.createError);

// // Get errors for a specific project or task
// router.get('/:projectId', errorController.getErrorsForProject);

// module.exports = router;

// errorTeamRoutes.js
// const express = require('express');
// const router = express.Router();
// const errorTeamController = require('../controllers/errorTeamController');

// // Create an error team to handle specific errors
// router.post('/', errorTeamController.createErrorTeam);

// // Assign a task to an error team
// router.put('/:errorTeamId/task', errorTeamController.assignTaskToErrorTeam);

// module.exports = router;




// clientRoutes.js
// const express = require('express');
// const router = express.Router();
// const clientController = require('../controllers/clientController');

// router.get('/', clientController.getAllClients);
// router.post('/', clientController.addClient);
// router.get('/:id', clientController.getClientById);
// router.put('/:id', clientController.updateClient);
// router.delete('/:id', clientController.deleteClient);

// module.exports = router;

// ------------------ API Routes END ----------------


// ---------------------- Controllers -----------------------
// taskController.js

// const Task = require('../models/Task');

// exports.getAllTasks = async (req, res) => {
//   try {
//     const tasks = await Task.find().populate('assignedTo createdBy');
//     res.status(200).json(tasks);
//   } catch (error) {
//     res.status(500).json({ message: 'Server error', error });
//   }
// };

// exports.createTask = async (req, res) => {
//   try {
//     const newTask = new Task(req.body);
//     await newTask.save();
//     res.status(201).json(newTask);
//   } catch (error) {
//     res.status(500).json({ message: 'Server error', error });
//   }
// };


// Middlewares for Auth and Roles:

// // authMiddleware.js
// const jwt = require('jsonwebtoken');

// module.exports = (req, res, next) => {
//   const token = req.header('Authorization').replace('Bearer ', '');
  
//   if (!token) {
//     return res.status(401).json({ message: 'Access denied. No token provided.' });
//   }

//   try {
//     const decoded = jwt.verify(token, process.env.JWT_SECRET);
//     req.user = decoded;
//     next();
//   } catch (error) {
//     res.status(400).json({ message: 'Invalid token' });
//   }
// };

// // roleMiddleware.js
// module.exports = (role) => {
//   return (req, res, next) => {
//     if (req.user.role !== role) {
//       return res.status(403).json({ message: 'Forbidden' });
//     }
//     next();
//   };
// };

// ---------------------- Controllers End -----------------------



// --------------- APP Setup --------------

// const express = require('express');
// const mongoose = require('mongoose');
// const employeeRoutes = require('./routes/employeeRoutes');
// const clientRoutes = require('./routes/clientRoutes');
// const taskRoutes = require('./routes/taskRoutes');
// const authRoutes = require('./routes/authRoutes');
// const cors = require('cors');
// const app = express();

// // Middleware
// app.use(cors());
// app.use(express.json());

// // Routes
// app.use('/api/employees', employeeRoutes);
// app.use('/api/clients', clientRoutes);
// app.use('/api/tasks', taskRoutes);
// app.use('/api/auth', authRoutes);

// // MongoDB connection
// mongoose.connect('mongodb://localhost:27017/task-scheduler', { useNewUrlParser: true, useUnifiedTopology: true })
//   .then(() => console.log('MongoDB Connected'))
//   .catch(err => console.log(err));

// const PORT = process.env.PORT || 5000;
// app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

// --------------- APP Setup  End--------------



//  ---------------------- IMPROVEMENT ------------------------

// You can enhance the leave functionality by creating a separate collection for leaves and referencing the employee. You can then implement leave request and approval workflows.
// Add pagination and filtering in API routes where necessary.

//  ---------------------- IMPROVEMENT END ------------------------




// IMP
// EmployeeHistory.js
// const mongoose = require('mongoose');

// const employeeHistorySchema = new mongoose.Schema({
//   employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
//   taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true },
//   hoursWorked: { type: Number, required: true },
//   assignmentDate: { type: Date, default: Date.now }, // Date when the employee worked on this task
//   employeeStatus: { type: String, enum: ['active', 'inactive'], required: true }, // Track if they were active at the time
//   // Any other historical details can go here
// });

// module.exports = mongoose.model('EmployeeHistory', employeeHistorySchema);


// const mongoose = require('mongoose');

// const employeeSchema = new mongoose.Schema({
//     name: { type: String, required: true },
//     email: { type: String, required: true, unique: true },
//     position: String,
//     department: String,
//     leaves: [{
//       startDate: Date,
//       endDate: Date,
//       type: { type: String, enum: ['sick', 'vacation', 'personal'], required: true },
//       status: { type: String, enum: ['approved', 'pending', 'rejected'], default: 'pending' }
//     }],
//     isActive: { type: Boolean, default: true },  // Tracks if the employee is currently active or not
//     dateOfJoining: Date,
//     dateOfLeaving: Date, // The date when the employee left the company
//   });
  
//   module.exports = mongoose.model('Employee', employeeSchema);
  


// const EmployeeHistory = require('../models/EmployeeHistory');
// const Employee = require('../models/Employee');
// const Task = require('../models/Task');

// exports.trackWorkHours = async (req, res) => {
//   try {
//     const { taskId } = req.params;
//     const { employeeId, hoursWorked } = req.body;

//     // Find the employee
//     const employee = await Employee.findById(employeeId);
//     if (!employee) {
//       return res.status(404).json({ message: 'Employee not found' });
//     }

//     // Find the task
//     const task = await Task.findById(taskId);
//     if (!task) {
//       return res.status(404).json({ message: 'Task not found' });
//     }

//     // Create EmployeeHistory record
//     const employeeHistory = new EmployeeHistory({
//       employeeId: employee._id,
//       taskId: task._id,
//       hoursWorked: hoursWorked,
//       employeeStatus: employee.isActive ? 'active' : 'inactive', // Track if the employee was active when working on this task
//     });

//     await employeeHistory.save();
//     res.status(201).json({ message: 'Work hours recorded successfully', employeeHistory });
//   } catch (error) {
//     res.status(500).json({ message: 'Server error', error });
//   }
// };


// taskController.js
// exports.getEmployeeTaskHistory = async (req, res) => {
//   try {
//     const { taskId } = req.params;

//     // Fetch historical work hours for all employees on a task
//     const taskHistory = await EmployeeHistory.find({ taskId })
//       .populate('employeeId', 'name email isActive')
//       .populate('taskId', 'title description');

//     res.status(200).json(taskHistory);
//   } catch (error) {
//     res.status(500).json({ message: 'Error fetching task history', error });
//   }
// };


// const Employee = require('../models/Employee');

// exports.updateEmployeeStatus = async (req, res) => {
//   try {
//     const { employeeId } = req.params;
//     const employee = await Employee.findById(employeeId);
//     if (!employee) {
//       return res.status(404).json({ message: 'Employee not found' });
//     }

//     employee.isActive = false;
//     employee.dateOfLeaving = new Date();
//     await employee.save();

//     res.status(200).json({ message: 'Employee status updated to inactive', employee });
//   } catch (error) {
//     res.status(500).json({ message: 'Error updating employee status', error });
//   }
// };










// -----------------------
// const mongoose = require('mongoose');

// const projectSchema = new mongoose.Schema({
//   name: { type: String, required: true },
//   description: String,
//   client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
//   tasks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
//   errors: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Error' }],
//   startDate: Date,
//   endDate: Date,
// });

// module.exports = mongoose.model('Project', projectSchema);


// const EmployeeHistory = require('../models/EmployeeHistory');
// const Project = require('../models/Project');
// const Employee = require('../models/Employee');

// exports.getProjectTeam = async (req, res) => {
//   try {
//     const { projectId } = req.params;

//     // Find the project
//     const project = await Project.findById(projectId).populate('tasks');
//     if (!project) {
//       return res.status(404).json({ message: 'Project not found' });
//     }

//     // Fetch all employees who have worked on the tasks for this project
//     // This finds employees who worked on any task related to this project
//     const taskIds = project.tasks.map(task => task._id);
    
//     const employeeHistories = await EmployeeHistory.find({ taskId: { $in: taskIds } })
//       .populate('employeeId', 'name email isActive position')  // Get employee details
//       .populate('taskId', 'title description'); // Get task details
    
//     // Create a unique list of employees that worked on the project
//     const employees = [];
//     employeeHistories.forEach(history => {
//       const employee = history.employeeId;
//       if (!employees.some(emp => emp._id.toString() === employee._id.toString())) {
//         employees.push(employee);  // Add the employee only once
//       }
//     });

//     res.status(200).json({ team: employees });
//   } catch (error) {
//     res.status(500).json({ message: 'Error fetching project team', error });
//   }
// };














// ---------------------- FINAL -------------------

// 1. Enhanced Data Models
// const mongoose = require('mongoose');

// const employeeHistorySchema = new mongoose.Schema({
//   employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
//   taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true },
//   projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true }, // Reference to Project
//   hoursWorked: { type: Number, required: true },
//   errorIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Error' }], // List of errors assigned to the employee for this task
//   assignmentDate: { type: Date, default: Date.now }, // Date when the employee worked on this task
//   employeeStatus: { type: String, enum: ['active', 'inactive'], required: true },
// });

// module.exports = mongoose.model('EmployeeHistory', employeeHistorySchema);


// const mongoose = require('mongoose');

// const errorSchema = new mongoose.Schema({
//   errorType: { type: String, required: true },
//   errorDescription: { type: String },
//   status: { type: String, enum: ['open', 'resolved'], default: 'open' },
//   taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
//   projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
//   employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
// });

// module.exports = mongoose.model('Error', errorSchema);


// 2. Fetching Full Team Data with All Details

// const EmployeeHistory = require('../models/EmployeeHistory');
// const Project = require('../models/Project');
// const Task = require('../models/Task');
// const Error = require('../models/Error');
// const Employee = require('../models/Employee');

// exports.getProjectTeamDetails = async (req, res) => {
//   try {
//     const { projectId } = req.params;

//     // Step 1: Find the project
//     const project = await Project.findById(projectId);
//     if (!project) {
//       return res.status(404).json({ message: 'Project not found' });
//     }

//     // Step 2: Find all employee histories for the tasks within the project
//     const taskIds = project.tasks.map(task => task._id);
//     const employeeHistories = await EmployeeHistory.find({ taskId: { $in: taskIds }, projectId: project._id })
//       .populate('employeeId', 'name email position isActive')  // Employee details
//       .populate('taskId', 'title description')  // Task details
//       .populate('errorIds', 'errorType errorDescription status')  // Error details
//       .populate('projectId', 'name description status');  // Project details

//     // Step 3: Format the response to include all the relevant data
//     const teamDetails = employeeHistories.map(history => ({
//       employee: history.employeeId,
//       task: history.taskId,
//       project: history.projectId,
//       hoursWorked: history.hoursWorked,
//       errors: history.errorIds,  // List of errors for this task
//       status: history.employeeStatus,
//     }));

//     res.status(200).json({ team: teamDetails });
//   } catch (error) {
//     console.error(error);
//     res.status(500).json({ message: 'Error fetching project team details', error });
//   }
// };
