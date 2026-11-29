# PracticeDesk GP Practice Demo

PracticeDesk is a fictional GP practice website. It supports staff sign-in, patient demographics, care-team notes, and medication tracking with role-based permissions.


## Run locally

1. Install Node.js and Docker Desktop.
2. Ensure the project `.env` points to the existing `RoeStack` database and contains the MySQL credentials used by Docker.
3. Start the services:

   ```sh
   docker compose up --build
   ```

4. Open [http://localhost:3000](http://localhost:3000). On first run, choose **Set up the practice** to create the administrator account.
5. Open phpMyAdmin at [http://localhost:8081](http://localhost:8081) if you need to inspect the database.

The app creates its GP-specific tables with a `gp_` prefix in the existing database.

## Roles

| Role | Access |
| --- | --- |
| Practice administrator | Patient demographics and staff account management; no clinical notes or medication details |
| Doctor | Patient demographics, clinical notes, personal issues, observations, and medication tracking |
| Nurse | Patient demographics, clinical notes, personal issues, observations, and read-only medication tracking |
| Receptionist | Patient demographics only |

Permissions are enforced on server routes as well as reflected in the interface. An administrator creates staff accounts; public staff registration is disabled.
