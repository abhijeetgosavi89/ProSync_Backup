const mongoose = require('mongoose');

const uri = "mongodb+srv://prosynctool_db_user:T9pYPWePtPt9bSS@prosync.lki73n4.mongodb.net/prosync?appName=ProSync";

async function run() {
  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  const project = await db.collection('projects').findOne({ projectNumber: "5001626" });
  console.log("Project from 'projects' collection:", JSON.stringify(project, null, 2));

  const task = await db.collection('tasks').findOne({ "project.projectNumber": "5001626" });
  console.log("Task's embedded project from 'tasks' collection:", JSON.stringify(task?.project, null, 2));

  await mongoose.disconnect();
}
run().catch(console.error);
