
import pandas as pd
import numpy as np

from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error

from xgboost import XGBRegressor


# File paths
DATA_DIR = "data/processed"

TRAIN_FILE = f"{DATA_DIR}/retail_store_inventory_train.csv"
VAL_FILE = f"{DATA_DIR}/retail_store_inventory_val.csv"
TEST_FILE = f"{DATA_DIR}/retail_store_inventory_test.csv"

TARGET = "Units Sold"


# Load datasets
train_df = pd.read_csv(TRAIN_FILE)
val_df = pd.read_csv(VAL_FILE)
test_df = pd.read_csv(TEST_FILE)


# Columns that should not be used as model inputs
DROP_COLUMNS = ["Date", TARGET]

# Separate features and target
X_train = train_df.drop(columns=DROP_COLUMNS)
y_train = train_df[TARGET]

X_val = val_df.drop(columns=DROP_COLUMNS)
y_val = val_df[TARGET]

X_test = test_df.drop(columns=DROP_COLUMNS)
y_test = test_df[TARGET]


# Identify categorical and numerical columns
categorical_columns = X_train.select_dtypes(
    include=["object"]
).columns.tolist()

numerical_columns = X_train.select_dtypes(
    include=["int64", "float64"]
).columns.tolist()


# Preprocessing for categorical and numerical data
preprocessor = ColumnTransformer(
    transformers=[
        (
            "categorical",
            Pipeline([
                ("imputer", SimpleImputer(strategy="most_frequent")),
                ("encoder", OneHotEncoder(handle_unknown="ignore"))
            ]),
            categorical_columns
        ),
        (
            "numerical",
            Pipeline([
                ("imputer", SimpleImputer(strategy="median"))
            ]),
            numerical_columns
        )
    ]
)


# Remove rows with missing target values
train_valid = y_train.notna()
val_valid = y_val.notna()
test_valid = y_test.notna()

X_train, y_train = X_train.loc[train_valid], y_train.loc[train_valid]
X_val, y_val = X_val.loc[val_valid], y_val.loc[val_valid]
X_test, y_test = X_test.loc[test_valid], y_test.loc[test_valid]


print("Data loaded successfully!")
print("Training rows:", len(X_train))
print("Validation rows:", len(X_val))
print("Testing rows:", len(X_test))
print("Categorical features:", categorical_columns)
print("Numerical features:", numerical_columns)



# ---------------------------------------
# RANDOM FOREST MODEL
# ---------------------------------------

print("\nTraining Random Forest model...")

# Create the model pipeline
rf_model = Pipeline([
    ("preprocessor", preprocessor),
    ("model", RandomForestRegressor(
        n_estimators=200,
        max_depth=20,
        min_samples_split=5,
        random_state=42,
        n_jobs=-1
    ))
])

# Train using training data only
rf_model.fit(X_train, y_train)

# Predict on validation data
rf_val_predictions = rf_model.predict(X_val)

# Evaluate the model
rf_mae = mean_absolute_error(y_val, rf_val_predictions)
rf_rmse = np.sqrt(mean_squared_error(y_val, rf_val_predictions))

# Calculate MAPE excluding zero actual values
nonzero_mask = y_val != 0

rf_mape = np.mean(
    np.abs(
        (y_val[nonzero_mask] - rf_val_predictions[nonzero_mask])
        / y_val[nonzero_mask]
    )
) * 100

print("\nRANDOM FOREST VALIDATION RESULTS")
print("--------------------------------")
print(f"MAE:  {rf_mae:.4f}")
print(f"RMSE: {rf_rmse:.4f}")
print(f"MAPE: {rf_mape:.2f}%")


# ---------------------------------------
# XGBOOST MODEL
# ---------------------------------------

print("\nTraining XGBoost model...")

xgb_model = Pipeline([
    ("preprocessor", preprocessor),
    ("model", XGBRegressor(
        n_estimators=500,
        max_depth=7,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        objective="reg:squarederror",
        random_state=42,
        n_jobs=-1
    ))
])

# Train the model
xgb_model.fit(X_train, y_train)

# Predict validation data
xgb_val_predictions = xgb_model.predict(X_val)

# Evaluate
xgb_mae = mean_absolute_error(y_val, xgb_val_predictions)
xgb_rmse = np.sqrt(
    mean_squared_error(y_val, xgb_val_predictions)
)

nonzero_mask = y_val != 0

xgb_mape = np.mean(
    np.abs(
        (y_val[nonzero_mask] - xgb_val_predictions[nonzero_mask])
        / y_val[nonzero_mask]
    )
) * 100

print("\nXGBOOST VALIDATION RESULTS")
print("--------------------------")
print(f"MAE:  {xgb_mae:.4f}")
print(f"RMSE: {xgb_rmse:.4f}")
print(f"MAPE: {xgb_mape:.2f}%")


# ---------------------------------------
# FEATURE IMPORTANCE ANALYSIS
# ---------------------------------------

print("\nGenerating feature importance...")

feature_names = (
    rf_model.named_steps["preprocessor"].get_feature_names_out()
)

# Random Forest feature importance
rf_importance = rf_model.named_steps["model"].feature_importances_

rf_importance_df = pd.DataFrame({
    "Feature": feature_names,
    "Importance": rf_importance
}).sort_values(by="Importance", ascending=False)

rf_importance_df.to_csv(
    f"{DATA_DIR}/random_forest_feature_importance.csv",
    index=False
)

print("\nTOP 10 RANDOM FOREST FEATURES")
print(rf_importance_df.head(10).to_string(index=False))

# XGBoost feature importance
xgb_importance = xgb_model.named_steps["model"].feature_importances_

xgb_importance_df = pd.DataFrame({
    "Feature": feature_names,
    "Importance": xgb_importance
}).sort_values(by="Importance", ascending=False)

xgb_importance_df.to_csv(
    f"{DATA_DIR}/xgboost_feature_importance.csv",
    index=False
)

print("\nTOP 10 XGBOOST FEATURES")
print(xgb_importance_df.head(10).to_string(index=False))

print("\nFeature importance files saved successfully!")


# ---------------------------------------
# FINAL TEST EVALUATION
# ---------------------------------------

print("\nEvaluating models on final test data...")

rf_test_predictions = rf_model.predict(X_test)
xgb_test_predictions = xgb_model.predict(X_test)

y_test_values = y_test.to_numpy()
nonzero_mask = y_test_values != 0

def evaluate_model(y_true, predictions):
    mae = mean_absolute_error(y_true, predictions)
    rmse = np.sqrt(mean_squared_error(y_true, predictions))

    mape = np.mean(
        np.abs(
            (y_true[nonzero_mask] - predictions[nonzero_mask])
            / y_true[nonzero_mask]
        )
    ) * 100

    wape = (
        np.sum(np.abs(y_true - predictions))
        / np.sum(np.abs(y_true))
    ) * 100

    return mae, rmse, mape, wape


rf_test_mae, rf_test_rmse, rf_test_mape, rf_test_wape = evaluate_model(
    y_test_values, rf_test_predictions
)

xgb_test_mae, xgb_test_rmse, xgb_test_mape, xgb_test_wape = evaluate_model(
    y_test_values, xgb_test_predictions
)

print("\nRANDOM FOREST TEST RESULTS")
print("--------------------------")
print(f"MAE:  {rf_test_mae:.4f}")
print(f"RMSE: {rf_test_rmse:.4f}")
print(f"MAPE: {rf_test_mape:.2f}%")
print(f"WAPE: {rf_test_wape:.2f}%")

print("\nXGBOOST TEST RESULTS")
print("--------------------")
print(f"MAE:  {xgb_test_mae:.4f}")
print(f"RMSE: {xgb_test_rmse:.4f}")
print(f"MAPE: {xgb_test_mape:.2f}%")
print(f"WAPE: {xgb_test_wape:.2f}%")

# ---------------------------------------
# COMBINED TEST MODEL COMPARISON
# ---------------------------------------

baseline_df = pd.read_csv(
    f"{DATA_DIR}/baseline_model_comparison.csv"
)

baseline_test = baseline_df[
    baseline_df["Dataset Split"] == "Test (Final Holdout)"
].copy()

ml_comparison = pd.DataFrame([
    {
        "Model": "Random Forest",
        "Dataset Split": "Test (Final Holdout)",
        "MAE": rf_test_mae,
        "RMSE": rf_test_rmse,
        "MAPE (%)": rf_test_mape,
        "WAPE (%)": rf_test_wape
    },
    {
        "Model": "XGBoost",
        "Dataset Split": "Test (Final Holdout)",
        "MAE": xgb_test_mae,
        "RMSE": xgb_test_rmse,
        "MAPE (%)": xgb_test_mape,
        "WAPE (%)": xgb_test_wape
    }
])

comparison_df = pd.concat(
    [baseline_test, ml_comparison],
    ignore_index=True
)

comparison_df.to_csv(
    f"{DATA_DIR}/ml_model_comparison_test.csv",
    index=False
)

print("\nCOMBINED TEST MODEL COMPARISON")
print(comparison_df[
    ["Model", "MAE", "RMSE", "MAPE (%)", "WAPE (%)"]
].to_string(index=False))

print("\nComparison saved successfully!")
