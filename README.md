# PracticeDesk GP Practice Demo

PracticeDesk is a coursework prototype for a GP practice workflow. It supports staff sign-in, patient demographics, care-team notes, and medication tracking with role-based permissions.

> **Synthetic data only.** This prototype is not a clinical system, is not connected to NHS services, does not prescribe medication, and must not be used to store real patient information or make care decisions.

## Run locally

1. Install Node.js and Docker Desktop.
2. Ensure the project `.env` points to the existing `RoeStack` database and contains the MySQL credentials used by Docker.
3. Start the services:

   ```sh
   docker compose up --build
   ```

4. Open [http://localhost:3000](http://localhost:3000). On first run, choose **Set up the practice** to create the administrator account.
5. Open phpMyAdmin at [http://localhost:8081](http://localhost:8081) if you need to inspect the database.
6. To add 60 repeat-safe synthetic UK-style patient examples after setup, run:

   ```sh
   docker compose exec -T web npm run seed:synthetic
   ```

The app creates its GP-specific tables with a `gp_` prefix in the existing database. Existing tables are not renamed or deleted.

## Roles

| Role | Access |
| --- | --- |
| Practice administrator | Patient demographics and staff account management; no clinical notes or medication details |
| Doctor | Patient demographics, clinical notes, personal issues, observations, and medication tracking |
| Nurse | Patient demographics, clinical notes, personal issues, observations, and read-only medication tracking |
| Receptionist | Patient demographics only |

Permissions are enforced on server routes as well as reflected in the interface. An administrator creates staff accounts; public staff registration is disabled.

## Medication tracking

Medication entries are records only. This demo provides no prescribing, dosage recommendations, interaction checks, or clinical decision support.

## Tests

Run the role-permission tests with:

```sh
npm test
```

For production, this prototype would need a full privacy, security, clinical-safety, audit, retention, backup, and regulatory review before any real health information could be considered.
