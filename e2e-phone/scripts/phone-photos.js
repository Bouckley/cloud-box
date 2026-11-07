// Maestro runScript (GraalJS): the phone must hold exactly COUNT photos,
// not counting Recently Deleted (journey 5).
const res = http.get(`${JOBS_URL}/phone-photos`);
if (res.status !== 200) throw new Error(`phone-photos failed: ${res.status}`);
const n = json(res.body).count;
if (n !== Number(COUNT)) throw new Error(`phone has ${n} photos; wanted ${COUNT}`);
