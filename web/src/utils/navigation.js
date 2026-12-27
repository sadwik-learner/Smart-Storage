import {
  LayoutDashboard,
  Package,
  ChartNoAxesCombined,
  ShoppingCart,
  Bell,
  Cpu,
  Settings,
} from 'lucide-react'
export const pages = [
  ['/', 'Overview', LayoutDashboard],
  ['/inventory', 'Inventory', Package],
  ['/forecast', 'Demand forecast', ChartNoAxesCombined],
  ['/replenishment', 'Replenishment', ShoppingCart],
  ['/alerts', 'Alerts', Bell],
  ['/model-insights', 'Model insights', Cpu],
  ['/settings', 'Settings', Settings],
]
