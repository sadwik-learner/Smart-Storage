import { Routes, Route, Navigate } from 'react-router-dom'
import RootLayout from './layouts/RootLayout'
import Overview from './pages/Overview'
import Inventory from './pages/Inventory'
import DemandForecast from './pages/DemandForecast'
import Replenishment from './pages/Replenishment'
import Alerts from './pages/Alerts'
import ModelInsights from './pages/ModelInsights'
import Settings from './pages/Settings'

export default function App() {
  return (
    <Routes>
      <Route element={<RootLayout />}>
        <Route index element={<Overview />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="forecast" element={<DemandForecast />} />
        <Route path="replenishment" element={<Replenishment />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="model-insights" element={<ModelInsights />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
