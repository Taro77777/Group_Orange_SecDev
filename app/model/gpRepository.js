const bcrypt = require("bcryptjs");
const db = require("./db.js");

async function initializeSchema() {
  await db.query(
    `CREATE TABLE IF NOT EXISTS gp_setup (
      id TINYINT NOT NULL PRIMARY KEY,
      setup_complete BOOLEAN NOT NULL DEFAULT FALSE
    ) ENGINE=InnoDB`,
    [],
  );
  await db.query(
    `INSERT IGNORE INTO gp_setup (id, setup_complete)
     VALUES (1, FALSE)`,
    [],
  );
  await db.query(
    `CREATE TABLE IF NOT EXISTS gp_staff (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      full_name VARCHAR(120) NOT NULL,
      email VARCHAR(190) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('Practice administrator', 'Doctor', 'Nurse', 'Receptionist') NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`,
    [],
  );
  await db.query(
    `CREATE TABLE IF NOT EXISTS gp_patients (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      first_name VARCHAR(80) NOT NULL,
      last_name VARCHAR(80) NOT NULL,
      preferred_name VARCHAR(80) NULL,
      date_of_birth DATE NOT NULL,
      phone VARCHAR(40) NULL,
      email VARCHAR(190) NULL,
      address TEXT NULL,
      emergency_contact_name VARCHAR(120) NULL,
      emergency_contact_phone VARCHAR(40) NULL,
      created_by INT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX gp_patients_name_index (last_name, first_name),
      CONSTRAINT gp_patients_created_by_fk
        FOREIGN KEY (created_by) REFERENCES gp_staff(id)
    ) ENGINE=InnoDB`,
    [],
  );
  await db.query(
    `CREATE TABLE IF NOT EXISTS gp_patient_accounts (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      patient_id INT NOT NULL UNIQUE,
      email VARCHAR(190) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT gp_patient_accounts_patient_fk
        FOREIGN KEY (patient_id) REFERENCES gp_patients(id)
    ) ENGINE=InnoDB`,
    [],
  );
  await db.query(
    `CREATE TABLE IF NOT EXISTS gp_clinical_entries (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      patient_id INT NOT NULL,
      entry_type ENUM('history', 'personal_issue', 'clinical_note', 'observation') NOT NULL,
      content TEXT NOT NULL,
      created_by INT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX gp_clinical_entries_patient_index (patient_id, created_at),
      CONSTRAINT gp_clinical_entries_patient_fk
        FOREIGN KEY (patient_id) REFERENCES gp_patients(id),
      CONSTRAINT gp_clinical_entries_staff_fk
        FOREIGN KEY (created_by) REFERENCES gp_staff(id)
    ) ENGINE=InnoDB`,
    [],
  );
  await db.query(
    `CREATE TABLE IF NOT EXISTS gp_medications (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      patient_id INT NOT NULL,
      name VARCHAR(160) NOT NULL,
      dose VARCHAR(120) NOT NULL,
      schedule VARCHAR(160) NULL,
      status ENUM('active', 'stopped') NOT NULL DEFAULT 'active',
      tracking_note VARCHAR(500) NULL,
      recorded_by INT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX gp_medications_patient_index (patient_id, status),
      CONSTRAINT gp_medications_patient_fk
        FOREIGN KEY (patient_id) REFERENCES gp_patients(id),
      CONSTRAINT gp_medications_staff_fk
        FOREIGN KEY (recorded_by) REFERENCES gp_staff(id)
    ) ENGINE=InnoDB`,
    [],
  );
}

async function getSetupComplete() {
  const rows = await db.query(
    "SELECT setup_complete FROM gp_setup WHERE id = 1",
    [],
  );
  return Boolean(rows[0] && rows[0].setup_complete);
}

async function createInitialAdministrator(fullName, email, password) {
  return db.transaction(async (query) => {
    const setup = await query(
      "SELECT setup_complete FROM gp_setup WHERE id = 1 FOR UPDATE",
    );
    if (!setup[0] || setup[0].setup_complete) {
      const error = new Error("Initial setup has already been completed");
      error.code = "SETUP_ALREADY_COMPLETE";
      throw error;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await query(
      `INSERT INTO gp_staff (full_name, email, password_hash, role)
       VALUES (?, ?, ?, 'Practice administrator')`,
      [fullName.trim(), normalizeEmail(email), passwordHash],
    );
    await query("UPDATE gp_setup SET setup_complete = TRUE WHERE id = 1");
    return getStaffByIdWith(query, result.insertId);
  });
}

async function getStaffByIdWith(query, id) {
  const rows = await query(
    `SELECT id, full_name, email, role, is_active, created_at
     FROM gp_staff WHERE id = ?`,
    [id],
  );
  return rows[0] || null;
}

async function getStaffByEmail(email) {
  const rows = await db.query(
    `SELECT id, full_name, email, password_hash, role, is_active
     FROM gp_staff WHERE email = ? LIMIT 1`,
    [normalizeEmail(email)],
  );
  return rows[0] || null;
}

async function getStaffById(id) {
  const rows = await db.query(
    `SELECT id, full_name, email, role, is_active, created_at
     FROM gp_staff WHERE id = ?`,
    [id],
  );
  return rows[0] || null;
}

async function listStaff() {
  return db.query(
    `SELECT id, full_name, email, role, is_active, created_at
     FROM gp_staff ORDER BY full_name`,
    [],
  );
}

async function createStaff(fullName, email, password, role) {
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await db.query(
    `INSERT INTO gp_staff (full_name, email, password_hash, role)
     VALUES (?, ?, ?, ?)`,
    [fullName.trim(), normalizeEmail(email), passwordHash, role],
  );
  return getStaffById(result.insertId);
}

async function setStaffActive(id, isActive) {
  return db.transaction(async (query) => {
    const staffRows = await query(
      "SELECT id, role, is_active FROM gp_staff WHERE id = ? FOR UPDATE",
      [id],
    );
    const staff = staffRows[0];
    if (!staff) {
      return false;
    }

    if (!isActive && staff.role === "Practice administrator" && staff.is_active) {
      const admins = await query(
        `SELECT id FROM gp_staff
         WHERE role = 'Practice administrator' AND is_active = TRUE
         FOR UPDATE`,
      );
      if (admins.length <= 1) {
        const error = new Error("The final active administrator cannot be disabled");
        error.code = "FINAL_ADMIN";
        throw error;
      }
    }

    await query("UPDATE gp_staff SET is_active = ? WHERE id = ?", [
      isActive,
      id,
    ]);
    return true;
  });
}

async function countPatients() {
  const rows = await db.query(
    "SELECT COUNT(*) AS count FROM gp_patients",
    [],
  );
  return Number(rows[0].count);
}

async function searchPatients(searchTerm) {
  const search = String(searchTerm || "").trim().slice(0, 80);
  const pattern = `%${search.replace(/[!%_]/g, "!$&")}%`;
  return db.query(
    `SELECT id, first_name, last_name, preferred_name, date_of_birth, phone, email
     FROM gp_patients
     WHERE ? = '' OR first_name LIKE ? ESCAPE '!'
       OR last_name LIKE ? ESCAPE '!'
       OR preferred_name LIKE ? ESCAPE '!'
       OR CAST(id AS CHAR) LIKE ? ESCAPE '!'
     ORDER BY last_name, first_name
     LIMIT 100`,
    [search, pattern, pattern, pattern, pattern],
  );
}

async function createPatient(patient, createdBy) {
  const result = await db.query(
    `INSERT INTO gp_patients
      (first_name, last_name, preferred_name, date_of_birth, phone, email,
       address, emergency_contact_name, emergency_contact_phone, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      patient.firstName.trim(),
      patient.lastName.trim(),
      nullableText(patient.preferredName),
      patient.dateOfBirth,
      nullableText(patient.phone),
      nullableText(patient.email),
      nullableText(patient.address),
      nullableText(patient.emergencyContactName),
      nullableText(patient.emergencyContactPhone),
      createdBy,
    ],
  );
  return result.insertId;
}

async function updatePatient(id, patient) {
  const result = await db.query(
    `UPDATE gp_patients
     SET first_name = ?, last_name = ?, preferred_name = ?, date_of_birth = ?,
         phone = ?, email = ?, address = ?, emergency_contact_name = ?,
         emergency_contact_phone = ?
     WHERE id = ?`,
    [
      patient.firstName.trim(),
      patient.lastName.trim(),
      nullableText(patient.preferredName),
      patient.dateOfBirth,
      nullableText(patient.phone),
      nullableText(patient.email),
      nullableText(patient.address),
      nullableText(patient.emergencyContactName),
      nullableText(patient.emergencyContactPhone),
      id,
    ],
  );
  return result.affectedRows > 0;
}

async function getPatientById(id) {
  const rows = await db.query(
    `SELECT id, first_name, last_name, preferred_name, date_of_birth,
            phone, email, address, emergency_contact_name,
            emergency_contact_phone, created_at, updated_at
     FROM gp_patients WHERE id = ?`,
    [id],
  );
  return rows[0] || null;
}

async function createClinicalEntry(patientId, entryType, content, createdBy) {
  await db.query(
    `INSERT INTO gp_clinical_entries
      (patient_id, entry_type, content, created_by)
     VALUES (?, ?, ?, ?)`,
    [patientId, entryType, content.trim(), createdBy],
  );
}

async function listClinicalEntries(patientId) {
  return db.query(
    `SELECT e.id, e.entry_type, e.content, e.created_at, s.full_name AS author
     FROM gp_clinical_entries e
     JOIN gp_staff s ON s.id = e.created_by
     WHERE e.patient_id = ?
     ORDER BY e.created_at DESC
     LIMIT 100`,
    [patientId],
  );
}

async function createMedication(patientId, medication, recordedBy) {
  await db.query(
    `INSERT INTO gp_medications
      (patient_id, name, dose, schedule, status, tracking_note, recorded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      patientId,
      medication.name.trim(),
      medication.dose.trim(),
      nullableText(medication.schedule),
      medication.status,
      nullableText(medication.trackingNote),
      recordedBy,
    ],
  );
}

async function listMedications(patientId) {
  return db.query(
    `SELECT m.id, m.name, m.dose, m.schedule, m.status, m.tracking_note,
            m.created_at, s.full_name AS recorded_by_name
     FROM gp_medications m
     JOIN gp_staff s ON s.id = m.recorded_by
     WHERE m.patient_id = ?
     ORDER BY m.status = 'active' DESC, m.created_at DESC`,
    [patientId],
  );
}

async function setMedicationStatus(patientId, medicationId, status) {
  const result = await db.query(
    `UPDATE gp_medications SET status = ?
     WHERE id = ? AND patient_id = ?`,
    [status, medicationId, patientId],
  );
  return result.affectedRows > 0;
}

async function findPatientForPortalRegistration(email, dateOfBirth) {
  const rows = await db.query(
    `SELECT p.id, p.first_name, p.last_name, p.preferred_name, p.email
     FROM gp_patients p
     LEFT JOIN gp_patient_accounts a ON a.patient_id = p.id
     WHERE LOWER(p.email) = ? AND p.date_of_birth = ? AND a.id IS NULL
     LIMIT 1`,
    [normalizeEmail(email), dateOfBirth],
  );
  return rows[0] || null;
}

async function getPatientAccountByEmail(email) {
  const rows = await db.query(
    `SELECT a.id, a.patient_id, a.email, a.password_hash, a.is_active,
            p.first_name, p.last_name, p.preferred_name
     FROM gp_patient_accounts a
     JOIN gp_patients p ON p.id = a.patient_id
     WHERE a.email = ?
     LIMIT 1`,
    [normalizeEmail(email)],
  );
  return rows[0] || null;
}

async function getPatientAccount(patientId) {
  const rows = await db.query(
    `SELECT id, patient_id, email, is_active, created_at, updated_at
     FROM gp_patient_accounts
     WHERE patient_id = ?
     LIMIT 1`,
    [patientId],
  );
  return rows[0] || null;
}

async function upsertPatientAccount(patientId, email, password) {
  const passwordHash = await bcrypt.hash(password, 12);
  await db.query(
    `INSERT INTO gp_patient_accounts
      (patient_id, email, password_hash, is_active)
     VALUES (?, ?, ?, TRUE)
     ON DUPLICATE KEY UPDATE
      email = VALUES(email),
      password_hash = VALUES(password_hash),
      is_active = TRUE`,
    [patientId, normalizeEmail(email), passwordHash],
  );
  return getPatientAccount(patientId);
}

async function updatePatientAccountEmail(patientId, email) {
  const result = await db.query(
    `UPDATE gp_patient_accounts
     SET email = ?, is_active = TRUE
     WHERE patient_id = ?`,
    [normalizeEmail(email), patientId],
  );
  return result.affectedRows > 0;
}

async function updatePatientAccountPassword(patientId, password) {
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await db.query(
    `UPDATE gp_patient_accounts
     SET password_hash = ?, is_active = TRUE
     WHERE patient_id = ?`,
    [passwordHash, patientId],
  );
  return result.affectedRows > 0;
}

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function nullableText(value) {
  const trimmed = String(value || "").trim();
  return trimmed || null;
}

module.exports = {
  initializeSchema,
  getSetupComplete,
  createInitialAdministrator,
  getStaffByEmail,
  getStaffById,
  listStaff,
  createStaff,
  setStaffActive,
  countPatients,
  searchPatients,
  createPatient,
  updatePatient,
  getPatientById,
  createClinicalEntry,
  listClinicalEntries,
  createMedication,
  listMedications,
  setMedicationStatus,
  findPatientForPortalRegistration,
  getPatientAccountByEmail,
  getPatientAccount,
  upsertPatientAccount,
  updatePatientAccountEmail,
  updatePatientAccountPassword,
};
