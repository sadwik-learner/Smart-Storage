# SmartStore — Operational Layer & End-to-End Results Write-Up

**Author:** Punith  
**Project:** SmartStorage: AI-Powered Inventory Decision Intelligence System  
**Related Modules:** `src/synthetic_operational_data.py`, `src/inventory_formulas.py`, `src/replenishment.py`, `scripts/run_replenishment_demo.py`  
**Related Docs:** [`docs/operational_layer.md`](operational_layer.md), [`docs/formula_explanation.md`](formula_explanation.md)

---

## 1. Executive Summary

The SmartStorage project bridges leakage-safe demand forecasting with supplier- and warehouse-aware replenishment optimization across **100 store–product pairs** (5 stores × 20 products, spanning 73,100 daily records from `2022-01-01` to `2024-01-01`).

This write-up documents:
1. **Demand Forecasting Benchmark Results** from the leakage-safe forecasting pipeline (`Naive (Lag-1)`, `7-Day Moving Average`, and `ARIMA (1, 0, 0)`).
2. **Synthetic Operational Layer Distribution** generated reproducibly (`--seed 42`) via `src/synthetic_operational_data.py`.
3. **End-to-End Replenishment Outcomes** when consuming both synthetic demonstration fixtures (`outputs/demo_replenishment_recommendations.csv`) and the team's real out-of-sample `ARIMA (1, 0, 0)` test forecasts (`outputs/arima_replenishment_recommendations.csv`).
4. **Safety-Stock Policy Sensitivity** comparing `from_operations` (mixed per-product policy), `FIXED_DAYS` (1-day buffer), and `Z_SCORE` (95% service level).

---

## 2. Forecasting Benchmark Results

All forecasting models strictly exclude the target-leaking `Demand Forecast` column identified during EDA (`r = 0.997` with `Units Sold`) and are evaluated chronologically using 70% Train / 15% Validation (`11,000` observations) / 15% Test (`10,900` observations) splits.

Source: `data/processed/baseline_model_comparison.csv`

| Model | Split | MAE | RMSE | MAPE (%) | WAPE (%) | Total Obs | Zero Targets Excluded |
|---|---|---:|---:|---:|---:|---:|---:|
| **Naive (Lag-1)** | Validation | 121.8347 | 156.2504 | 369.43 | 89.06 | 11,000 | 69 |
| **7-Day Moving Average** | Validation | 94.5260 | 117.4136 | 336.95 | 69.10 | 11,000 | 69 |
| **ARIMA (1, 0, 0)** | Validation | **89.9930** | **110.1187** | **331.84** | **65.79** | 11,000 | 69 |
| **Naive (Lag-1)** | Test (Holdout) | 119.3733 | 152.7152 | 360.99 | 87.49 | 10,900 | 45 |
| **7-Day Moving Average** | Test (Holdout) | 92.9996 | 115.1648 | 346.28 | 68.16 | 10,900 | 45 |
| **ARIMA (1, 0, 0)** | Test (Holdout) | **88.5738** | **108.1937** | **339.37** | **64.92** | 10,900 | 45 |

### Key Forecasting Observations
- `ARIMA (1, 0, 0)` outperforms both baselines on both splits, reducing Test MAE by **25.8%** vs. Naive (`88.57` vs. `119.37`) and **4.8%** vs. 7-Day Moving Average (`88.57` vs. `93.00`), and lowering Test WAPE to **64.92%**.
- High daily variance in raw `Units Sold` (0 to 499 units/day; test `ARIMA (1, 0, 0)` forecasts range from `105.47` to `167.05` with mean `136.41` units/day and std `7.17`) underscores why **safety stock** and **EOQ batching** are essential rather than ordering directly from raw point forecasts.

---

## 3. Synthetic Operational Layer Summary

Running `python -m src.synthetic_operational_data --input dataset/retail_store_inventory.csv --output dataset/retail_inventory_with_operations.csv --seed 42` enriches all 73,100 rows across the 20 products (8 synthetic suppliers: `SUP001`–`SUP008`) with deterministic operational parameters:

| Operational Field | Min | Mean | Median | Max | Notes / Policy Distribution |
|---|---:|---:|---:|---:|---|
| `lead_time_days` | 2.00 | 6.20 | 6.50 | 10.00 | Integer days per product |
| `supplier_reliability_score` | 0.81 | 0.90 | 0.92 | 0.98 | Synthetic on-time score |
| `lead_time_std_days` | 0.12 | 0.61 | 0.41 | 1.53 | Derived from reliability & lead time |
| `minimum_order_quantity` (MOQ) | 12.00 | 53.65 | 50.00 | 100.00 | Vendor batch floor |
| `unit_cost` (₹) | 69.31 | 252.19 | 229.41 | 483.92 | Procurement unit cost |
| `ordering_cost` (₹/order) | 67.53 | 151.96 | 139.55 | 243.84 | Fixed PO processing cost |
| `annual_holding_cost_per_unit` (₹) | 17.67 | 52.23 | 48.61 | 103.24 | 15%–30% of `unit_cost` |
| `storage_capacity_units` | 143.00 | 1,000.80 | 968.00 | 1,981.00 | Physical storage cap per store–product |
| `safety_days` | 1.00 | 2.02 | 2.00 | 3.00 | Used by `fixed_days` products |
| `safety_stock_policy` | — | — | — | — | **12** `z_score` products, **8** `fixed_days` products |
| `service_level_target` | — | — | — | — | **7** at 0.98 (`Z=2.05`), **6** at 0.95 (`Z=1.65`), **7** at 0.90 (`Z=1.28`) |

---

## 4. End-to-End Replenishment Results

All replenishment runs evaluate the latest inventory snapshot per store–product pair (`2024-01-01`, 100 pairs, mean on-hand inventory = `264.76` units).

### 4.1 Comparison: Synthetic Demo Fixture vs. Real ARIMA(1, 0, 0) Forecasts

| Metric | Synthetic Demo Fixture (`scalar`, `from_operations`) | ARIMA (1, 0, 0) Test (`timeseries`, `from_operations`) |
|---|---:|---:|
| **Output File** | `outputs/demo_replenishment_recommendations.csv` | `outputs/arima_replenishment_recommendations.csv` |
| **Product–Store Pairs Evaluated** | 100 | 100 |
| **Replenishment Required** | 48 | 95 |
| **No Action Needed (`LOW` Risk)** | 52 | 5 |
| **Blocked by Storage Capacity** | 9 | 17 |
| **Capacity-Capped Feasible Orders** | 4 | 24 |
| **Risk: `HIGH`** | 37 | 92 |
| **Risk: `MODERATE`** | 11 | 3 |
| **Risk: `LOW`** | 52 | 5 |
| **Mean Expected Lead-Time Demand (units)** | 203.45 | 844.82 |
| **Mean Safety Stock (units)** | 45.95 | 189.88 |
| **Mean Reorder Point (units)** | 249.40 | 1,035.23 |
| **Mean EOQ (units)** | 289.30 | 581.31 |
| **Total Recommended Order Units** | 10,784 | 40,338 |
| **Total Estimated Procurement Cost (₹)** | 2,151,438.97 | 8,383,445.66 |

### 4.2 Safety-Stock Policy Sensitivity on ARIMA(1, 0, 0) Forecasts

Evaluating all 100 store–product pairs with `ARIMA (1, 0, 0)` (`timeseries` mode) across three policy configurations:

| Policy Configuration | Replenishment Required | Blocked by Capacity | Risk (`HIGH` / `MODERATE` / `LOW`) | Mean Safety Stock | Mean ROP | Total Order Units | Total Estimated Cost (₹) |
|---|---:|---:|---|---:|---:|---:|---:|
| **`from_operations`** (60 `z_score`, 40 `fixed_days`) | 95 | 17 | 92 / 3 / 5 | 189.88 | 1,035.23 | 40,338 | 8,383,445.66 |
| **`FIXED_DAYS` (1.0 day)** | 97 | 17 | 92 / 5 / 3 | 136.88 | 982.23 | 41,436 | 8,633,721.98 |
| **`Z_SCORE` (95%, Z = 1.65)** | 94 | 17 | 92 / 2 / 6 | 140.25 | 985.60 | 40,015 | 8,262,753.48 |

---

## 5. Key Analytical Findings & Limitations

1. **Why ARIMA Triggers 95/100 Reorders with 92 `HIGH`-Risk Pairs:**
   In the canonical dataset, `Inventory Level` is bounded between `50` and `500` units (latest snapshot mean: `264.76` units), whereas daily `Units Sold` averages `136.46` units/day and `ARIMA (1, 0, 0)` predicts ~`136.41` units/day. Over synthetic lead times averaging `6.20` days, mean lead-time demand reaches `844.82` units—exceeding on-hand stock for almost all store–product pairs. This accurately surfaces imminent stockout risk under long supplier lead times and bounded retail shelf/backroom stock.
2. **Storage Capacity Bottlenecks:**
   In the ARIMA run, `17` orders are **blocked by storage capacity** (`remaining_room < MOQ`), and `24` feasible orders are **capped** below desired `max(EOQ, MOQ)` to prevent warehouse overflow. Products like `P0012` at `S002` trigger `HIGH` risk capacity blocks requiring manager action (space reallocation or MOQ negotiation).
3. **Safety-Stock Policy Trade-Off:**
   Comparing `Z_SCORE` (95% service level, using forecast demand variability `sigma_d` and supplier lead-time variability `lead_time_std_days`) against `FIXED_DAYS` (1.0 day) yields slightly fewer replenishment triggers (`94` vs. `97`) and `₹370,968.50` lower estimated procurement spend (`₹8,262,753.48` vs. `₹8,633,721.98`) while explicitly accounting for supplier delivery unreliability (`lead_time_std_days`).
4. **Known Modeling Assumptions & Human-in-the-Loop Governance:**
   - **No Open PO / Backorder Tracking:** The canonical dataset lacks open purchase orders (`on_order`) and customer backorders, so `inventory_position` equals physical `on_hand` stock (explicitly logged in `inventory_position_note`).
   - **Synthetic Operational Assumptions:** Supplier IDs, lead times, costs, capacities, and policy targets are synthetic assumptions (`operational_data_is_synthetic = True`), not audited vendor contracts.
   - **Mandatory Human Sign-Off:** Every non-zero order recommendation carries an explicit human-approval notice prior to PO execution.

---

## 6. Verification & Reproducibility

All automated checks pass after the final code changes:

```bash
# 1. Run all 80 unit & integration tests
python -m unittest discover -s tests -v
# -> Ran 80 tests ... OK

# 2. Generate reproducible synthetic operational layer (seed=42)
python -m src.synthetic_operational_data \
    --input dataset/retail_store_inventory.csv \
    --output dataset/retail_inventory_with_operations.csv \
    --seed 42

# 3. Run synthetic demo replenishment fixture
python scripts/run_replenishment_demo.py

# 4. Run replenishment on real ARIMA(1, 0, 0) test forecasts
python scripts/run_replenishment_demo.py \
    --use-arima \
    --output outputs/arima_replenishment_recommendations.csv
```
