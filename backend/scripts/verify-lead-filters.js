/**
 * Verifies lead list search/sort query building and (optionally) live API filters.
 * Run: node scripts/verify-lead-filters.js
 * API checks need the backend running and valid admin credentials in env or defaults.
 */
import { Lead } from '../src/models/index.js';
import {
  isValidLeadSortKey,
  resolveLeadOrderBy,
  applyLeadTableAlias,
} from '../src/utils/leadSort.js';
import { applyLeadListFilters, parseLeadListFilters } from '../src/utils/leadListFilters.js';

let passed = 0;
let failed = 0;

function assert(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`✓ ${name}`);
  } else {
    failed += 1;
    console.log(`✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

console.log('=== Lead filter query builder ===\n');

const nameSearch = Lead._buildLeadListQuery({
  q: 'john',
  fields: 'firstName,lastName,email',
  sortKey: 'newest',
});
assert('name search adds LIKE clauses', nameSearch.where.includes('l.firstName LIKE ?'));
assert('name search skips join', nameSearch.needsJoin === false);
assert('newest sort uses created_at', nameSearch.orderBy.includes('created_at DESC'));

const phoneSearch = Lead._buildLeadListQuery({
  q: '9876',
  fields: 'phone',
  sortKey: 'hot_first',
});
assert('phone search targets l.phone', phoneSearch.where.includes('l.phone LIKE ?'));

const spSearch = Lead._buildLeadListQuery({
  q: 'SP-001',
  fields: 'firstName,salesperson',
  sortKey: 'salesperson_az',
});
assert('salesperson search enables join', spSearch.needsJoin === true);
assert('salesperson search uses code', spSearch.where.includes('salesperson_code LIKE ?'));
assert('salesperson sort uses admin name', spSearch.orderBy.includes('a.name'));

const rbacEmployee = Lead._buildLeadListQuery({
  q: 'test',
  fields: 'email',
  admin: { id: 5, role: 'employee' },
});
assert('employee RBAC scopes assigned_to', rbacEmployee.where.includes('l.assigned_to = ?'));

assert('valid sort key newest', isValidLeadSortKey('newest'));
assert('invalid sort key rejected', !isValidLeadSortKey('DROP TABLE'));

const hotSql = applyLeadTableAlias(resolveLeadOrderBy({ sortKey: 'hot_first' }));
assert('hot_first aliases dispo', hotSql.includes("l.dispo = 'Hot'"));

const unassignedFilter = parseLeadListFilters({ assignment: 'unassigned' });
const unassignedQuery = applyLeadListFilters('l.removed = FALSE', [], unassignedFilter);
assert('unassigned filter uses IS NULL', unassignedQuery.where.includes('assigned_to IS NULL'));

const assignedFilter = parseLeadListFilters({ assignment: 'assigned' });
const assignedQuery = applyLeadListFilters('l.removed = FALSE', [], assignedFilter);
assert('assigned filter uses IS NOT NULL', assignedQuery.where.includes('assigned_to IS NOT NULL'));

const dispoFilter = applyLeadListFilters('l.removed = FALSE', [], parseLeadListFilters({ dispo: 'Hot' }));
assert('dispo filter', dispoFilter.where.includes('l.dispo = ?') && dispoFilter.whereParams[0] === 'Hot');

const pipelineFilter = applyLeadListFilters(
  'l.removed = FALSE',
  [],
  parseLeadListFilters({ pipeline: 'New Lead' })
);
assert('pipeline filter', pipelineFilter.where.includes('l.pipeline_stage = ?'));

const spFilter = applyLeadListFilters('l.removed = FALSE', [], parseLeadListFilters({ assignedTo: 3 }));
assert('salesperson filter', spFilter.where.includes('l.assigned_to = ?') && spFilter.whereParams[0] === 3);

const combinedLeadQuery = Lead._buildLeadListQuery({
  assignment: 'unassigned',
  dispo: 'Hot',
  sortKey: 'newest',
});
assert('combined filters in list query', combinedLeadQuery.where.includes('assigned_to IS NULL'));
assert('combined dispo in list query', combinedLeadQuery.where.includes('l.dispo = ?'));

async function verifyApi() {
  const base = process.env.API_BASE || 'http://localhost:8888/api';
  const creds = [
    { email: 'admin@Propiox.com', password: 'admin123' },
    { email: 'admin@idurarapp.com', password: 'admin123' },
  ];

  let token = null;
  for (const cred of creds) {
    try {
      const res = await fetch(`${base}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cred),
      });
      const data = await res.json();
      if (data.success && data.result?.token) {
        token = data.result.token;
        break;
      }
    } catch {
      /* try next */
    }
  }

  if (!token) {
    console.log('\n⊘ API checks skipped (login failed or server not running)\n');
    return;
  }

  console.log('\n=== Lead list API filters ===\n');

  const headers = { Authorization: `Bearer ${token}` };
  const fields = 'firstName,lastName,email,phone,salesperson';

  async function listLeads(query) {
    const res = await fetch(`${base}/lead/list${query}`, { headers });
    return res.json();
  }

  const baseline = await listLeads('?page=1&items=5&sortKey=newest');
  assert('API list newest', baseline.success === true, baseline.message);
  const baselineTotal = baseline.pagination?.count ?? 0;

  const sorted = await listLeads('?page=1&items=5&sortKey=name_az');
  assert('API sort name_az', sorted.success === true);
  if (sorted.result?.length >= 2) {
    const a = `${sorted.result[0].firstName || ''}`.toLowerCase();
    const b = `${sorted.result[1].firstName || ''}`.toLowerCase();
    assert('API name_az order', a <= b, `${a} vs ${b}`);
  }

  const invalidSort = await listLeads('?page=1&items=5&sortKey=invalid_key');
  assert('API invalid sortKey ignored', invalidSort.success === true);

  const sampleEmail =
    baseline.result?.find((row) => row.email)?.email?.split('@')[0] || 'test';
  const searched = await listLeads(
    `?page=1&items=50&sortKey=newest&q=${encodeURIComponent(sampleEmail)}&fields=${encodeURIComponent(fields)}`
  );
  assert('API search with sortKey', searched.success === true);
  if (searched.result?.length > 0 && sampleEmail.length >= 3) {
    const matches = searched.result.every((row) => {
      const blob = [
        row.firstName,
        row.lastName,
        row.email,
        row.phone,
        row.salesperson_code,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return blob.includes(sampleEmail.toLowerCase());
    });
    assert('API search results match query', matches);
  }

  const combined = await listLeads(
    `?page=1&items=10&sortKey=hot_first&q=${encodeURIComponent(sampleEmail)}&fields=${encodeURIComponent(fields)}`
  );
  assert('API search + hot_first', combined.success === true);
  assert(
    'API search preserves pagination total cap',
    (combined.pagination?.count ?? 0) <= baselineTotal
  );

  const paged = await listLeads(
    `?page=1&items=3&sortKey=newest&q=${encodeURIComponent(sampleEmail)}&fields=${encodeURIComponent(fields)}`
  );
  const paged2 = await listLeads(
    `?page=2&items=3&sortKey=newest&q=${encodeURIComponent(sampleEmail)}&fields=${encodeURIComponent(fields)}`
  );
  assert('API paginated search page 1', paged.success === true);
  assert('API paginated search page 2', paged2.success === true);
  if (paged.result?.length && paged2.result?.length) {
    assert(
      'API pages return different rows',
      paged.result[0].id !== paged2.result[0].id
    );
  }
}

await verifyApi();

console.log(`\n=== Summary: ${passed}/${passed + failed} passed ===\n`);
process.exit(failed > 0 ? 1 : 0);
