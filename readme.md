# SmartStorage

## AI-Powered Inventory Decision Intelligence System

### Aim

SmartStorage is an AI-powered inventory decision-intelligence system designed to help businesses make better inventory and replenishment decisions.

The system aims to analyze historical sales and inventory data, forecast future demand, identify potential stockout and overstock situations, and recommend what to order, when to order, and how much to order.

The project combines machine learning, inventory optimization, and Agentic AI to support explainable and human-approved replenishment decisions.



### Repository Structure

```text
Smart-Storage/
│
├── dataset/
│   ├── retail_store_inventory.csv              # Canonical raw dataset (73,100 rows)
│   └── retail_inventory_with_operations.csv    # Generated operational enrichment (seed=42)
│
├── data/processed/                             # Forecast splits, predictions & model metrics
│   ├── arima_predictions_val.csv
│   ├── arima_predictions_test.csv
│   ├── baseline_predictions_val.csv
│   ├── baseline_predictions_test.csv
│   └── baseline_model_comparison.csv
│
├── src/
│   ├── preprocessing.py                        # Leakage-safe cleaning & chronological sorting
│   ├── feature_engineering.py                  # Lag, rolling, and calendar features
│   ├── time_series_split.py                    # 70/15/15 chronological train/val/test split
│   ├── baseline_forecasting.py                 # Naive (Lag-1) & 7-Day Moving Average
│   ├── arima_forecasting.py                    # ARIMA grid selection & rolling evaluation
│   ├── synthetic_operational_data.py           # Reproducible supplier/cost/policy generator
│   ├── inventory_formulas.py                   # Pure-Python SS, LTD, ROP, EOQ, IP, order math
│   └── replenishment.py                        # End-to-end replenishment engine & CLI
│
├── scripts/
│   └── run_replenishment_demo.py               # Demo & ARIMA-integrated replenishment runner
│
├── tests/
│   └── test_inventory_formulas.py              # 80 unit & integration tests
│
├── docs/
│   ├── operational_layer.md                    # Operational schema, pipeline & governance
│   ├── formula_explanation.md                  # Mathematical formulas & worked examples
│   └── results_writeup.md                      # Forecasting & replenishment results report
│
├── outputs/                                    # Generated recommendation CSVs
├── SmartStorage_EDA.ipynb                      # Exploratory Data Analysis notebook
├── modelling.ipynb                             # Modeling exploration notebook
├── SmartStorage_EDA_Summary.docx               # Detailed EDA report
├── readme.md
└── requirements.txt
```

### Folder and File Guide

#### `dataset/`

Contains the canonical dataset used by the entire team.

```text
dataset/
└── retail_store_inventory.csv
```

The `retail_store_inventory.csv` file is the agreed canonical dataset for the project. The original dataset should not be manually modified; `src/synthetic_operational_data.py` generates `retail_inventory_with_operations.csv` reproducibly from it.

#### `SmartStorage_EDA.ipynb` & `SmartStorage_EDA_Summary.docx`

Contains the Exploratory Data Analysis of the retail dataset, including:

- Dataset structure and dimensions
- Data types
- Missing-value analysis
- Duplicate analysis
- Numerical statistics
- Categorical analysis
- Sales analysis
- Inventory analysis
- Time-series analysis
- Correlation analysis
- Important dataset observations and limitations

#### `src/` Forecasting Pipeline (Mahendar)

Leakage-safe time-series forecasting modules:

- `src/preprocessing.py`: Validates and cleans `dataset/retail_store_inventory.csv`, drops target-leaking `Demand Forecast`.
- `src/feature_engineering.py`: Builds lag and rolling features strictly from past observations.
- `src/time_series_split.py`: Chronologically partitions each Store-Product series into 70% train, 15% validation, and 15% test splits.
- `src/baseline_forecasting.py`: Evaluates Naive (Lag-1) and 7-Day Moving Average baselines.
- `src/arima_forecasting.py`: Selects and evaluates `ARIMA(1, 0, 0)` on validation and test splits, exporting predictions to `data/processed/`.

#### `requirements.txt`

Contains the Python libraries required to run the project notebooks and models.

### Dataset

The primary dataset used for SmartStorage is the **Retail Store Inventory & Demand Forecasting** dataset.

The dataset contains information related to:

- Stores
- Products
- Categories
- Regions
- Inventory levels
- Units sold
- Units ordered
- Demand forecast
- Price
- Discount
- Weather conditions
- Holiday/promotion
- Competitor pricing
- Seasonality

The dataset contains approximately 73,100 records and 15 features.

### EDA Findings

The initial EDA found:

- No missing values
- No duplicate records
- Five stores and twenty products
- Approximately two years of daily observations
- A moderate relationship between inventory level and units sold
- A very high correlation between `Demand Forecast` and `Units Sold`
- A very high correlation between `Price` and `Competitor Pricing`

The existing `Demand Forecast` feature will not be blindly used in our own forecasting model because its extremely high relationship with actual sales may introduce target leakage.

### Modeling Approach

The modeling stage will focus on:

1. Demand forecasting
2. Stockout-risk prediction
3. Overstock and dead-stock analysis
4. Inventory optimization

The models will be evaluated using time-aware validation to avoid using future information during training.

### Leakage-Safe Feature Policy

The current agreed feature set includes relevant historical and contextual variables such as:

- Store ID
- Product ID
- Category
- Region
- Inventory Level
- Units Sold
- Units Ordered
- Price
- Discount
- Weather Condition
- Holiday/Promotion
- Seasonality

`Demand Forecast` is excluded initially because of its extremely high correlation with actual sales. Its use will only be reconsidered after verifying how the original value was generated.

### Canonical Dataset Rule

`dataset/retail_store_inventory.csv` is the canonical dataset for the project.

All team members must use the same version of this file.

The original dataset should not be manually modified. Data cleaning and feature engineering should be performed through reproducible code in the notebooks.

### Team Contribution

Each team member should commit their own work to the repository.

Team members should work on separate branches and use descriptive commit messages.

Example:

```bash
git checkout -b feature/demand-forecasting

git add .
git commit -m "feat: add demand forecasting baseline"

git push origin feature/demand-forecasting
```

Changes should be reviewed and merged into the main branch through the team's agreed Git workflow.

---

## Operational Layer & Replenishment Engine (Punith)

### Modules Added

- **`src/synthetic_operational_data.py`**: Enriches the retail dataset with reproducible synthetic supplier, cost, storage, and safety-stock policy parameters (`supplier_id`, `lead_time_days`, `supplier_reliability_score`, `lead_time_std_days`, `minimum_order_quantity`, `unit_cost`, `ordering_cost`, `annual_holding_cost_per_unit`, `storage_capacity_units`, `safety_stock_policy`, `safety_days`, `service_level_target`, `safety_z_score`).
- **`src/inventory_formulas.py`**: Pure-Python, unit-tested core inventory math library (Safety Stock `FIXED_DAYS` and `Z_SCORE`, Expected Lead-Time Demand, Reorder Point, Economic Order Quantity, Inventory Position, Order Quantity Recommendation with MOQ and storage capacity constraints).
- **`src/replenishment.py`**: End-to-end replenishment engine combining the latest inventory snapshots, demand forecasts (scalar or time-series), and operational parameters into explainable replenishment decisions with risk levels and cost projections.
- **`scripts/run_replenishment_demo.py`**: End-to-end demonstration script that loads (or auto-generates) operational data, applies synthetic demo fixtures or real model forecasts (e.g., `--use-arima`), and exports recommendations to `outputs/`.

### Documentation & Results

- `docs/operational_layer.md`: Detailed architecture of the operational layer, schema definitions, risk level explanations, and human-in-the-loop policies.
- `docs/formula_explanation.md`: Mathematical formulations, worked numerical examples, and decision matrices for all inventory formulas.
- `docs/results_writeup.md`: Full experimental and operational results write-up covering forecasting benchmarks, synthetic operational distributions, end-to-end replenishment outcomes, and policy sensitivity analysis.

### Running the Tests

To run the complete automated test suite (80 tests covering all edge cases, operational policies, and formulas):

```bash
python -m unittest discover -s tests -v
```

### Running the Replenishment Engine

To generate the reproducible synthetic operational dataset:

```bash
python -m src.synthetic_operational_data --input dataset/retail_store_inventory.csv --output dataset/retail_inventory_with_operations.csv --seed 42
```

To run the replenishment demo using synthetic forecast fixtures:

```bash
python scripts/run_replenishment_demo.py
```

To run the replenishment engine on the team's `ARIMA(1, 0, 0)` test forecasts:

```bash
python scripts/run_replenishment_demo.py --use-arima --output outputs/arima_replenishment_recommendations.csv
```

Or pass any custom forecast CSV:

```bash
python scripts/run_replenishment_demo.py --forecast-csv path/to/forecasts.csv --forecast-column forecast_units --forecast-mode timeseries --forecast-date-column Date
```