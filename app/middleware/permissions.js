const rolePermissions = Object.freeze({
  "Practice administrator": [
    "dashboard:read",
    "patients:read",
    "patients:create",
    "patients:update",
    "staff:manage",
  ],
  Doctor: [
    "dashboard:read",
    "patients:read",
    "patients:create",
    "patients:update",
    "clinical:read",
    "clinical:write",
    "medications:read",
    "medications:write",
  ],
  Nurse: [
    "dashboard:read",
    "patients:read",
    "patients:create",
    "patients:update",
    "clinical:read",
    "clinical:write",
    "medications:read",
  ],
  Receptionist: [
    "dashboard:read",
    "patients:read",
    "patients:create",
    "patients:update",
  ],
  Patient: [
    "dashboard:read",
    "patients:read",
    "clinical:read",
    "medications:read",
  ],
});

function hasPermission(role, permission) {
  return Boolean(rolePermissions[role] && rolePermissions[role].includes(permission));
}

function requireAuthentication(req, res, next) {
  if (!req.session.staff) {
    return res.redirect("/login");
  }
  res.locals.currentUser = req.session.staff;
  next();
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.session.staff) {
      return res.redirect("/login");
    }
    if (!hasPermission(req.session.staff.role, permission)) {
      return res.status(403).render("pages/forbidden");
    }
    res.locals.currentUser = req.session.staff;
    next();
  };
}

module.exports = {
  rolePermissions,
  hasPermission,
  requireAuthentication,
  requirePermission,
};
