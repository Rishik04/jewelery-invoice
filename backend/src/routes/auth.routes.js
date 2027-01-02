import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import UserModel from "../model/user.js";
import { auth } from "../auth/auth.js";
// import logger from "../utils/logger.js";

const authRoutes = express.Router();

/*
LOGIN
*/
authRoutes.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    // logger.info(`Login attempt for ${email}`);
    const user = await UserModel.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const token = jwt.sign(
      {
        userId: user._id,
        role: user.role,
        email: user.email,
        tenantId: user.tenantId,
      },
      process.env.JWT_SECRET,
      { expiresIn: "6h" },
    );

    // logger.info(`User logged in ${user.email}`);

    res.json({
      success: true,
      token,
    });
  } catch (error) {
    // logger.error("Login error", error);
    next(error);
  }
});

/*
ONBOARD OWNER
*/
authRoutes.post("/onboard", async (req, res, next) => {
  try {
    const { name, email, password, companyName } = req.body;

    // logger.info(`Onboarding new owner ${email}`);

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await UserModel.create({
      name,
      email,
      password: hashedPassword,
      role: "OWNER",
      companyName,
    });

    res.status(201).json({
      message: "User registered successfully",
      userId: user._id,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        error: "Email already exists",
      });
    }

    // logger.error("Onboard error", error);
    next(error);
  }
});

/*
REGISTER USER UNDER TENANT
*/
authRoutes.post("/:tenantId/register", async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await UserModel.create({
      name,
      email,
      password: hashedPassword,
      role: "USER",
      tenantId: req.params.tenantId,
    });

    // logger.info(`User created under tenant ${req.params.tenantId}`);

    res.status(201).json({
      message: "User registered successfully",
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        error: "Email already exists",
      });
    }

    // logger.error("Register error", error);
    next(error);
  }
});

/*
CURRENT USER PROFILE
*/
authRoutes.get("/me", auth, async (req, res, next) => {
  try {
    const user = await UserModel.findById(req.user.userId).select("-password").lean();
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    res.json({ success: true, user });
  } catch (error) {
    next(error);
  }
});

/*
CHANGE PASSWORD
*/
authRoutes.put("/change-password", auth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "Current and new passwords are required" });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters" });
    }

    const user = await UserModel.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const match = await bcrypt.compare(currentPassword, user.password);
    if (!match) {
      return res.status(400).json({ error: "Current password is incorrect" });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.json({ success: true, message: "Password updated successfully" });
  } catch (error) {
    next(error);
  }
});

export default authRoutes;
