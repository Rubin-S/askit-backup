import {
  User,
  RecordOTP,
  ServiceProvider,
} from "../models/user-model.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import axios from "axios";
import nodemailer from "nodemailer";
import otpGenerator from "otp-generator";

// Helper for hashing OTP
const hashedOTP = (otp) => {
  return crypto.createHash("sha256").update(otp.toString()).digest("hex");
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required",
      });
    }
    const userExist = await User.findOne({ email });
    if (!userExist) {
      return res.status(400).json({
        message: "Invalid credentials",
      });
    }

    const isPasswordValid = await bcrypt.compare(password, userExist.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    const token = await userExist.generateToken();

    res.cookie("access_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 30 * 24 * 60 * 60 * 1000,
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    });

    res.status(200).json({
      message: "Login Successful",
      userId: userExist._id.toString(),
    });
  } catch (error) {
    next(error);
  }
};

export const register = async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;

    const userExist = await User.findOne({ email });
    if (userExist) {
      return res.status(400).json({ message: "User already exists" });
    }

    const userCreated = await User.create({
      name,
      email,
      password,
      phone,
    });
    const token = await userCreated.generateToken();
    res.cookie("access_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 24 * 60 * 60 * 1000,
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    });

    res.status(200).json({
      user: userCreated,
      message: "User registered successfully",
    });
  } catch (error) {
    res.status(500).json({
      message: "Internal Server Error",
      error: error.message,
    });
  }
};

export const logout = async (req, res) => {
  return res
    .clearCookie("access_token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    })
    .status(200)
    .json({ message: "Successfully logged out" });
};

export const sendOTP = async (req, res) => {
  const { phone } = req.body;

  // Use crypto for better randomness or stick to otp-generator if configured well
  const otp = otpGenerator.generate(6, {
    digits: true,
    lowerCaseAlphabets: false,
    upperCaseAlphabets: false,
    specialChars: false,
  });

  try {
    const hashedOtpValue = hashedOTP(otp);

    // Check if we should rate limit based on createdAt?
    // Ideally use Redis for rate limiting, but for now just update.
    await RecordOTP.findOneAndUpdate(
      { identifier: phone },
      { otp: hashedOtpValue, createdAt: new Date() },
      { upsert: true, new: true }
    );

    // TODO: move this external API call to a separate service/utility file
    const response = await axios.get("https://www.fast2sms.com/dev/bulkV2", {
      params: {
        authorization: process.env.FAST2SMS_API_KEY,
        route: "q",
        message: `Your verification code for the ASK IT is ${otp}`,
        language: "english",
        flash: 0,
        numbers: phone,
      },
    });

    res
      .status(200)
      .json({ message: "OTP sent successfully" });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Failed to send OTP", error: error.message });
  }
};

export const sendEmailOTP = async (req, res) => {
  const { email } = req.body;
  // Use crypto.randomInt for secure integer generation
  const otp = crypto.randomInt(100000, 999999).toString();

  const hashedOtpValue = hashedOTP(otp);
  const otpData = {
    otp: hashedOtpValue,
    createdAt: Date.now(),
  };

  try {
    let record = await RecordOTP.findOne({ identifier: email });
    if (record) {
      Object.assign(record, otpData);
      await record.save();
    } else {
      await RecordOTP.create({ identifier: email, ...otpData });
    }

    // Send OTP via email
    await nodemailer
      .createTransport({
        service: "Gmail",
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASSWORD,
        },
      })
      .sendMail({
        from: process.env.EMAIL_USER,
        to: email,
        subject: "Your OTP Code for ASKIT",
        text: `Your OTP code is ${otp}. It is valid for 60 seconds.`,
      });

    res.status(200).json({ message: "OTP sent to email" });
  } catch (err) {
    res.status(500).json({ message: "Failed to send email OTP" });
  }
};

export const verifyOTP = async (req, res) => {
  let { identifier, email, phone, otp } = req.body;
  if (!identifier) identifier = email || phone;
  if (!identifier || !otp) {
    return res.status(400).json({ message: "Identifier and OTP are required" });
  }
  try {
    const record = await RecordOTP.findOne({ identifier });
    if (!record) {
      return res.status(400).json({ message: "OTP expired or not found" });
    }
    const incomingHashedOtp = hashedOTP(otp);
    if (record.otp !== incomingHashedOtp) {
      return res.status(400).json({ message: "Invalid OTP" });
    }
    res.status(200).json({ message: "OTP verified successfully" });
  } catch (error) {
    res
      .status(500)
      .json({ message: "OTP verification failed", error: error.message });
  }
};

export const checkEmailAvailability = async (req, res) => {
  const email = req.query.email;
  const userExist = await User.findOne({ email });
  return res.json({ exists: !!userExist });
};
