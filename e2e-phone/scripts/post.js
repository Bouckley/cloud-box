// Maestro runScript (GraalJS): POST JOBS_URL/PATH (journey 5: backup-out,
// backup-in, seed-old).
const res = http.post(`${JOBS_URL}/${PATH}`, { body: '' });
if (res.status !== 200) throw new Error(`${PATH} failed: ${res.status}`);
