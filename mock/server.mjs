import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function createMock({ timeZone = process.env.BUSINESS_TIME_ZONE || 'Asia/Kolkata', initialEntries } = {}) {
  const members = [
    { id: 'investor', name: 'Alex Morgan', role: 'Investor' },
    { id: 'spouse', name: 'Jordan Morgan', role: 'Spouse' }
  ];
  const dateFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  });
  const employment = new Map([
    ['salary-1', { id: 'salary-1', ownerId: 'investor', amount: '96000', dateAdded: '2025-01-15' }],
    ['salary-2', { id: 'salary-2', ownerId: 'spouse', amount: '72500', dateAdded: '2025-02-01' }]
  ]);
  const other = new Map([
    ['other-1', { id: 'other-1', ownerId: 'investor', amount: '1800', dateAdded: '2025-03-01' }],
    ['other-2', { id: 'other-2', ownerId: 'spouse', amount: '950', dateAdded: '2025-03-15' }]
  ]);
  const socialSecurity = new Map([
    ['benefit-1', { id: 'benefit-1', ownerId: 'investor', amount: '1500', dateAdded: '2025-04-01',
      benefitStartDate: '2025-05-01', benefitEndDate: '2045-05-01' }],
    ['benefit-2', { id: 'benefit-2', ownerId: 'spouse', amount: '1200', dateAdded: '2025-04-15',
      benefitStartDate: '2025-06-01', benefitEndDate: '2045-06-01' }]
  ]);
  const collections = new Map([
    ['employment-incomes', employment], ['other-incomes', other], ['social-security-incomes', socialSecurity]
  ]);
  if (initialEntries) {
    for (const [resource, collection] of collections) {
      collection.clear();
      for (const entry of initialEntries[resource]) collection.set(entry.id, { ...entry });
    }
  }

  return createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    const match = /^\/api\/v1\/households\/demo-household\/([\w-]+)(?:\/([\w-]+))?$/.exec(req.url);
    const entries = collections.get(match?.[1]);
    if (!entries) return send(404, { message: 'Household or route not found.' });
    const actorId = req.headers['x-actor-id'];
    if (!members.some(member => member.id === actorId)) return send(401, { message: 'Select a demo profile.' });
    const id = match[2];
    if (req.method === 'GET' && !id) return send(200, { actorId, members, entries: [...entries.values()] });
    const creating = req.method === 'POST' && !id;
    const editing = req.method === 'PATCH' && id;
    const deleting = req.method === 'DELETE' && id;
    if (!creating && !editing && !deleting) return send(405, { message: 'Method not allowed.' });

    let body = {};
    if (!deleting) {
      try {
        let raw = '';
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 102400) return send(413, { message: 'Request is too large.' });
        }
        body = JSON.parse(raw);
      } catch {
        return send(400, { message: 'Expected a JSON object.' });
      }
    }

    const entry = entries.get(id);
    if (id && !entry) return send(404, { message: 'Income entry not found.' });
    if (deleting) {
      if (entry.ownerId !== actorId) return send(403, { message: 'You can only delete your own income.' });
      entries.delete(id);
      return send(204);
    }

    const hasBenefits = entries === socialSecurity;
    const [startField, endField] = hasBenefits ? ['benefitStartDate', 'benefitEndDate'] : ['startDate', 'endDate'];
    const allowedFields = ['amount', 'dateAdded', 'ownerId', startField, endField];
    if (entries === employment) allowedFields.push('employerName');
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        !Object.keys(body).length || Object.keys(body).some(key => !allowedFields.includes(key))) {
      return send(400, { message: 'Provide supported income fields.' });
    }
    const fields = {};
    const amount = Object.hasOwn(body, 'amount') ? body.amount : entry?.amount;
    const dateAdded = Object.hasOwn(body, 'dateAdded') ? body.dateAdded : entry?.dateAdded;
    if (typeof amount !== 'string' || !/^\d+(\.\d+)?$/.test(amount) || !/[1-9]/.test(amount)) {
      fields.amount = 'Enter an amount greater than zero.';
    }
    const today = dateFormat.format(new Date());
    if (!isCalendarDate(dateAdded)) {
      fields.dateAdded = 'Enter a valid date.';
    } else if (dateAdded !== entry?.dateAdded && dateAdded < today) {
      fields.dateAdded = 'Choose today or a future date.';
    }
    const ownerId = Object.hasOwn(body, 'ownerId') ? body.ownerId : entry?.ownerId ?? actorId;
    if (!members.some(member => member.id === ownerId)) {
      fields.ownerId = 'Select Investor or Spouse.';
    }
    const saved = { id: id || randomUUID(), ownerId, amount, dateAdded };
    const merged = { ...entry, ...body };
    if (entries === employment && Object.hasOwn(merged, 'employerName')) {
      if (typeof merged.employerName === 'string') {
        const employerName = merged.employerName.trim();
        if (employerName) Object.assign(saved, { employerName });
      } else {
        fields.employerName = 'Enter an employer name as text.';
      }
    }
    const start = merged[startField];
    const end = merged[endField];
    if (!isCalendarDate(start)) {
      fields[startField] = 'Enter a valid date.';
    } else if (start < today) {
      fields[startField] = 'Choose today or a future date.';
    }
    if (!isCalendarDate(end)) fields[endField] = 'Enter a valid date.';
    if (!fields[startField] && !fields[endField] && end <= start) {
      fields[endField] = 'Choose a date after the start date.';
    }
    Object.assign(saved, { [startField]: start, [endField]: end });
    if (Object.keys(fields).length) return send(400, { message: 'Check the highlighted fields.', fields });
    entries.set(saved.id, saved);
    return send(creating ? 201 : 200, saved);
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  createMock().listen(3001, '127.0.0.1', () => console.log('Mock downstream listening on port 3001'));
}
