const mongoose = require("mongoose");
require("dotenv").config();

async function test() {
  const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
  console.log("Connecting to:", dbUri);
  try {
    await mongoose.connect(dbUri);
    console.log("Connected to DB");

    // Let's import or compile the Employee and ForumPost models
    // Since it is a TS codebase, we can require the compiled JS from dist or define a basic model schema here.
    // Let's check if dist folder exists
    const path = require("path");
    const distPath = path.join(__dirname, "../dist");
    
    // Require models
    const ForumPost = require(path.join(distPath, "models/forumModel/forumPost.model")).default;
    const Employee = require(path.join(distPath, "models/employeeModel/employee.model")).default;
    const forumService = require(path.join(distPath, "services/forumService"));

    // Find any active employee to mock user
    const userDoc = await Employee.findOne({ isDeleted: false });
    if (!userDoc) {
      console.log("No active employee found");
      process.exit(1);
    }
    console.log("Mocking user:", userDoc.email, userDoc._id);

    // Mock request user object
    const mockUser = {
      _id: userDoc._id,
      userId: userDoc._id.toString(),
      email: userDoc.email,
      firstName: userDoc.firstName,
      lastName: userDoc.lastName,
      userRole: userDoc.userRole,
    };

    console.log("Creating test post via forumService.createPost...");
    const post = await forumService.createPost({
      title: "Test Post from script",
      content: "This is a test content.",
      category: "Suggestion",
      tags: ["test"],
      user: mockUser,
      attachments: [],
    });

    console.log("Post created successfully:", post);
  } catch (error) {
    console.error("CRITICAL ERROR:", error);
  } finally {
    await mongoose.disconnect();
    console.log("Disconnected");
  }
}

test();
