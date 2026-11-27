const test = require("node:test");
const assert = require("node:assert/strict");
const { hasPermission } = require("../app/middleware/permissions.js");

test("administrators manage staff and demographics, not clinical records", () => {
  assert.equal(hasPermission("Practice administrator", "staff:manage"), true);
  assert.equal(hasPermission("Practice administrator", "patients:read"), true);
  assert.equal(hasPermission("Practice administrator", "clinical:read"), false);
  assert.equal(hasPermission("Practice administrator", "medications:read"), false);
});

test("care roles can read and write clinical notes", () => {
  for (const role of ["Doctor", "Nurse"]) {
    assert.equal(hasPermission(role, "clinical:read"), true);
    assert.equal(hasPermission(role, "clinical:write"), true);
  }
});

test("only doctors can change medication tracking entries", () => {
  assert.equal(hasPermission("Doctor", "medications:write"), true);
  assert.equal(hasPermission("Nurse", "medications:read"), true);
  assert.equal(hasPermission("Nurse", "medications:write"), false);
  assert.equal(hasPermission("Receptionist", "medications:read"), false);
});

test("patient and unknown role permissions are isolated", () => {
  assert.equal(hasPermission("Patient", "patients:read"), true);
  assert.equal(hasPermission("Patient", "clinical:read"), true);
  assert.equal(hasPermission(undefined, "staff:manage"), false);
});
