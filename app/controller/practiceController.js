const express = require("express");
const asyncHandler = require("../middleware/asyncHandler.js");
const {
  hasPermission,
  requirePermission,
} = require("../middleware/permissions.js");
const repository = require("../model/gpRepository.js");

const router = express.Router();
const roles = [
  "Practice administrator",
  "Doctor",
  "Nurse",
  "Receptionist",
];
const clinicalEntryTypes = [
  "history",
  "personal_issue",
  "clinical_note",
  "observation",
];

router.get(
  "/dashboard",
  requirePermission("dashboard:read"),
  asyncHandler(async (req, res) => {
    if (req.session.staff.accountType === "patient") {
      return res.redirect(`/patients/${req.session.staff.patientId}`);
    }
    const patientCount = await repository.countPatients();
    return res.render("pages/dashboard", {
      patientCount,
      staff: req.session.staff,
    });
  }),
);

router.get(
  "/patients",
  requirePermission("patients:read"),
  asyncHandler(async (req, res) => {
    if (req.session.staff.accountType === "patient") {
      return res.redirect(`/patients/${req.session.staff.patientId}`);
    }
    const search = String(req.query.search || "");
    const patients = await repository.searchPatients(req.query.search);
    return res.render("pages/patients", { patients, search });
  }),
);

router.get(
  "/patients/new",
  requirePermission("patients:create"),
  (req, res) => res.render("pages/patient-form", { error: null, formData: {} }),
);

router.post(
  "/patients",
  requirePermission("patients:create"),
  asyncHandler(async (req, res) => {
    const patient = readPatientForm(req.body);
    const error = validatePatient(patient);
    if (error) {
      return res.status(400).render("pages/patient-form", {
        error,
        formData: req.body,
      });
    }

    const id = await repository.createPatient(patient, req.session.staff.id);
    return res.redirect(`/patients/${id}`);
  }),
);

router.get(
  "/patients/:id/edit",
  requirePermission("patients:update"),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const patient = id ? await repository.getPatientById(id) : null;
    if (!patient) {
      return res.status(404).render("pages/not-found");
    }

    return res.render("pages/patient-form", {
      error: null,
      formAction: `/patients/${id}/update`,
      formTitle: "Update patient details",
      formData: {
        firstName: patient.first_name,
        lastName: patient.last_name,
        preferredName: patient.preferred_name,
        dateOfBirth: patient.date_of_birth,
        phone: patient.phone,
        email: patient.email,
        address: patient.address,
        emergencyContactName: patient.emergency_contact_name,
        emergencyContactPhone: patient.emergency_contact_phone,
      },
    });
  }),
);

router.post(
  "/patients/:id/update",
  requirePermission("patients:update"),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const patient = readPatientForm(req.body);
    const error = validatePatient(patient);
    if (!id || error) {
      return res.status(400).render("pages/patient-form", {
        error: error || "Invalid patient record.",
        formAction: id ? `/patients/${id}/update` : "/patients",
        formTitle: "Update patient details",
        formData: req.body,
      });
    }
    if (!(await repository.getPatientById(id))) {
      return res.status(404).render("pages/not-found");
    }
    await repository.updatePatient(id, patient);
    return res.redirect(`/patients/${id}`);
  }),
);

router.get(
  "/patients/:id",
  requirePermission("patients:read"),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) {
      return res.status(404).render("pages/not-found");
    }
    if (
      req.session.staff.accountType === "patient" &&
      req.session.staff.patientId !== id
    ) {
      return res.status(403).render("pages/forbidden");
    }
    const patient = await repository.getPatientById(id);
    if (!patient) {
      return res.status(404).render("pages/not-found");
    }

    const role = req.session.staff.role;
    const canReadClinical = hasPermission(role, "clinical:read");
    const canWriteClinical = hasPermission(role, "clinical:write");
    const canReadMedication = hasPermission(role, "medications:read");
    const canWriteMedication = hasPermission(role, "medications:write");
    const canUpdatePatient = hasPermission(role, "patients:update");
    const canManagePortal =
      req.session.staff.accountType === "staff" &&
      canUpdatePatient;
    const patientAccount = canManagePortal
      ? await repository.getPatientAccount(id)
      : null;
    const [clinicalEntries, medications] = canReadClinical
      ? await Promise.all([
          repository.listClinicalEntries(id),
          repository.listMedications(id),
        ])
      : [[], []];

    return res.render("pages/patient-detail", {
      patient,
      clinicalEntries,
      medications,
      canReadClinical,
      canWriteClinical,
      canReadMedication,
      canWriteMedication,
      canUpdatePatient,
      canManagePortal,
      patientAccount,
      entryTypes: clinicalEntryTypes,
    });
  }),
);

router.post(
  "/patients/:id/clinical",
  requirePermission("clinical:write"),
  asyncHandler(async (req, res) => {
    const patientId = parseId(req.params.id);
    const entryType = String(req.body.entryType || "");
    const content = String(req.body.content || "").trim();
    if (
      !patientId ||
      !clinicalEntryTypes.includes(entryType) ||
      !content ||
      content.length > 5000
    ) {
      return res.status(400).send("Enter a valid record type and note.");
    }
    if (!(await repository.getPatientById(patientId))) {
      return res.status(404).render("pages/not-found");
    }

    await repository.createClinicalEntry(
      patientId,
      entryType,
      content,
      req.session.staff.id,
    );
    return res.redirect(`/patients/${patientId}`);
  }),
);

router.post(
  "/patients/:id/medications",
  requirePermission("medications:write"),
  asyncHandler(async (req, res) => {
    const patientId = parseId(req.params.id);
    const medication = {
      name: String(req.body.name || "").trim(),
      dose: String(req.body.dose || "").trim(),
      schedule: String(req.body.schedule || "").trim(),
      status: "active",
      trackingNote: String(req.body.trackingNote || "").trim(),
    };
    if (
      !patientId ||
      !medication.name ||
      medication.name.length > 160 ||
      !medication.dose ||
      medication.dose.length > 120 ||
      medication.schedule.length > 160 ||
      medication.trackingNote.length > 500
    ) {
      return res.status(400).send("Enter valid medication tracking details.");
    }
    if (!(await repository.getPatientById(patientId))) {
      return res.status(404).render("pages/not-found");
    }

    await repository.createMedication(
      patientId,
      medication,
      req.session.staff.id,
    );
    return res.redirect(`/patients/${patientId}`);
  }),
);

router.post(
  "/patients/:patientId/medications/:medicationId/status",
  requirePermission("medications:write"),
  asyncHandler(async (req, res) => {
    const patientId = parseId(req.params.patientId);
    const medicationId = parseId(req.params.medicationId);
    const status = String(req.body.status || "");
    if (
      !patientId ||
      !medicationId ||
      !["active", "stopped"].includes(status)
    ) {
      return res.status(400).send("Choose a valid medication status.");
    }
    const updated = await repository.setMedicationStatus(
      patientId,
      medicationId,
      status,
    );
    if (!updated) {
      return res.status(404).render("pages/not-found");
    }
    return res.redirect(`/patients/${patientId}`);
  }),
);

router.post(
  "/patients/:id/access",
  requirePermission("patients:update"),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const email = String(req.body.email || "").trim();
    const password = String(req.body.password || "");
    if (!id || !isValidEmail(email) || !password || password.length > 128) {
      return res.status(400).send("Enter a valid email and password.");
    }
    if (!(await repository.getPatientById(id))) {
      return res.status(404).render("pages/not-found");
    }

    try {
      await repository.upsertPatientAccount(id, email, password);
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).send("That patient portal email is already in use.");
      }
      throw error;
    }
    return res.redirect(`/patients/${id}`);
  }),
);

router.post(
  "/patients/:id/access/email",
  requirePermission("patients:update"),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const email = String(req.body.email || "").trim();
    if (!id || !isValidEmail(email)) {
      return res.status(400).send("Enter a valid patient login email.");
    }

    try {
      const updated = await repository.updatePatientAccountEmail(id, email);
      if (!updated) {
        return res.status(404).send("Create a patient portal account first.");
      }
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).send("That patient portal email is already in use.");
      }
      throw error;
    }
    return res.redirect(`/patients/${id}`);
  }),
);

router.post(
  "/patients/:id/access/password",
  requirePermission("patients:update"),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const password = String(req.body.password || "");
    if (!id || !password || password.length > 128) {
      return res.status(400).send("Enter a valid new patient password.");
    }
    const updated = await repository.updatePatientAccountPassword(id, password);
    if (!updated) {
      return res.status(404).send("Create a patient portal account first.");
    }
    return res.redirect(`/patients/${id}`);
  }),
);

router.get(
  "/staff",
  requirePermission("staff:manage"),
  asyncHandler(async (req, res) => {
    return res.render("pages/staff", {
      staffMembers: await repository.listStaff(),
      error: null,
    });
  }),
);

router.post(
  "/staff",
  requirePermission("staff:manage"),
  asyncHandler(async (req, res) => {
    const fullName = String(req.body.fullName || "").trim();
    const email = String(req.body.email || "").trim();
    const password = String(req.body.password || "");
    const role = String(req.body.role || "");
    if (
      !fullName ||
      fullName.length > 120 ||
      !isValidEmail(email) ||
      !password ||
      password.length > 128 ||
      !roles.includes(role)
    ) {
      return res.status(400).render("pages/staff", {
        staffMembers: await repository.listStaff(),
        error: "Enter a name, valid email, role, and password.",
      });
    }

    try {
      await repository.createStaff(fullName, email, password, role);
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).render("pages/staff", {
          staffMembers: await repository.listStaff(),
          error: "That email address is already in use.",
        });
      }
      throw error;
    }
    return res.redirect("/staff");
  }),
);

router.post(
  "/staff/:id/active",
  requirePermission("staff:manage"),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const activeValue = String(req.body.active || "");
    if (!id || !["true", "false"].includes(activeValue)) {
      return res.status(400).send("Choose a valid account status.");
    }
    if (id === req.session.staff.id) {
      return res.status(400).render("pages/staff", {
        staffMembers: await repository.listStaff(),
        error: "You cannot change your own account status.",
      });
    }

    try {
      const updated = await repository.setStaffActive(
        id,
        activeValue === "true",
      );
      if (!updated) {
        return res.status(404).render("pages/not-found");
      }
    } catch (error) {
      if (error.code === "FINAL_ADMIN") {
        return res.status(409).render("pages/staff", {
          staffMembers: await repository.listStaff(),
          error: "The final active administrator cannot be disabled.",
        });
      }
      throw error;
    }
    return res.redirect("/staff");
  }),
);

function readPatientForm(body) {
  return {
    firstName: String(body.firstName || "").trim(),
    lastName: String(body.lastName || "").trim(),
    preferredName: String(body.preferredName || "").trim(),
    dateOfBirth: String(body.dateOfBirth || ""),
    phone: String(body.phone || "").trim(),
    email: String(body.email || "").trim(),
    address: String(body.address || "").trim(),
    emergencyContactName: String(body.emergencyContactName || "").trim(),
    emergencyContactPhone: String(body.emergencyContactPhone || "").trim(),
  };
}

function validatePatient(patient) {
  if (!patient.firstName || !patient.lastName) {
    return "First and last names are required.";
  }
  if (
    patient.firstName.length > 80 ||
    patient.lastName.length > 80 ||
    patient.preferredName.length > 80 ||
    patient.phone.length > 40 ||
    patient.email.length > 190 ||
    patient.emergencyContactName.length > 120 ||
    patient.emergencyContactPhone.length > 40
  ) {
    return "One or more fields are too long.";
  }
  if (patient.email && !isValidEmail(patient.email)) {
    return "Enter a valid email address.";
  }
  if (!isValidPastDate(patient.dateOfBirth)) {
    return "Enter a valid date of birth in the past.";
  }
  return null;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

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

function parseId(value) {
  if (!/^[1-9]\d*$/.test(String(value))) {
    return null;
  }
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

module.exports = router;
