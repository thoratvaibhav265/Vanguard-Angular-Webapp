import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createMock } from '../mock/server.mjs';

for (const scenario of [
  {
    title: 'Employment Income', incomes: '/employment-incomes', read: '/income-and-taxes',
    seededId: 'salary-1', seededDate: '2025-01-15', otherResource: '/other-incomes'
  },
  {
    title: 'Other Income', incomes: '/other-incomes', read: '/other-incomes',
    seededId: 'other-1', seededDate: '2025-03-01', otherResource: '/employment-incomes'
  },
  {
    title: 'Social Security Income', incomes: '/social-security-incomes', read: '/social-security-incomes',
    seededId: 'benefit-1', seededDate: '2025-04-01', otherResource: '/other-incomes',
    hasBenefits: true
  }
]) {
  test(scenario.title + ' through NestJS and the mock REST service', t => checkIncomeResource(t, scenario));
}

async function checkIncomeResource(t, { incomes, read, seededId, seededDate, otherResource, hasBenefits }) {
  const mock = createMock();
  mock.listen(0, '127.0.0.1');
  await once(mock, 'listening');
  t.after(() => {
    mock.closeAllConnections();
    mock.close();
  });
  process.env.MOCK_DOWNSTREAM_PORT = String(mock.address().port);
  delete process.env.SPRING_BOOT_BASE_URL;
  const { createApp } = await import('../dist/bff/main.js');
  const app = await createApp();
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());

  const root = (await app.getUrl()) + '/api/v1/households/demo-household';
  const request = (path, method = 'GET', body, actor = 'investor') => fetch(root + path, {
    method, headers: { 'X-Demo-Actor': actor, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const workspaceResponse = await request(read);
  assert.equal(workspaceResponse.status, 200);
  const workspace = await workspaceResponse.json();
  assert.match(workspace.businessDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(workspace.groups.map(group => [group.role, group.canAdd]), [['Investor', true], ['Spouse', false]]);
  assert.equal((await request(read, 'GET', undefined, 'unknown')).status, 401);
  assert.equal((await request('/unsupported-incomes', 'POST', {
    amount: '50', dateAdded: workspace.businessDate
  })).status, 404);
  const benefitDates = hasBenefits ? { benefitStartDate: workspace.businessDate, benefitEndDate: '2040-01-01' } : undefined;
  const period = benefitDates ?? { startDate: workspace.businessDate, endDate: '2040-01-01' };
  const validEntry = { amount: '50', dateAdded: workspace.businessDate, ...period };
  const unknownCreateOwner = await request(incomes, 'POST', { ...validEntry, ownerId: 'outside-household' });
  assert.equal(unknownCreateOwner.status, 400);
  assert.ok((await unknownCreateOwner.json()).fields.ownerId);
  for (const actor of ['investor', 'spouse']) {
    const selectedOwner = actor === 'investor' ? 'spouse' : 'investor';
    const delegated = await request(incomes, 'POST', { ...validEntry, ownerId: selectedOwner }, actor);
    assert.equal(delegated.status, 201);
    const saved = await delegated.json();
    assert.equal(saved.ownerId, selectedOwner);
    const path = incomes + '/' + saved.id;
    assert.equal((await request(path, 'DELETE', undefined, actor)).status, 403);
    assert.equal((await request(path, 'DELETE', undefined, selectedOwner)).status, 204);
  }
  const employment = incomes === '/employment-incomes';
  const employerName = 'Northstar Works';
  const invalidEmployer = await request(incomes, 'POST', {
    ...validEntry, employerName: employment ? 42 : employerName
  });
  assert.equal(invalidEmployer.status, 400);
  const startField = hasBenefits ? 'benefitStartDate' : 'startDate';
  const pastStart = await request(incomes, 'POST', { ...validEntry, [startField]: '2000-01-01' });
  assert.equal(pastStart.status, 400);
  assert.ok((await pastStart.json()).fields[startField]);

  if (benefitDates) {
    const missingDates = await request(incomes, 'POST', { amount: '50', dateAdded: workspace.businessDate });
    assert.equal(missingDates.status, 400);
    const { fields } = await missingDates.json();
    assert.ok(fields.benefitStartDate);
    assert.ok(fields.benefitEndDate);
    const invalidDate = await request(incomes, 'POST', { ...validEntry, benefitStartDate: '2025-02-30' });
    assert.equal(invalidDate.status, 400);
    assert.ok((await invalidDate.json()).fields.benefitStartDate);
    const reversed = await request(incomes, 'POST', { ...validEntry, benefitEndDate: '2019-01-01' });
    assert.equal(reversed.status, 400);
    assert.ok((await reversed.json()).fields.benefitEndDate);
  } else {
    assert.equal((await request(incomes, 'POST', { ...validEntry, benefitStartDate: '2020-01-01' })).status, 400);
    const startDate = workspace.businessDate;
    const endDate = '2040-01-01';
    const missingEnd = await request(incomes, 'POST', { ...validEntry, startDate, endDate: '' });
    assert.equal(missingEnd.status, 400);
    assert.ok((await missingEnd.json()).fields.endDate);
    const created = await request(incomes, 'POST', { ...validEntry, startDate, endDate });
    assert.equal(created.status, 201);
    const entry = await created.json();
    assert.equal(entry.startDate, startDate);
    assert.equal(entry.endDate, endDate);
    const entryPath = incomes + '/' + entry.id;
    const reversed = await request(entryPath, 'PATCH', { endDate: '2019-12-31' });
    assert.equal(reversed.status, 400);
    assert.ok((await reversed.json()).fields.endDate);
    const sameDay = await request(entryPath, 'PATCH', { endDate: startDate });
    assert.equal(sameDay.status, 400);
    assert.ok((await sameDay.json()).fields.endDate);
    assert.equal((await request(entryPath, 'DELETE')).status, 204);
  }

  for (const amount of ['0', '-50']) {
    const response = await request(incomes, 'POST', { ...validEntry, amount });
    assert.equal(response.status, 400);
    assert.ok((await response.json()).fields.amount);
  }
  const past = await request(incomes, 'POST', { ...validEntry, dateAdded: '2000-01-01' });
  assert.equal(past.status, 400);
  assert.ok((await past.json()).fields.dateAdded);

  for (const actor of ['investor', 'spouse']) {
    const created = [];
    for (const amount of ['1250.75', '9999999999999999999999.01']) {
      const response = await request(incomes, 'POST', {
        ...validEntry, amount, ...(employment ? { employerName: '  ' + employerName + '  ' } : {})
      }, actor);
      assert.equal(response.status, 201);
      const entry = await response.json();
      assert.equal(entry.ownerId, actor);
      assert.equal(entry.amount, amount);
      assert.equal(entry.employerName, employment ? employerName : undefined);
      assert.equal(entry.benefitStartDate, benefitDates?.benefitStartDate);
      assert.equal(entry.benefitEndDate, benefitDates?.benefitEndDate);
      created.push(entry);
    }
    const entryPath = incomes + '/' + created[0].id;
    const wrongCategory = otherResource + '/' + created[0].id;
    assert.equal((await request(wrongCategory, 'PATCH', { amount: '1' }, actor)).status, 404);
    assert.equal((await request(wrongCategory, 'DELETE', undefined, actor)).status, 404);
    const other = actor === 'investor' ? 'spouse' : 'investor';
    const partnerWorkspace = await (await request(read, 'GET', undefined, other)).json();
    const partnerView = partnerWorkspace.groups.find(group => group.ownerId === actor);
    assert.equal(partnerView.canAdd, false);
    assert.equal(partnerView.entries.find(entry => entry.id === created[0].id).canEdit, true);
    const partnerEdit = await request(entryPath, 'PATCH', {
      amount: '1', ...(employment ? { employerName: 'New Employer' } : {})
    }, other);
    assert.equal(partnerEdit.status, 200);
    const partnerEdited = await partnerEdit.json();
    assert.equal(partnerEdited.ownerId, actor);
    assert.equal(partnerEdited.amount, '1');
    assert.equal((await request(entryPath, 'DELETE', undefined, other)).status, 403);
    const pastStartEdit = await request(entryPath, 'PATCH', { [startField]: '2000-01-01' }, actor);
    assert.equal(pastStartEdit.status, 400);
    assert.ok((await pastStartEdit.json()).fields[startField]);
    const edited = await request(entryPath, 'PATCH', { amount: '42.25' }, actor);
    assert.equal(edited.status, 200);
    assert.equal((await edited.json()).amount, '42.25');
    if (benefitDates) {
      const reversed = await request(entryPath, 'PATCH', { benefitStartDate: '2040-01-02' }, actor);
      assert.equal(reversed.status, 400);
      assert.ok((await reversed.json()).fields.benefitEndDate);
      const sameDay = await request(entryPath, 'PATCH', { benefitEndDate: benefitDates.benefitStartDate }, actor);
      assert.equal(sameDay.status, 400);
      assert.ok((await sameDay.json()).fields.benefitEndDate);
    }
    const refreshed = await (await request(read, 'GET', undefined, actor)).json();
    const owner = refreshed.groups.find(group => group.ownerId === actor);
    assert.equal(owner.entries.length, 3);
    const current = owner.entries.find(entry => entry.id === created[0].id);
    assert.equal(current?.amount, '42.25');
    assert.equal(current?.employerName, employment ? 'New Employer' : undefined);
    assert.equal(current?.benefitStartDate, benefitDates?.benefitStartDate);
    assert.equal(current?.benefitEndDate, benefitDates?.benefitEndDate);
    const tomorrow = new Date(Date.parse(workspace.businessDate) + 86_400_000).toISOString().slice(0, 10);
    const futureStart = await request(entryPath, 'PATCH', { [startField]: tomorrow }, actor);
    assert.equal(futureStart.status, 200);
    assert.equal((await futureStart.json())[startField], tomorrow);
    const unknownOwner = await request(entryPath, 'PATCH', { ownerId: 'outside-household' }, actor);
    assert.equal(unknownOwner.status, 400);
    assert.ok((await unknownOwner.json()).fields.ownerId);
    const transferred = await request(entryPath, 'PATCH', { ownerId: other }, actor);
    assert.equal(transferred.status, 200);
    const transferredEntry = await transferred.json();
    assert.equal(transferredEntry.ownerId, other);
    assert.equal(transferredEntry.id, created[0].id);
    const transferredWorkspace = await (await request(read, 'GET', undefined, other)).json();
    assert.equal(transferredWorkspace.groups.find(group =>
      group.entries.some(entry => entry.id === transferredEntry.id)).ownerId, other);
    assert.equal((await request(entryPath, 'DELETE', undefined, actor)).status, 403);
    assert.equal((await request(entryPath, 'DELETE', undefined, other)).status, 204);
    assert.equal((await request(entryPath, 'DELETE', undefined, actor)).status, 404);
  }

  const olderPath = incomes + '/' + seededId;
  if (!benefitDates) {
    const missingDates = await request(olderPath, 'PATCH', { amount: '81000' });
    assert.equal(missingDates.status, 400);
    const { fields } = await missingDates.json();
    assert.ok(fields.startDate);
    assert.ok(fields.endDate);
  }
  const older = await request(olderPath, 'PATCH', { amount: '81000', ...period });
  assert.equal(older.status, 200);
  assert.equal((await older.json()).dateAdded, seededDate);
  const changedPast = await request(olderPath, 'PATCH', { dateAdded: '2000-02-02' });
  assert.equal(changedPast.status, 400);
  assert.ok((await changedPast.json()).fields.dateAdded);

  mock.closeAllConnections();
  await new Promise(resolve => mock.close(resolve));
  const unavailable = await request(read);
  assert.equal(unavailable.status, 502);
}
