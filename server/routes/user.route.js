import { Router } from "express";
import { User } from "../models/user-model.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import authorization from "../middlewares/authorization.js";
import passport from "../config/passport.js";
import upload from "../middlewares/upload.js";
import { uploadVideos } from "../controllers/video.controller.js";

// Controllers
import * as authController from "../controllers/auth.controller.js";
import * as userController from "../controllers/user.controller.js";
import * as serviceController from "../controllers/service.controller.js";
import * as faqController from "../controllers/faq.controller.js";
import * as commentController from "../controllers/comment.controller.js";
import * as videoController from "../controllers/video.controller.js";

const router = Router();

// --- Auth Routes ---
router.post("/login", authController.login);
router.post("/register", authController.register);
router.post("/logout", authController.logout);
router.post("/send-otp", authController.sendOTP);
router.post("/send-email-otp", authController.sendEmailOTP);
router.post("/verify-otp", authController.verifyOTP);
router.get("/check-email", authController.checkEmailAvailability);
router.get("/validate", authorization, (req, res) => {
  res.json({ message: "User is authenticated", user: req.user });
});

// --- Google Auth ---
router.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"] })
);

router.get(
  "/google/callback",
  passport.authenticate("google", { failureRedirect: "/login" }),
  async (req, res) => {
    if (req.user.temp) {
      req.session.tempGoogleUser = req.user;
      return res.redirect(`${process.env.REACT_APP_CLIENT_URL}/signin2`);
    }

    const token = jwt.sign({ id: req.user._id }, process.env.JWT_SECRET_KEY, {
      expiresIn: "7d",
    });

    res.cookie("access_token", token, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.redirect(`${process.env.REACT_APP_CLIENT_URL}`);
  }
);

router.post("/SignUp-google", async (req, res) => {
  const { username, password } = req.body;
  const { tempGoogleUser } = req.session;
  if (!tempGoogleUser) return res.status(400).send("session expired");
  const hashedPassword = await bcrypt.hash(password, 10);
  try {
    const newUser = await User.create({
      name: tempGoogleUser.name,
      email: tempGoogleUser.email,
      username,
      password: hashedPassword,
      googleId: tempGoogleUser.googleId,
      profilePicture: tempGoogleUser.profilePicture,
      isGoogleUser: true,
    });
    await newUser.save();

    req.login(newUser, (err) => {
      if (err) return res.status(500).send("Login failed");
      res.redirect(`${process.env.REACT_APP_CLIENT_URL}/dashboard`);
    });
  } catch (err) {
    res.status(500).send("Failed to create account");
  }
});

router.get("/temp-user", (req, res) => {
  if (req.session.tempGoogleUser) {
    return res.json(req.session.tempGoogleUser);
  }
  res.status(404).json({ message: "No temporary user found" });
});

// --- User Routes ---
router.get("/api/profile/:id", authorization, userController.getProfile);

// --- Service Provider Routes ---
router.get("/serviceProviders", serviceController.getServiceProviders);
router.get("/queryServiceProviders", serviceController.queryServiceProviders);
router.post(
  "/post-service",
  upload.fields([
    { name: "image", maxCount: 1 },
    { name: "aadhaar", maxCount: 1 },
    { name: "quotationFile", maxCount: 1 },
    { name: "pricingFile", maxCount: 1 },
    { name: "termsFile", maxCount: 1 },
    { name: "logoImg", maxCount: 1 },
    { name: "workImages", maxCount: 10 },
    { name: "certifications", maxCount: 10 },
  ]),
  serviceController.postService
);

// --- FAQ Routes ---
router.get("/api/faqs/:type?", faqController.getFAQs);
router.post("/api/faqs/support", faqController.askQuestion);

// --- Video Routes ---
// Should be secured route only Admin can do it
router.post("/api/videos/upload", uploadVideos);
router.get("/api/videos/getVideos", videoController.getVideos);
router.get("/api/videos/:id", videoController.getVideoById);
router.post("/api/videos/:id/like", videoController.likeVideo);

// --- Comment Routes ---
router.get("/api/comments/:videoId", commentController.getComments);
router.post("/api/comments", commentController.postComment);
router.post("/api/comments/reply", commentController.replyToComment);
router.put("/api/comments/:id", authorization, commentController.updateComment);
router.post("/api/comments/:id/like", commentController.likeComment);
router.post("/api/comments/:id/unlike", commentController.unlikeComment);
router.delete("/api/comments/:id", authorization, commentController.deleteComment);

export { router };
