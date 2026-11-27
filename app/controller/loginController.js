const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const express = require("express");
const asyncHandler = require("../middleware/asyncHandler.js");
const repository = require("../model/gpRepository.js");

const router = express.Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const minimumPasswordLength = 12;

router.get(
  "/setup",
  asyncHandler(async (req, res) => {
    if (await repository.getSetupComplete()) {
      return res.redirect("/login");
    }
    return res.render("pages/setup", { error: null });
  }),
);

router.post(
  "/setup",
  asyncHandler(async (req, res) => {
    if (await repository.getSetupComplete()) {
      return res.redirect("/login");
    }

    const fullName = String(req.body.fullName || "").trim();
    const email = String(req.body.email || "").trim();
    const password = String(req.body.password || "");
    if (
      !fullName ||
      fullName.length > 120 ||
      !emailPattern.test(email) ||
      password.length < minimumPasswordLength
    ) {
      return res.status(400).render("pages/setup", {
        error: "Check the name, email, and password. Passwords must be at least 12 characters.",
      });
    }

    try {
      const staff = await repository.createInitialAdministrator(
        fullName,
        email,
        password,
      );
      await establishSession(req, staff);
      return res.redirect("/dashboard");
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).render("pages/setup", {
          error: "That email address is already in use.",
        });
      }
      if (error.code === "SETUP_ALREADY_COMPLETE") {
        return res.redirect("/login");
      }
      throw error;
    }
  }),
);

router.get(
  "/login",
  asyncHandler(async (req, res) => {
    if (req.session.staff) {
      return res.redirect("/dashboard");
    }
    if (!(await repository.getSetupComplete())) {
      return res.redirect("/setup");
    }
    return res.render("pages/login", { error: null });
  }),
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    if (!(await repository.getSetupComplete())) {
      return res.redirect("/setup");
    }

    const email = String(req.body.email || "").trim();
    const password = String(req.body.password || "");
    const account = email ? await repository.getStaffByEmail(email) : null;
    const validPassword =
      account &&
      account.is_active &&
      (await bcrypt.compare(password, account.password_hash));

    if (!validPassword) {
      return res.status(401).render("pages/login", {
        error: "Email or password is incorrect, or this account is inactive.",
      });
    }

    await establishSession(req, {
      id: account.id,
      full_name: account.full_name,
      email: account.email,
      role: account.role,
    });
    return res.redirect("/dashboard");
  }),
);

router.post("/logout", (req, res, next) => {
  req.session.destroy((error) => {
    if (error) {
      return next(error);
    }
    res.clearCookie("connect.sid");
    return res.redirect("/");
  });
});

async function establishSession(req, staff) {
  await new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) {
        return reject(error);
      }
      req.session.staff = {
        id: staff.id,
        fullName: staff.full_name,
        email: staff.email,
        role: staff.role,
      };
      req.session.csrfToken = crypto.randomBytes(32).toString("hex");
      req.session.save((saveError) => {
        if (saveError) {
          return reject(saveError);
        }
        resolve();
      });
    });
  });
}

module.exports = router;
