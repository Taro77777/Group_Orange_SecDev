require("dotenv").config();

const crypto = require("crypto");
const express = require("express");
const session = require("express-session");
const asyncHandler = require("../middleware/asyncHandler.js");
const repository = require("../model/gpRepository.js");

const app = express();
const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret && process.env.NODE_ENV === "production") {
  throw new Error("SESSION_SECRET must be configured in production");
}

app.set("view engine", "pug");
app.set("views", "./app/views");
app.use(express.static("static"));
app.use(express.urlencoded({ extended: false, limit: "20kb" }));
app.use(
  session({
    secret: sessionSecret || crypto.randomBytes(32).toString("hex"),
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      sameSite: "lax",
    },
  }),
);

app.use((req, res, next) => {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  }
  res.locals.csrfToken = req.session.csrfToken;
  res.locals.currentUser = req.session.staff || null;

  if (req.method === "POST") {
    const submittedToken = String(req.body._csrf || "");
    const expectedToken = req.session.csrfToken;
    const submitted = Buffer.from(submittedToken);
    const expected = Buffer.from(expectedToken);
    if (
      submitted.length !== expected.length ||
      !crypto.timingSafeEqual(submitted, expected)
    ) {
      return res.status(403).render("pages/forbidden", {
        message: "This form expired. Reload the page and try again.",
      });
    }
  }
  next();
});

app.get(
  "/",
  asyncHandler(async (req, res) => {
    if (req.session.staff) {
      return res.redirect("/dashboard");
    }
    return res.render("pages/landing", {
      setupComplete: await repository.getSetupComplete(),
    });
  }),
);

app.use(require("./loginController.js"));
app.use(require("./practiceController.js"));

app.use((req, res) => res.status(404).render("pages/not-found"));
app.use((error, req, res, next) => {
  console.error("GP practice request failed:", error.message);
  if (res.headersSent) {
    return next(error);
  }
  return res.status(500).render("pages/error");
});

repository
  .initializeSchema()
  .then(() => {
    app.listen(3000, () => {
      console.log("GP practice demo running at http://127.0.0.1:3000/");
    });
  })
  .catch((error) => {
    console.error("Could not initialize GP demo database:", error.message);
    process.exitCode = 1;
  });

module.exports = app;
