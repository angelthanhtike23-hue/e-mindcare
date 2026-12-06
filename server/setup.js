const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const fs = require('fs');
require('dotenv').config({ path: require('path').join(__dirname, '.env') });

function sslOptions(flag) {
  if (process.env.DB_SSL_CA) {
    return {
      minVersion: 'TLSv1.2',
      ca: fs.readFileSync(process.env.DB_SSL_CA),
      rejectUnauthorized: true
    };
  }
  const enabled = String(flag || process.env.DB_SSL || '').toLowerCase();
  if (
    ['1', 'true', 'required', 'require', 'verify_identity', 'verify-ca', 'verify-full'].includes(
      enabled
    )
  ) {
    return { minVersion: 'TLSv1.2', rejectUnauthorized: false };
  }
  return undefined;
}

function parseDbUrl(value) {
  const u = new URL(value);
  const sslFlag =
    u.searchParams.get('ssl') || u.searchParams.get('ssl-mode') || u.searchParams.get('sslmode');
  return {
    host: u.hostname,
    port: u.port ? Number(u.port) : 3306,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname ? u.pathname.replace(/^\//, '') : undefined,
    ssl: sslOptions(sslFlag)
  };
}

const dbUrl = process.env.DATABASE_URL || process.env.MYSQL_URL;

let parsedUrl = null;
if (dbUrl) {
  try {
    parsedUrl = parseDbUrl(dbUrl);
  } catch (err) {
    console.error('Invalid DATABASE_URL:', err.message);
  }
}

const DB_NAME = parsedUrl?.database || process.env.DB_NAME || 'emindcare_db';

const baseConfig = parsedUrl
  ? {
      host: parsedUrl.host,
      port: parsedUrl.port,
      user: parsedUrl.user,
      password: parsedUrl.password,
      ssl: parsedUrl.ssl,
      connectTimeout: 10000,
      multipleStatements: true
    }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      ssl: sslOptions(),
      connectTimeout: 10000,
      multipleStatements: true
    };

async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [DB_NAME, table, column]
  );
  return rows.length > 0;
}

async function tableExists(conn, table) {
  const [rows] = await conn.query(
    `SELECT 1 FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?`,
    [DB_NAME, table]
  );
  return rows.length > 0;
}

async function main() {
  let conn;
  if (parsedUrl) {
    conn = await mysql.createConnection({ ...baseConfig, database: DB_NAME });
    console.log('Connected to database:', DB_NAME);
  } else {
    const root = await mysql.createConnection(baseConfig);
    await root.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await root.end();

    conn = await mysql.createConnection({ ...baseConfig, database: DB_NAME });
    console.log('Connected to database:', DB_NAME);
  }

  if (!(await tableExists(conn, 'users'))) {
    await conn.query(`
      CREATE TABLE users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        full_name VARCHAR(120) NOT NULL,
        email VARCHAR(160) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        role ENUM('patient','professional','admin') NOT NULL DEFAULT 'patient',
        status ENUM('active','suspended') NOT NULL DEFAULT 'active',
        phone VARCHAR(40) NULL,
        avatar_color VARCHAR(20) NOT NULL DEFAULT '#5b7cfa',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
  } else {
    await conn.query(
      `ALTER TABLE users MODIFY role ENUM('patient','professional','admin') NOT NULL DEFAULT 'patient'`
    );
    if (!(await columnExists(conn, 'users', 'status'))) {
      await conn.query(
        `ALTER TABLE users ADD COLUMN status ENUM('active','suspended') NOT NULL DEFAULT 'active'`
      );
    }
    if (!(await columnExists(conn, 'users', 'phone'))) {
      await conn.query(`ALTER TABLE users ADD COLUMN phone VARCHAR(40) NULL`);
    }
    if (!(await columnExists(conn, 'users', 'avatar_color'))) {
      await conn.query(
        `ALTER TABLE users ADD COLUMN avatar_color VARCHAR(20) NOT NULL DEFAULT '#5b7cfa'`
      );
    }
    if (!(await columnExists(conn, 'users', 'updated_at'))) {
      await conn.query(
        `ALTER TABLE users ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`
      );
    }
  }

  if (!(await tableExists(conn, 'appointments'))) {
    await conn.query(`
      CREATE TABLE appointments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        patient_id INT NOT NULL,
        professional_id INT NOT NULL,
        appointment_date DATE NOT NULL,
        appointment_time TIME NOT NULL,
        duration_minutes INT NOT NULL DEFAULT 50,
        notes TEXT NULL,
        professional_note TEXT NULL,
        status ENUM('pending','approved','rejected','completed','cancelled') NOT NULL DEFAULT 'pending',
        meeting_room VARCHAR(120) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (professional_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
  } else {
    await conn.query(
      `ALTER TABLE appointments MODIFY status ENUM('pending','approved','rejected','completed','cancelled') NOT NULL DEFAULT 'pending'`
    );
    for (const [col, ddl] of [
      ['duration_minutes', 'INT NOT NULL DEFAULT 50'],
      ['professional_note', 'TEXT NULL'],
      ['meeting_room', 'VARCHAR(120) NULL'],
      ['updated_at', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP']
    ]) {
      if (!(await columnExists(conn, 'appointments', col))) {
        await conn.query(`ALTER TABLE appointments ADD COLUMN ${col} ${ddl}`);
      }
    }
  }

  await conn.query(`
    CREATE TABLE IF NOT EXISTS professional_profiles (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL UNIQUE,
      specialty VARCHAR(120) NOT NULL DEFAULT 'Mental Health Professional',
      license_number VARCHAR(120) NULL,
      bio TEXT NULL,
      years_experience INT NOT NULL DEFAULT 0,
      hourly_rate DECIMAL(10,2) NULL,
      languages VARCHAR(160) NOT NULL DEFAULT 'English',
      availability TEXT NULL,
      verification_status ENUM('pending','verified','rejected') NOT NULL DEFAULT 'pending',
      verified_by INT NULL,
      verified_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await conn.query(`
    CREATE TABLE IF NOT EXISTS messages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      sender_id INT NOT NULL,
      receiver_id INT NOT NULL,
      appointment_id INT NULL,
      body TEXT NOT NULL,
      read_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await conn.query(`
    CREATE TABLE IF NOT EXISTS resources (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      category VARCHAR(80) NOT NULL DEFAULT 'Wellbeing',
      summary VARCHAR(300) NOT NULL,
      content MEDIUMTEXT NOT NULL,
      read_minutes INT NOT NULL DEFAULT 5,
      cover_color VARCHAR(20) NOT NULL DEFAULT '#5b7cfa',
      author_id INT NULL,
      published TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await conn.query(`
    CREATE TABLE IF NOT EXISTS assessments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      patient_id INT NOT NULL,
      condition_key VARCHAR(80) NOT NULL,
      condition_label VARCHAR(160) NOT NULL,
      score INT NOT NULL DEFAULT 0,
      severity ENUM('low','moderate','high') NOT NULL DEFAULT 'low',
      answers TEXT NULL,
      recommendation TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await conn.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      actor_id INT NULL,
      action VARCHAR(120) NOT NULL,
      target_type VARCHAR(60) NULL,
      target_id INT NULL,
      details VARCHAR(500) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // ---- Demo accounts -------------------------------------------------------
  const demoUsers = [
    {
      full_name: 'System Administrator',
      email: 'admin@emindcare.com',
      password: 'Admin123!',
      role: 'admin',
      avatar_color: '#7c5cff'
    },
    {
      full_name: 'Sarah Bennett',
      email: 'sarah.bennett@emindcare.com',
      password: 'Doctor123!',
      role: 'professional',
      avatar_color: '#12b886'
    },
    {
      full_name: 'James Okoro',
      email: 'james.okoro@emindcare.com',
      password: 'Doctor123!',
      role: 'professional',
      avatar_color: '#f59f00'
    },
    {
      full_name: 'Mei Lin',
      email: 'mei.lin@emindcare.com',
      password: 'Doctor123!',
      role: 'professional',
      avatar_color: '#e64980'
    },
    {
      full_name: 'Amara Chen',
      email: 'patient@emindcare.com',
      password: 'Patient123!',
      role: 'patient',
      avatar_color: '#4c6ef5'
    }
  ];

  const colors = ['#5b7cfa', '#12b886', '#f59f00', '#e64980', '#7c5cff'];
  for (const u of demoUsers) {
    const [exists] = await conn.query('SELECT id FROM users WHERE email = ?', [u.email]);
    if (exists.length === 0) {
      const hash = await bcrypt.hash(u.password, 10);
      await conn.query(
        `INSERT INTO users (full_name, email, password, role, avatar_color)
         VALUES (?, ?, ?, ?, ?)`,
        [u.full_name, u.email, hash, u.role, u.avatar_color]
      );
    }
  }

  // Profiles for every professional that does not have one yet
  const [pros] = await conn.query(
    `SELECT u.id, u.full_name FROM users u
     LEFT JOIN professional_profiles p ON p.user_id = u.id
     WHERE u.role = 'professional' AND p.id IS NULL`
  );
  const specialtySeed = {
    'sarah.bennett@emindcare.com': {
      specialty: 'Clinical Psychologist',
      license: 'PSY-48291',
      bio: 'Clinical psychologist with a focus on anxiety, trauma and evidence-based CBT. I offer a warm, structured space where we build practical coping skills together.',
      years: 9,
      rate: 75,
      languages: 'English, French'
    },
    'james.okoro@emindcare.com': {
      specialty: 'Consultant Psychiatrist',
      license: 'MED-77213',
      bio: 'Psychiatrist supporting adults with depression, bipolar disorder and sleep difficulties. I combine medication review with collaborative care planning.',
      years: 12,
      rate: 110,
      languages: 'English, Igbo'
    },
    'mei.lin@emindcare.com': {
      specialty: 'Licensed Mental Health Counsellor',
      license: 'LPC-30917',
      bio: 'Counsellor specialising in stress, burnout and life transitions. My approach is person-centred and grounded in mindful self-compassion.',
      years: 6,
      rate: 60,
      languages: 'English, Mandarin'
    }
  };

  const availability = JSON.stringify([
    { day: 'Monday', slots: ['09:00', '10:00', '11:00', '14:00', '15:00'] },
    { day: 'Tuesday', slots: ['09:00', '10:00', '11:00'] },
    { day: 'Wednesday', slots: ['13:00', '14:00', '15:00', '16:00'] },
    { day: 'Thursday', slots: ['09:00', '10:00', '14:00'] },
    { day: 'Friday', slots: ['09:00', '11:00', '13:00'] }
  ]);

  for (const pro of pros) {
    const [rows] = await conn.query('SELECT email FROM users WHERE id = ?', [pro.id]);
    const email = rows[0]?.email;
    const seed = specialtySeed[email] || {};
    const color = colors[pro.id % colors.length];
    await conn.query(
      `INSERT INTO professional_profiles
        (user_id, specialty, license_number, bio, years_experience, hourly_rate, languages, availability, verification_status, verified_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        pro.id,
        seed.specialty || 'Mental Health Professional',
        seed.license || `LIC-${10000 + pro.id}`,
        seed.bio || 'Licensed mental health professional supporting patients through the eMindCare platform.',
        seed.years || 4,
        seed.rate || 65,
        seed.languages || 'English',
        availability,
        email?.endsWith('@emindcare.com') ? 'verified' : 'pending'
      ]
    );
    await conn.query('UPDATE users SET avatar_color = ? WHERE id = ?', [color, pro.id]);
  }

  // Demo patient profile details
  await conn.query(
    `UPDATE users SET phone = '+1 555 0142' WHERE email = 'patient@emindcare.com' AND phone IS NULL`
  );

  const [resourceCount] = await conn.query('SELECT COUNT(*) AS n FROM resources');
  if (resourceCount[0].n === 0) {
    const [adminRows] = await conn.query(
      `SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1`
    );
    const authorId = adminRows[0]?.id || null;
    const resources = [
      {
        title: 'Understanding Anxiety: A Practical First Step',
        category: 'Anxiety',
        summary: 'What anxiety does to the body, why it happens, and three grounding techniques you can try today.',
        read: 6,
        color: '#5b7cfa',
        content:
          'Anxiety is a normal response that becomes difficult when the alarm stays switched on. You might notice a racing heart, shallow breathing, tense shoulders or a mind that will not slow down.\n\nWhat helps:\n1. Name it. Simply saying "this is anxiety" reduces the sense of threat.\n2. Breathe out longer than you breathe in. Try four seconds in, six seconds out for two minutes.\n3. Use the 5-4-3-2-1 grounding exercise: notice five things you can see, four you can touch, three you can hear, two you can smell and one you can taste.\n\nIf worry is interfering with sleep, work or relationships for more than two weeks, consider speaking with a licensed professional. You do not have to manage alone.'
      },
      {
        title: 'Sleep and Mood: Rebuilding a Healthy Routine',
        category: 'Wellbeing',
        summary: 'Small, consistent changes to your sleep routine can meaningfully improve mood and energy.',
        read: 5,
        color: '#7c5cff',
        content:
          'Sleep and mental health are closely linked. Poor sleep can intensify low mood and anxiety, and low mood can make sleep harder.\n\nStart with consistency: aim for the same wake-up time every day, including weekends. Keep the hour before bed calm and dim. Reduce caffeine after mid-afternoon and keep screens out of the last part of the evening where possible.\n\nIf you cannot sleep, get up and do something quiet in low light rather than staying in bed frustrated. Return when you feel sleepy. Persistent insomnia is treatable, so speak to a professional if it lasts more than a few weeks.'
      },
      {
        title: 'Talking About How You Feel',
        category: 'Support',
        summary: 'A simple framework for starting a difficult conversation with someone you trust.',
        read: 4,
        color: '#12b886',
        content:
          'It can be hard to know where to begin. Try this structure:\n\n- What I have noticed: "I have been feeling flat and tired for a while."\n- What I need: "I am not looking for you to fix it, I would like you to listen."\n- What would help: "Could we check in once a week?"\n\nYou are allowed to ask for support without having a full explanation ready. It is also okay to speak with a professional if talking to friends or family does not feel possible right now.'
      },
      {
        title: 'Recognising Burnout Before It Breaks You',
        category: 'Work & Stress',
        summary: 'Burnout is more than tiredness. Learn the early signals and how to respond.',
        read: 7,
        color: '#f59f00',
        content:
          'Burnout develops slowly. Early signs include dreading tasks you used to manage, feeling detached from people, and a sense that your effort no longer matters.\n\nProtective steps:\n- Protect recovery time as seriously as work time.\n- Reduce the number of "always on" commitments you carry.\n- Speak with a manager or supervisor about workload before crisis point.\n- Reconnect with one activity that is not tied to productivity.\n\nBurnout is an occupational and personal health issue, not a personal failing. Professional support can help you rebuild capacity without returning straight to the same pattern.'
      },
      {
        title: 'Supporting a Friend Through a Difficult Time',
        category: 'Support',
        summary: 'Practical ways to offer support without taking over or burning out yourself.',
        read: 5,
        color: '#4c6ef5',
        content:
          'Listen more than you advise. Ask open questions such as "How have you been feeling lately?" and reflect back what you hear. Avoid minimising phrases like "at least...".\n\nAsk directly about safety if you are worried. Asking about suicide does not plant the idea; it can open a door. If there is immediate risk, stay with the person and contact local emergency services.\n\nRemember that you are not their therapist. Encourage professional support and look after your own limits so you can remain a reliable presence.'
      },
      {
        title: 'Mindful Moments for Busy Days',
        category: 'Wellbeing',
        summary: 'Short mindfulness practices that fit into a commute, queue or tea break.',
        read: 3,
        color: '#e64980',
        content:
          'Mindfulness does not require an hour of silence. Try one minute of attention on the breath while waiting for the kettle, or a three-step check-in: What am I noticing in my body? What am I feeling? What do I need right now?\n\nThe goal is not to empty your mind. It is to notice where your attention has gone and gently return it. Short and frequent practice is more useful than one long session you dread.'
      },
      {
        title: 'When to Seek Urgent Help',
        category: 'Crisis',
        summary: 'Signs that need immediate support, and how to get it safely.',
        read: 4,
        color: '#fa5252',
        content:
          'Seek urgent help if you or someone else is at immediate risk of harm, has taken an overdose, is experiencing severe agitation or is unable to stay safe.\n\nIn an emergency, contact your local emergency number. If you are in the UK you can call 111 for urgent medical advice or Samaritans on 116 123. In the US you can call or text 988.\n\neMindCare is not an emergency service. If you are unsure, err on the side of contacting emergency or crisis services. You deserve immediate support.'
      },
      {
        title: 'Understanding Depression Beyond Sadness',
        category: 'Depression',
        summary: 'Depression can look like numbness, exhaustion and withdrawal. Help is available.',
        read: 6,
        color: '#7048e8',
        content:
          'Depression is not simply feeling sad. It can show up as loss of interest, changes in appetite, difficulty concentrating, irritability and a persistent sense of heaviness.\n\nBehavioural activation is one evidence-based approach: choose one very small activity that matters to you and schedule it, even when motivation is low. Action often comes before motivation, not after it.\n\nIf these symptoms persist for two weeks or more, or you have thoughts of self-harm, contact a professional promptly. Effective treatments exist and recovery is possible.'
      }
    ];
    for (const r of resources) {
      await conn.query(
        `INSERT INTO resources (title, category, summary, content, read_minutes, cover_color, author_id, published)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [r.title, r.category, r.summary, r.content, r.read, r.color, authorId]
      );
    }
  }

  // A sample appointment for the demo patient, if none exists
  const [demoPatient] = await conn.query(
    `SELECT id FROM users WHERE email = 'patient@emindcare.com'`
  );
  const [demoPro] = await conn.query(
    `SELECT id FROM users WHERE email = 'sarah.bennett@emindcare.com'`
  );
  if (demoPatient[0] && demoPro[0]) {
    const [existing] = await conn.query(
      'SELECT id FROM appointments WHERE patient_id = ?',
      [demoPatient[0].id]
    );
    if (existing.length === 0) {
      const date = new Date();
      date.setDate(date.getDate() + 3);
      const ymd = date.toISOString().slice(0, 10);
      await conn.query(
        `INSERT INTO appointments
          (patient_id, professional_id, appointment_date, appointment_time, duration_minutes, notes, status, meeting_room)
         VALUES (?, ?, ?, '10:00:00', 50, 'First check-in about managing work-related anxiety.', 'approved', ?)`,
        [demoPatient[0].id, demoPro[0].id, ymd, 'emc-demo-room-001']
      );
    }
  }

  console.log('Schema ready and demo data seeded.');
  console.log('   Admin        admin@emindcare.com        / Admin123!');
  console.log('   Professional sarah.bennett@emindcare.com / Doctor123!');
  console.log('   Patient      patient@emindcare.com      / Patient123!');
  await conn.end();
}

main().catch((err) => {
  console.error('Setup failed:', err);
  process.exit(1);
});
