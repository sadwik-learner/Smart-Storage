export default function LoadingSkeleton() {
  return (
    <div className="skeleton" role="status" aria-label="Loading inventory">
      {Array.from({ length: 6 }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  )
}
