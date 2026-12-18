// A tiny in-memory stand-in for Cloudflare D1 that understands exactly the SQL statements the REAL
// functions/api/activate.js runs, and nothing else. An unknown statement throws, so if the real handler
// ever changes its SQL this test fails loudly instead of passing silently.
export function makeD1(){
  const store = {licenses: [], customers: [], events: []};
  const norm = s => s.replace(/\s+/g, ' ').trim();
  function run(sql, a){
    sql = norm(sql);
    if(/^SELECT licenses\.\*, customers\.name AS customer_name FROM licenses JOIN customers/.test(sql)){
      const l = store.licenses.find(x => x.license_key === a[0] && x.product_id === a[1]);
      if(!l) return null;
      const c = store.customers.find(x => x.id === l.customer_id) || {};
      return Object.assign({}, l, {customer_name: c.name});
    }
    if(/^UPDATE licenses SET device_id = \?, activated_at = \?, app_version = \?, db_version = \?, last_checkin_at = \? WHERE id = \?$/.test(sql)){
      const l = store.licenses.find(x => x.id === a[5]); Object.assign(l, {device_id: a[0], activated_at: a[1], app_version: a[2], db_version: a[3], last_checkin_at: a[4]}); return {};
    }
    if(/^UPDATE licenses SET app_version = \?, db_version = \?, last_checkin_at = \? WHERE id = \?$/.test(sql)){
      const l = store.licenses.find(x => x.id === a[3]); Object.assign(l, {app_version: a[0], db_version: a[1], last_checkin_at: a[2]}); return {};
    }
    if(/^INSERT INTO license_events \(license_id, event_type, detail, created_at\) VALUES \(\?, \?, \?, \?\)$/.test(sql)){
      store.events.push({license_id: a[0], type: a[1], detail: a[2], at: a[3]}); return {};
    }
    throw new Error('mock D1: unexpected SQL: ' + sql);
  }
  const DB = { prepare(sql){ return { bind(...a){ return { first: async () => run(sql, a), run: async () => run(sql, a) }; } }; } };
  return {DB, store,
    addCustomer(id, name){ store.customers.push({id, name}); },
    addLicense(o){ store.licenses.push(Object.assign({id: store.licenses.length + 1, customer_id: 1, status: 'active', tier: 'paid', device_id: null, expires_at: null, activated_at: null}, o)); }};
}
