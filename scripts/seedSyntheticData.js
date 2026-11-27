require("dotenv").config();

const mysql = require("mysql2/promise");

const firstNames = [
  "Amelia", "Oliver", "Aisha", "George", "Freya", "Muhammad", "Isla", "Arthur",
  "Priya", "Noah", "Sophie", "Leo", "Fatima", "Oscar", "Grace", "Harry",
  "Maya", "Jack", "Evie", "Theodore", "Zara", "Alfie", "Imogen", "Ethan",
  "Niamh", "Lucas", "Ruby", "Finley", "Ibrahim", "Florence", "Hannah", "Theo",
  "Anaya", "William", "Erin", "Archie", "Mariam", "Freddie", "Lola", "Jacob",
  "Ellie", "Reuben", "Sana", "Edward", "Chloe", "Hugo", "Amir", "Evelyn",
  "Callum", "Mila", "Rory", "Layla", "Benjamin", "Megan", "Idris", "Ella",
  "Rayan", "Poppy", "Alistair", "Sara",
];

const lastNames = [
  "Smith", "Jones", "Taylor", "Brown", "Williams", "Wilson", "Johnson", "Davies",
  "Robinson", "Wright", "Thompson", "Evans", "Walker", "White", "Roberts", "Green",
  "Hall", "Thomas", "Clarke", "Jackson", "Wood", "Lewis", "Mason", "Hill",
  "Adams", "Baker", "Khan", "Hughes", "Edwards", "Morgan", "Patel", "Cooper",
  "Ward", "Morris", "Cox", "Reed", "Bailey", "Bell", "Murphy", "Chapman",
  "Richardson", "Foster", "Gray", "Kelly", "Watson", "Bennett", "Young", "King",
  "Shah", "Ahmed", "Price", "Barker", "Cook", "Collins", "Stewart", "Murray",
  "Phillips", "Harrison", "Grant", "Parker",
];

const streets = [
  "Roehampton Lane", "Putney Heath Lane", "Upper Richmond Road",
  "High Street", "Church Road", "King Street", "Queen's Ride",
  "Barnes High Street", "Richmond Road", "Southfield Road",
];

const towns = [
  "Roehampton, London", "Putney, London", "Barnes, London",
  "Richmond, London", "Wimbledon, London", "Kingston upon Thames",
  "Ham, Richmond", "Mortlake, London", "Earlsfield, London",
  "Southfields, London",
];

const postcodes = [
  "SW15 1AA", "SW15 2AB", "SW13 9PP", "TW10 6QF", "SW19 1NE",
  "KT2 5AU", "TW10 7PQ", "SW14 8BJ", "SW18 3AB", "SW18 5LX",
];

const histories = [
  "seasonal hay fever",
  "asthma noted in this synthetic example",
  "migraine history recorded for demonstration",
  "eczema history recorded for demonstration",
  "raised blood pressure noted in this synthetic example",
  "type 2 diabetes noted in this synthetic example",
  "osteoarthritis history recorded for demonstration",
  "no ongoing condition listed in this demo record",
  "recurrent back pain noted in this synthetic example",
  "underactive thyroid noted for demonstration",
];

const personalIssues = [
  "reports that shift work has affected sleep recently",
  "would like to discuss stress related to work",
  "mentions feeling isolated after moving to the area",
  "is balancing caring responsibilities with work",
  "has questions about maintaining a healthy routine",
  "would like to talk about low mood at a future appointment",
  "reports difficulty attending appointments during working hours",
  "has recently experienced a bereavement and requested a follow-up conversation",
  "is concerned about managing several appointments",
  "would like support discussing a change in family circumstances",
];

const medicationExamples = [
  { name: "Salbutamol inhaler", dose: "100 micrograms per actuation", schedule: "As recorded in demo chart" },
  { name: "Amlodipine", dose: "5 mg", schedule: "Once daily (synthetic record)" },
  { name: "Atorvastatin", dose: "20 mg", schedule: "Once daily (synthetic record)" },
  { name: "Metformin", dose: "500 mg", schedule: "Twice daily (synthetic record)" },
  { name: "Cetirizine", dose: "10 mg", schedule: "Once daily (synthetic record)" },
  { name: "Omeprazole", dose: "20 mg", schedule: "Once daily (synthetic record)" },
  { name: "Levothyroxine", dose: "50 micrograms", schedule: "Once daily (synthetic record)" },
  { name: "Ramipril", dose: "2.5 mg", schedule: "Once daily (synthetic record)" },
  { name: "Sertraline", dose: "50 mg", schedule: "Once daily (synthetic record)" },
  { name: "Ibuprofen", dose: "200 mg", schedule: "Recorded as needed (synthetic record)" },
];

const medicationDisclaimer =
  "Synthetic training data only. This is not a prescription or clinical advice.";

async function seedSyntheticPatients() {
  const connection = await mysql.createConnection({
    host: process.env.DB_CONTAINER,
    port: Number(process.env.DB_PORT),
    user: process.env.MYSQL_ROOT_USER,
    password: process.env.MYSQL_ROOT_PASSWORD,
    database: process.env.MYSQL_DATABASE,
  });

  let addedPatients = 0;
  let addedClinicalEntries = 0;
  let addedMedications = 0;

  try {
    await connection.beginTransaction();
    const [staff] = await connection.query(
      `SELECT id FROM gp_staff
       WHERE is_active = TRUE
       ORDER BY CASE WHEN role = 'Doctor' THEN 0 ELSE 1 END, id
       LIMIT 1`,
    );
    if (!staff.length) {
      throw new Error("Create an active staff account before importing demo data.");
    }

    const creatorId = staff[0].id;
    for (let index = 0; index < 60; index += 1) {
      const sequence = String(index + 1).padStart(3, "0");
      const email = `patient.${sequence}@example.test`;
      const [existing] = await connection.execute(
        "SELECT id FROM gp_patients WHERE email = ? LIMIT 1",
        [email],
      );
      if (existing.length) {
        const patient = createPatient(index, email);
        await connection.execute(
          `UPDATE gp_patients
           SET first_name = ?, last_name = ?, preferred_name = ?, date_of_birth = ?,
               phone = ?, address = ?, emergency_contact_name = ?, emergency_contact_phone = ?
           WHERE id = ?`,
          [
            patient.firstName,
            patient.lastName,
            patient.preferredName,
            patient.dateOfBirth,
            patient.phone,
            patient.address,
            patient.emergencyContactName,
            patient.emergencyContactPhone,
            existing[0].id,
          ],
        );
        continue;
      }

      const patient = createPatient(index, email);
      const [result] = await connection.execute(
        `INSERT INTO gp_patients
          (first_name, last_name, preferred_name, date_of_birth, phone, email,
           address, emergency_contact_name, emergency_contact_phone, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          patient.firstName,
          patient.lastName,
          patient.preferredName,
          patient.dateOfBirth,
          patient.phone,
          patient.email,
          patient.address,
          patient.emergencyContactName,
          patient.emergencyContactPhone,
          creatorId,
        ],
      );
      const patientId = result.insertId;
      addedPatients += 1;

      const clinicalRows = [
        [
          "history",
          `Synthetic training history: ${histories[index % histories.length]}.`,
        ],
        [
          "personal_issue",
          `Synthetic training note: patient ${personalIssues[index % personalIssues.length]}.`,
        ],
      ];
      if (index % 2 === 0) {
        clinicalRows.push([
          "observation",
          "Synthetic training observation: follow-up discussion requested; no clinical advice recorded.",
        ]);
      }

      for (const [entryType, content] of clinicalRows) {
        await connection.execute(
          `INSERT INTO gp_clinical_entries
            (patient_id, entry_type, content, created_by)
           VALUES (?, ?, ?, ?)`,
          [patientId, entryType, content, creatorId],
        );
        addedClinicalEntries += 1;
      }

      if (index % 3 !== 0) {
        const medication = medicationExamples[index % medicationExamples.length];
        const status = index % 7 === 0 ? "stopped" : "active";
        await connection.execute(
          `INSERT INTO gp_medications
            (patient_id, name, dose, schedule, status, tracking_note, recorded_by)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            patientId,
            medication.name,
            medication.dose,
            medication.schedule,
            status,
            medicationDisclaimer,
            creatorId,
          ],
        );
        addedMedications += 1;
      }
    }

    await connection.commit();
    console.log(
      JSON.stringify({
        addedPatients,
        addedClinicalEntries,
        addedMedications,
        skippedExistingPatients: 60 - addedPatients,
        note: "Synthetic UK-style training data only.",
      }),
    );
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

function createPatient(index, email) {
  const sequence = String(index + 1).padStart(3, "0");
  const month = ((index * 5) % 12) + 1;
  const day = ((index * 11) % 28) + 1;
  const age = 18 + ((index * 7) % 68);
  const today = new Date();
  let year = today.getUTCFullYear() - age;
  if (
    month > today.getUTCMonth() + 1 ||
    (month === today.getUTCMonth() + 1 && day > today.getUTCDate())
  ) {
    year -= 1;
  }

  const preferredName = index % 4 === 0 ? firstNames[(index + 7) % firstNames.length] : null;
  const emergencyContactIndex = (index + 19) % firstNames.length;
  return {
    firstName: firstNames[index],
    lastName: lastNames[(index * 7) % lastNames.length],
    preferredName,
    dateOfBirth: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    phone: `07700 900${String(index + 1).padStart(3, "0").slice(-3)}`,
    email,
    address: `${index + 1} ${streets[index % streets.length]}, ${towns[index % towns.length]}, ${postcodes[index % postcodes.length]}`,
    emergencyContactName: `${firstNames[emergencyContactIndex]} ${lastNames[(index * 7) % lastNames.length]}`,
    emergencyContactPhone: `07700 900${String(index + 201).padStart(3, "0").slice(-3)}`,
  };
}

seedSyntheticPatients().catch((error) => {
  console.error("Synthetic data import failed:", error.message);
  process.exitCode = 1;
});
