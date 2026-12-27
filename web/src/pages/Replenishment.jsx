import DecisionList from '../components/DecisionList'
import { useWorkspace } from '../context/Workspace'
export default function Replenishment() {
  const { rows } = useWorkspace()
  return (
    <DecisionList
      groups={{
        Suggested: rows.filter((x) => x.qty),
        Blocked: rows.filter((x) => x.required && !x.qty),
        'Warehouse queue': rows.filter((x) => x.pending),
      }}
    />
  )
}
