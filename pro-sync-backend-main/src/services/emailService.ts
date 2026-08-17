import dotenv from "dotenv";
import path from "path"; // Add this line
import Employee from "../models/employeeModel/employee.model";
import Job from "../models/CompleteOnBoardingModel/job.model";
import JobApplication from "../models/CompleteOnBoardingModel/job.application";

const nodemailer = require("nodemailer");


dotenv.config();

const generateOtp = () => {
  return Math.floor(100000 + Math.random() * 900000);
};

async function sendOTP(email: string, mailOptionAlt: any) {
  try{
  const user = await Employee.findOne({ email: email });
  if (!user) {
    return "User not found";
  }
  let transporter = nodemailer.createTransport({
    service: "Gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  const otp = generateOtp();

  let mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    subject: "Your OTP for Password Reset",
    // text: `Hey,${user.firstName}\nYour OTP for password reset is: ${otp}.\nPlease use this OTP to reset your password.\n\nThank you!`,
    html: `<p>Nice to meet you, ${user.firstName}</p>
          <div style="font-family: Helvetica,Arial,sans-serif;min-width:1000px;overflow:auto;line-height:2">
            <div style="margin:50px auto;width:70%;padding:20px 0">
              <div style="border-bottom:1px solid #eee">
                <a href="" style="font-size:1.4em;color: #00466a;text-decoration:none;font-weight:600">Pro Sync</a>
              </div>
              <p style="font-size:1.1em">Hi,</p>
              <p>Thank you for choosing US. Use the following OTP to reset your password. OTP is valid for some time</p>
              <h2 style="background: #00466a;margin: 0 auto;width: max-content;padding: 0 10px;color: #fff;border-radius: 4px;"> ${otp}</h2>
              <p style="font-size:0.9em;">Regards,<br />Pro Sync</p>
              <hr style="border:none;border-top:1px solid #eee" />
              <div style="float:right;padding:8px 0;color:#aaa;font-size:0.8em;line-height:1;font-weight:300">
                <p>Pro Sync</p>
                <p>Stepron Technologies</p>
                <p>Pune</p>
              </div>
            </div>
          </div>
         <p>Thank you!</p>`,
  };

  const otpSent = await Employee.findOneAndUpdate(
    { email: email },
    { $set: { otp: otp, otpExpiresAt: new Date(Date.now() + 15 * 60 * 1000) } }
  );

  // Schedule OTP deletion after 15 minutes
  setTimeout(async () => {
    await Employee.findOneAndUpdate(
    { email: email, otp: otp },
    { $unset: { otp: undefined, otpExpiresAt: "" } }
    );
  }, 15 * 60 * 1000);

    const status = await transporter.sendMail(
      mailOptions
      // mailOptionAlt == null ? mailOptions : mailOptionAlt
    );
    if (status) {
      return "Email sent successfully!";
    } else if (!status) {
      return "Error sending email";
    } else {
      return "otp send successfully";
    }
  } catch (error) {
    console.error("Error sending email: ", error);
  }
}

async function sendOnBoardEmail(email: string, user: string, mailOptionAlt: any) {

  let transporter = nodemailer.createTransport({
    service: "Gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  const welcomeQuotes = [
    "Welcome to the team! Together, we will achieve great things.",
    "We're excited to have you on board! Let's make amazing things happen.",
    "Welcome! Your journey with us starts now. Let's make it memorable.",
    "Glad to have you with us! Let's create something extraordinary together.",
    "Welcome aboard! Your skills and talents will be a great addition to our team."
  ];

  const randomQuote = welcomeQuotes[Math.floor(Math.random() * welcomeQuotes.length)];
  const logo = path.join(__dirname, "../../static/images/logo.jpg"); // Add this line
  const welcomeImage = "https://media1.tenor.com/m/AvHPuvcRU4wAAAAC/cute-penguin.gif";

  let mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    subject: "Welcome to the Pro Sync Family",
    text: `Hey ${user},\n\n${randomQuote}\n\nThank you!\nPro Sync Team`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
        <div style="text-align: center; padding-bottom: 20px;">
          <img src="cid:logo" alt="Pro Sync Logo" style="width: 100px;">
        </div>
        <h2 style="color: #00466a; text-align: center;">Welcome to the Pro Sync Family, ${user}!</h2>
        <p style="font-size: 1.1em; text-align: center;">${randomQuote}</p>
        <div style="text-align: center; margin: 20px 0;">
          <img src=${welcomeImage} alt="Welcome Image" style="width: 50%; height: auto; border-radius: 10px;">
        </div>
        <p style="font-size: 1em; text-align: center;">We're thrilled to have you with us. Let's make amazing things happen together!</p>
        <p style="font-size: 0.9em; text-align: center;">Regards,<br />Pro Sync Team</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
        <div style="text-align: center; color: #aaa; font-size: 0.8em;">
          <p>Pro Sync</p>
          <p>Stepron Technologies</p>
          <p>Pune</p>
        </div>
      </div>
    `,
    attachments: [
      {
        filename: 'logo.png',
        path: logo,
        cid: 'logo'
      }
    ]
  };

  try {
    const status = await transporter.sendMail(
      mailOptions
    );
    if (status) {
      return "Email sent successfully!";
    } else if (!status) {
      return "Error sending email";
    }
  } catch (error) {
    console.error("Error sending email: ", error);
  }
}

// ______________________________ NEW SERVICES ADDED____________________________

// Generate meeting link (placeholder - integrate with your video platform)
const generateMeetingLink = async () => {
  const meetingId = Math.random().toString(36).substring(2, 15);
  return `https://meet.prosync.com/interview/${meetingId}`;
};

// Extract text from PDF (placeholder - integrate with pdf-parse library)
const extractTextFromPDF = async (filePath:string) => {
  // This is a placeholder - you'll need to implement actual PDF text extraction
  // using libraries like pdf-parse, pdf2pic, or similar
  return "Sample resume text content for analysis";
};


// Send Application Confirmation Email
async function sendApplicationConfirmationEmail(email: string, jobId: string) {
  try {
    const job = await Job.findById(jobId);
    if (!job) {
      return "Job not found";
    }

    let transporter = nodemailer.createTransport({
      service: "Gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    const logo = path.join(__dirname, "../../static/images/logo.jpg");

    let mailOptions = {
      from: process.env.EMAIL_USER,
      to: email,
      subject: `Application Received - ${job.title}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
          <div style="text-align: center; padding-bottom: 20px;">
            <img src="cid:logo" alt="Pro Sync Logo" style="width: 100px;">
          </div>
          <h2 style="color: #00466a; text-align: center;">Application Received Successfully!</h2>
          <p style="font-size: 1.1em;">Dear Candidate,</p>
          <p>Thank you for your interest in the <strong>${job.title}</strong> position at Pro Sync.</p>
          <div style="background: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
            <h3 style="color: #00466a; margin-top: 0;">Job Details:</h3>
            <p><strong>Position:</strong> ${job.title}</p>
            <p><strong>Department:</strong> ${job.department}</p>
            <p><strong>Location:</strong> ${job.location}</p>
            <p><strong>Job Type:</strong> ${job.jobType}</p>
          </div>
          <p>We have received your application and our HR team will review it shortly. We will contact you if your profile matches our requirements.</p>
          <p style="font-size: 0.9em; text-align: center;">Regards,<br />Pro Sync HR Team</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
          <div style="text-align: center; color: #aaa; font-size: 0.8em;">
            <p>Pro Sync</p>
            <p>Stepron Technologies</p>
            <p>Pune</p>
          </div>
        </div>
      `,
      attachments: [
        {
          filename: 'logo.png',
          path: logo,
          cid: 'logo'
        }
      ]
    };

    const status = await transporter.sendMail(mailOptions);
    if (status) {
      return "Email sent successfully!";
    } else {
      return "Error sending email";
    }
  } catch (error) {
    console.error("Error sending application confirmation email: ", error);
    return "Error sending email";
  }
}

// Send Interview Invitation Email
async function sendInterviewInvitationEmail(email: string, firstName: string, scheduledAt: string, meetingLink: string) {
  try {
    let transporter = nodemailer.createTransport({
      service: "Gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    const logo = path.join(__dirname, "../../static/images/logo.jpg");
    const interviewDate = new Date(scheduledAt).toLocaleDateString();
    const interviewTime = new Date(scheduledAt).toLocaleTimeString();

    let mailOptions = {
      from: process.env.EMAIL_USER,
      to: email,
      subject: "Interview Invitation - Pro Sync",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
          <div style="text-align: center; padding-bottom: 20px;">
            <img src="cid:logo" alt="Pro Sync Logo" style="width: 100px;">
          </div>
          <h2 style="color: #00466a; text-align: center;">Interview Invitation</h2>
          <p style="font-size: 1.1em;">Dear ${firstName},</p>
          <p>Congratulations! We are pleased to invite you for an interview at Pro Sync.</p>
          <div style="background: #e8f5e8; padding: 15px; border-radius: 5px; margin: 20px 0;">
            <h3 style="color: #00466a; margin-top: 0;">Interview Details:</h3>
            <p><strong>Date:</strong> ${interviewDate}</p>
            <p><strong>Time:</strong> ${interviewTime}</p>
            ${meetingLink ? `<p><strong>Meeting Link:</strong> <a href="${meetingLink}" style="color: #00466a;">${meetingLink}</a></p>` : ''}
          </div>
          <p><strong>Important Instructions:</strong></p>
          <ul>
            <li>Please join the meeting 5 minutes before the scheduled time</li>
            <li>Ensure you have a stable internet connection</li>
            <li>Keep your resume and relevant documents ready</li>
            <li>Test your camera and microphone beforehand</li>
          </ul>
          <p>If you have any questions or need to reschedule, please contact us immediately.</p>
          <p style="font-size: 0.9em; text-align: center;">Best of luck!<br />Pro Sync HR Team</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
          <div style="text-align: center; color: #aaa; font-size: 0.8em;">
            <p>Pro Sync</p>
            <p>Stepron Technologies</p>
            <p>Pune</p>
          </div>
        </div>
      `,
      attachments: [
        {
          filename: 'logo.png',
          path: logo,
          cid: 'logo'
        }
      ]
    };

    const status = await transporter.sendMail(mailOptions);
    if (status) {
      return "Email sent successfully!";
    } else {
      return "Error sending email";
    }
  } catch (error) {
    console.error("Error sending interview invitation email: ", error);
    return "Error sending email";
  }
}

// Send Onboarding Email with Login Credentials
async function sendOnboardingEmail(email: string, firstName: string, tempPassword: string) {
  try {
    let transporter = nodemailer.createTransport({
      service: "Gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    const logo = path.join(__dirname, "../../static/images/logo.jpg");
    const loginUrl = process.env.FRONTEND_URL || "https://prosync.com/login";

    let mailOptions = {
      from: process.env.EMAIL_USER,
      to: email,
      subject: "Welcome to Pro Sync - Login Credentials",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
          <div style="text-align: center; padding-bottom: 20px;">
            <img src="cid:logo" alt="Pro Sync Logo" style="width: 100px;">
          </div>
          <h2 style="color: #00466a; text-align: center;">Welcome to Pro Sync!</h2>
          <p style="font-size: 1.1em;">Dear ${firstName},</p>
          <p>Congratulations! You have successfully been onboarded to Pro Sync. We're excited to have you as part of our team.</p>
          
          <div style="background: #fff3cd; padding: 15px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #ffc107;">
            <h3 style="color: #856404; margin-top: 0;">Your Login Credentials:</h3>
            <p><strong>Email:</strong> ${email}</p>
            <p><strong>Temporary Password:</strong> <code style="background: #f8f9fa; padding: 2px 4px; border-radius: 3px;">${tempPassword}</code></p>
            <p><strong>Login URL:</strong> <a href="${loginUrl}" style="color: #00466a;">${loginUrl}</a></p>
          </div>

          <div style="background: #f8d7da; padding: 15px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #dc3545;">
            <h4 style="color: #721c24; margin-top: 0;">Important Security Note:</h4>
            <p style="margin: 0;">Please change your password immediately after your first login for security purposes.</p>
          </div>

          <p><strong>Next Steps:</strong></p>
          <ol>
            <li>Click on the login URL above</li>
            <li>Enter your email and temporary password</li>
            <li>Change your password when prompted</li>
            <li>Complete your profile setup</li>
            <li>Explore the system and start your journey with us!</li>
          </ol>

          <p>If you face any issues logging in, please contact our IT support team.</p>
          <p>Welcome aboard and looking forward to working with you!</p>
          
          <p style="font-size: 0.9em; text-align: center;">Regards,<br />Pro Sync HR Team</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
          <div style="text-align: center; color: #aaa; font-size: 0.8em;">
            <p>Pro Sync</p>
            <p>Stepron Technologies</p>
            <p>Pune</p>
          </div>
        </div>
      `,
      attachments: [
        {
          filename: 'logo.png',
          path: logo,
          cid: 'logo'
        }
      ]
    };

    const status = await transporter.sendMail(mailOptions);
    if (status) {
      return "Email sent successfully!";
    } else {
      return "Error sending email";
    }
  } catch (error) {
    console.error("Error sending onboarding email: ", error);
    return "Error sending email";
  }
}

export { 
  sendOTP, 
  sendOnBoardEmail,
  sendApplicationConfirmationEmail,
  sendInterviewInvitationEmail,
  sendOnboardingEmail,
  generateMeetingLink,
  extractTextFromPDF
};