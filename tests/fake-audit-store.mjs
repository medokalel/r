/** An in-memory stand-in for `lib/api/auditStore`: what the server keeps, without the network. */
export function fakeAuditStore(seed = {}) {
  const state = { findings: [], ncs: [], ...seed }
  const upsert = (list, item) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item])
  const clone = (v) => JSON.parse(JSON.stringify(v))
  return {
    state,
    hydrateAuditStore: async () => undefined,
    getFindings: () => state.findings,
    getNonconformities: () => state.ncs,
    saveFinding: async (finding) => {
      state.findings = upsert(state.findings, clone(finding))
      return finding
    },
    saveNonconformities: async (list) => void (state.ncs = clone(list)),
    sendClientResponse: async (nc) => {
      state.ncs = upsert(state.ncs, clone(nc))
      return nc
    },
  }
}
