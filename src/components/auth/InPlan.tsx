import { useHasModule } from '@/lib/subscription/store'

/** Shows its children only when the CAB's plan has the module or feature. The server refuses it as well. */
export function InPlan({ need, children }: { need: string; children: React.ReactNode }) {
  return useHasModule()(need) ? children : null
}
