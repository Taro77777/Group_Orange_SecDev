const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const express = require("express");
const asyncHandler = require("../middleware/asyncHandler.js");
const repository = require("../model/gpRepository.js");

const router = express.Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
      !password ||
      password.length > 128
    ) {
      return res.status(400).render("pages/setup", {
        error: "Check the name and email, and enter a password.",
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
    const staffAccount = email ? await repository.getStaffByEmail(email) : null;
    const patientAccount =
      email && !staffAccount
        ? await repository.getPatientAccountByEmail(email)
        : null;
    const account = staffAccount || patientAccount;
    const validPassword =
      account &&
      account.is_active &&
      password &&
      (await bcrypt.compare(password, account.password_hash));

    if (!validPassword) {
      return res.status(401).render("pages/login", {
        error: "Email or password is incorrect, or this account is inactive.",
      });
    }

    await establishSession(
      req,
      patientAccount
        ? {
            id: patientAccount.patient_id,
            full_name: [
              patientAccount.preferred_name || patientAccount.first_name,
              patientAccount.last_name,
            ].join(" "),
            email: patientAccount.email,
            role: "Patient",
            accountType: "patient",
            patientId: patientAccount.patient_id,
          }
        : {
            id: account.id,
            full_name: account.full_name,
            email: account.email,
            role: account.role,
            accountType: "staff",
          },
    );
    return res.redirect("/dashboard");
  }),
);

router.get(
  "/patient/register",
  asyncHandler(async (req, res) => {
    if (req.session.staff) {
      return res.redirect("/dashboard");
    }
    if (!(await repository.getSetupComplete())) {
      return res.redirect("/setup");
    }
    return res.render("pages/patient-register", { error: null, formData: {} });
  }),
);

router.post(
  "/patient/register",
  asyncHandler(async (req, res) => {
    if (!(await repository.getSetupComplete())) {
      return res.redirect("/setup");
    }

    const email = String(req.body.email || "").trim();
    const dateOfBirth = String(req.body.dateOfBirth || "").trim();
    const password = String(req.body.password || "");
    if (
      !emailPattern.test(email) ||
      !isValidPastDate(dateOfBirth) ||
      !password ||
      password.length > 128
    ) {
      return res.status(400).render("pages/patient-register", {
        error: "Enter your patient email, date of birth, and a password.",
        formData: { email, dateOfBirth },
      });
    }

    const patient = await repository.findPatientForPortalRegistration(
      email,
      dateOfBirth,
    );
    if (!patient) {
      return res.status(404).render("pages/patient-register", {
        error:
          "No unregistered patient record matches that email and date of birth.",
        formData: { email, dateOfBirth },
      });
    }

    try {
      await repository.upsertPatientAccount(patient.id, email, password);
      await establishSession(req, {
        id: patient.id,
        full_name:
          patient.preferred_name ||
          [patient.first_name, patient.last_name].join(" "),
        email,
        role: "Patient",
        accountType: "patient",
        patientId: patient.id,
      });
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).render("pages/patient-register", {
          error: "That email address or patient account is already registered.",
          formData: { email, dateOfBirth },
        });
      }
      throw error;
    }
    return res.redirect(`/patients/${patient.id}`);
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

function isValidPastDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    value <= new Date().toISOString().slice(0, 10)
  );
}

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
        accountType: staff.accountType || "staff",
        patientId: staff.patientId || null,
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
