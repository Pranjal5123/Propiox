import { query } from './backend/src/config/database.js';

const BASE = 'http://localhost:8888/api';
const CREDS = [
  { email: 'admin@Propiox.com', password: 'admin123' },
  { email: 'admin@idurarapp.com', password: 'admin123' },
];

async function login() {
  for (const cred of CREDS) {
    try {
      const res = await fetch(`${BASE}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cred),
      });
      const data = await res.json();
      if (data.success && data.result?.token) {
        console.log(`✓ Login OK (${cred.email})`);
        return data.result.token;
      }
    } catch {
      /* try next */
    }
  }
  throw new Error('Login failed for all known admin credentials');
}

async function get(token, path) {
  const res = await fetch(`${BASE}/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json();
}

async function post(token, path, body) {
  const res = await fetch(`${BASE}/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function main() {
  console.log('=== API Verification ===\n');
  const results = [];

  const record = (name, ok, detail = '') => {
    results.push({ name, ok, detail });
    console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
  };

  try {
    const token = await login();

    const listEndpoints = [
      'lead/listAll',
      'project/listAll',
      'unit/listAll',
      'booking/listAll',
      'taxes/list',
      'paymentMode/list',
      'invoice/list',
      'quote/list',
      'customer/list',
    ];

    for (const ep of listEndpoints) {
      const data = await get(token, ep);
      const count = Array.isArray(data.result)
        ? data.result.length
        : data.result?.results?.length ?? 0;
      record(`GET ${ep}`, data.success === true, `count=${count}`);
    }

    const unitFilter = await get(token, 'unit/filter?filter=status&equal=available');
    record(
      'GET unit/filter (available)',
      unitFilter.success === true,
      `count=${unitFilter.result?.length ?? 0}`
    );

    // Payment mode create (was broken: created_by column)
    const pm = await post(token, 'paymentMode/create', {
      name: `Test Mode ${Date.now()}`,
      description: 'API verify',
      enabled: true,
    });
    record('POST paymentMode/create', pm.success === true, pm.message || pm.result?.name);

    // Tax create
    const tax = await post(token, 'taxes/create', {
      taxName: `Test Tax ${Date.now()}`,
      taxValue: 5,
      enabled: true,
    });
    record('POST taxes/create', tax.success === true, tax.message || tax.result?.taxName);

    // Project + unit chain
    const project = await post(token, 'project/create', {
      name: `Verify Project ${Date.now()}`,
      location: 'Test City',
      status: 'active',
    });
    record('POST project/create', project.success === true);

    if (project.success) {
      const unit = await post(token, 'unit/create', {
        project_id: project.result.id,
        unit_number: `V-${Date.now()}`,
        price: 5000000,
        status: 'available',
      });
      record('POST unit/create', unit.success === true, unit.result?.unit_number);
    }

    // DB tables exist
    const tables = await query(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME IN ('projects','units','bookings','leads','payment_modes','taxes')`
    );
    record(
      'DB core tables',
      tables.length === 6,
      tables.map((t) => t.TABLE_NAME).join(', ')
    );
  } catch (err) {
    record('Verification aborted', false, err.message);
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n=== Summary: ${results.length - failed.length}/${results.length} passed ===`);
  if (failed.length) {
    failed.forEach((f) => console.log(`  FAIL: ${f.name} — ${f.detail}`));
    process.exit(1);
  }
  process.exit(0);
}

main();
