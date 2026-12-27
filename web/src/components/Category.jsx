import { useWorkspace } from '../context/Workspace'
export default function Category() {
  const { category, setCategory, all, store } = useWorkspace()
  const choices = [
    ...new Set(all.filter((x) => !store || x.store === store).map((x) => x.category)),
  ].sort()
  return (
    <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
      <option value="">All categories</option>
      {choices.map((n) => (
        <option key={n}>{n}</option>
      ))}
    </select>
  )
}
