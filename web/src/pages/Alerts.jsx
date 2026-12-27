import DecisionList from '../components/DecisionList'
import { useWorkspace } from '../context/Workspace'
export default function Alerts() {
  return <DecisionList groups={useWorkspace().alerts} alert />
}
