import { useCabAccess, useHasModule, useMay } from '@/lib/subscription/store'

/** Shows its children only when the CAB's plan has the module or feature. The server refuses it as well. */
export function InPlan({ need, children }: { need: string; children: React.ReactNode }) {
  return useHasModule()(need) ? children : null
}

/** Shows its children also to someone who has no page for the module, but whose role reads its data for this page. */
export function CanRead({ need, children }: { need: string; children: React.ReactNode }) {
  const { access } = useCabAccess()
  return access?.modules.includes(need) || access?.reads?.includes(need) ? children : null
}

/** Shows its children only to someone whose role may do it: a page, a module or a named step (see `may`). */
export function May({ do: what, children }: { do: string; children: React.ReactNode }) {
  return useMay()(what) ? children : null
}
