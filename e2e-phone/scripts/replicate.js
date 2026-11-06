// Maestro runScript (GraalJS): the box copies everything to its backup drive.
const res = http.post(`${JOBS_URL}/replicate`, { body: '' });
if (res.status !== 200) throw new Error(`replicate failed: ${res.status}`);
