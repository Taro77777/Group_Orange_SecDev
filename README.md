# PracticeDesk GP Practice Demo

PracticeDesk is a fictional GP practice website. It supports staff sign-in, patient demographics, care-team notes, and medication tracking with role-based permissions.


## Run locally

1. Install Node.js and Docker Desktop.
2. Create a local environment file and set a strong local MySQL password:

   ```powershell
   Copy-Item .env.example .env
   ```

   Do not commit `.env`. The MySQL data directory is also local and ignored by Git.
3. Start the services:

   ```sh
   docker compose up --build
   ```

4. Open [http://localhost:3000](http://localhost:3000). The app creates its schema automatically. On first run, choose **Set up the practice** to create the administrator account.
5. Open phpMyAdmin at [http://localhost:8081](http://localhost:8081) if you need to inspect the database.
6. To load synthetic demonstration patients after setup, run `npm run seed:patients`.

The database schema and optional synthetic data are reproducible from the application and seed script; the live MySQL data files and account records are intentionally not stored in Git.


## Roles

| Role | Access |
| --- | --- |
| Practice administrator | Patient demographics and staff account management; no clinical notes or medication details |
| Doctor | Patient demographics, clinical notes, personal issues, observations, and medication tracking |
| Nurse | Patient demographics, clinical notes, personal issues, observations, and read-only medication tracking |
| Receptionist | Patient demographics only |

Permissions are enforced on server routes as well as reflected in the interface. An administrator creates staff accounts; public staff registration is disabled.
