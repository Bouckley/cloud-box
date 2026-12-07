// Maestro runScript (GraalJS): the box's item counts must be LIVE live and
// TRASHED in Trash (journeys 3 and 4).
const res = http.get(`${JOBS_URL}/items`);
if (res.status !== 200) throw new Error(`items failed: ${res.status}`);
const n = json(res.body);
if (n.live !== Number(LIVE) || n.trashed !== Number(TRASHED)) {
  throw new Error(`box has ${n.live} live, ${n.trashed} trashed; wanted ${LIVE}, ${TRASHED}`);
}
