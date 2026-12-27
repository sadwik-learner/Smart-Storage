# SmartStorage complete workflow

The PNG and PDF show the same combined workflow. Open the SVG to edit its layout or the Mermaid source to change the steps. Mermaid chooses its own layout.

1. **Data input** collects sales, stock, supplier terms and store settings. A barcode export needs conversion to the accepted CSV layout. The simulator has no hardware link.
2. **Data processing** validates and orders daily records. The research pipeline explores sales and creates lag and rolling features. Model evaluation is an offline step.
3. **Demand forecasting** fits ARIMA(1,0,0) to each eligible store and product’s ordered sales. It forecasts at least seven days and extends to cover longer lead times. Sales changes require a fresh forecast. Planning changes reuse the stored forecast.
4. **Inventory decisions** apply the selected uplift, compare position against the reorder point, and check forecast freshness, inbound quantities, supplier minimums and available storage. Healthy stock can still need replenishment for a long lead time. Zero demand produces no purchase. Overstock prompts a markdown review.
5. **Owner review** turns an approved proposal into one internal purchase order. Rejection returns the item to monitoring. An in-app notice alerts the warehouse manager.
6. **Warehouse receipt** follows acknowledgment. Each receipt increases on-hand units, reduces pending units and creates a movement. A partial receipt leaves the order open. The updated balance feeds the next decision.

## Worked example

S004-P0005 starts with 217 units. Approval of 514 units leaves 217 on hand and 514 pending. Receipt of 100 changes those balances to 317 and 414. Receipt of the remaining 414 brings physical stock to 731 with zero pending.

Implementation references include ml-service/worker.py, backend/services/jobs.js, backend/services/decisions.js and backend/controllers/orders.js.
