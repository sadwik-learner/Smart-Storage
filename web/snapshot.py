"""Build dashboard inputs from the latest 12 weeks and saved recommendations."""
import csv
import json
from pathlib import Path
from collections import defaultdict, deque

root = Path(__file__).resolve().parents[1]
series = defaultdict(lambda: deque(maxlen=84))
with (root / 'dataset/retail_inventory_with_operations.csv').open() as f:
    for r in csv.DictReader(f):
        key = r['Store ID'] + '-' + r['Product ID']
        series[key].append([int(r['Units Sold']), int(r['Inventory Level']),
                            r['Category'], int(r['Holiday/Promotion']), r['Seasonality']])
        date = r['Date']
items = []
with (root / 'outputs/arima_replenishment_recommendations.csv').open() as f:
    for r in csv.DictReader(f):
        key = r['store_id'] + '-' + r['product_id']
        history = series[key]
        assert history[-1][1] == float(r['on_hand_units'])
        items.append(dict(id=key, category=history[-1][2], supplier=r['supplier_id'],
                          rate=float(r['daily_forecast_units']), lead=int(r['lead_time_days']),
                          point=int(r['reorder_point']), safety=int(r['safety_stock_units']),
                          cost=float(r['unit_cost']), cap=int(r['storage_capacity_units']),
                          moq=int(r['minimum_order_quantity']), eoq=int(r['eoq_units']),
                          sales=[x[0] for x in history], stock=[x[1] for x in history],
                          promo=[x[3] for x in history], season=[x[4] for x in history]))
Path(__file__).with_name('snapshot.json').write_text(json.dumps(dict(date=date,items=items),separators=(',',':')))

# Keep model evaluation separate from editable inventory and scenario projections.
by_store = defaultdict(lambda: defaultdict(lambda: [0, 0, 0]))
with (root / 'data/processed/arima_predictions_test.csv').open() as f:
    for row in csv.DictReader(f):
        actual = int(row['Units Sold'])
        predicted = float(row['arima_1_0_0_forecast'])
        totals = by_store[row['Store ID']][row['Date']]
        totals[0] += actual
        totals[1] += predicted
        totals[2] += abs(actual - predicted)

with (root / 'data/processed/baseline_model_comparison.csv').open() as f:
    metrics = [r for r in csv.DictReader(f) if r['Dataset Split'].startswith('Test')]
assert sum(len(v) for v in by_store.values()) * 20 == int(metrics[-1]['Total Obs'])
Path(__file__).with_name('evaluation.json').write_text(json.dumps(
    dict(stores=by_store, metrics=metrics), separators=(',', ':')))

