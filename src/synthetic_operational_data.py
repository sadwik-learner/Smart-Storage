"""Generate reproducible synthetic supplier and operational fields for Smart Store.

Author: Punith

Because the canonical retail dataset (``dataset/retail_store_inventory.csv``)
does not include supplier contracts, warehouse limits, or safety-stock
policies, this script enriches each product with reproducible synthetic
operational assumptions:

- ``supplier_id``                    : Vendor identifier (e.g. ``SUP001``..``SUP008``)
- ``lead_time_days``                 : Expected delivery lead time (2 to 10 days)
- ``supplier_reliability_score``     : On-time delivery reliability (0.80 to 0.99)
- ``lead_time_std_days``             : Lead-time variability derived from reliability
- ``minimum_order_quantity``         : Smallest vendor-accepted order (10 to 100 units)
- ``unit_cost``                      : Procurement cost per unit (5.00 to 500.00)
- ``ordering_cost``                  : Fixed administrative/logistics cost per PO (50 to 250)
- ``annual_holding_cost_per_unit``   : Carrying cost per unit/year (15% to 30% of unit cost)
- ``storage_capacity_units``         : Store-level product storage cap (100 to 2,000 units)
- ``safety_stock_policy``            : Policy identifier (``"fixed_days"`` or ``"z_score"``)
- ``safety_days``                    : Extra days of cover for ``fixed_days`` policy
- ``service_level_target``           : Target cycle service level (0.90, 0.95, or 0.98)
- ``safety_z_score``                 : Normal quantile matching ``service_level_target``
- ``operational_data_is_synthetic``  : Explicit ``True`` flag marking synthetic fields

Usage
-----
    python -m src.synthetic_operational_data ^
        --input dataset/retail_store_inventory.csv ^
        --output dataset/retail_inventory_with_operations.csv ^
        --seed 42
"""

import argparse
from pathlib import Path
import numpy as np
import pandas as pd

_SERVICE_LEVEL_TO_Z = {
    0.90: 1.28,
    0.95: 1.65,
    0.98: 2.05,
}
_VALID_POLICY_MODES = ("mixed", "fixed_days", "z_score")


def generate_operational_data(
    df: pd.DataFrame,
    seed: int = 42,
    supplier_count: int = 8,
    safety_stock_policy: str = "mixed",
) -> pd.DataFrame:
    """Attach reproducible synthetic supplier, cost, storage, and safety-stock fields.

    Parameters are generated once per unique ``Product ID`` (sorted for
    row-order invariance) and merged back onto every row of ``df``.

    Parameters
    ----------
    df : pd.DataFrame
        Input inventory/sales DataFrame containing a ``Product ID`` column.
    seed : int, default=42
        Random seed for ``numpy.random.default_rng`` ensuring 100% reproducibility.
    supplier_count : int, default=8
        Number of distinct synthetic suppliers (``SUP001`` .. ``SUP{N:03d}``).
    safety_stock_policy : {'mixed', 'fixed_days', 'z_score'}, default='mixed'
        Safety-stock policy assigned across products. ``'mixed'`` assigns both
        ``'fixed_days'`` and ``'z_score'`` policies reproducibly per product.

    Returns
    -------
    pd.DataFrame
        Copy of ``df`` enriched with synthetic operational columns.

    Raises
    ------
    ValueError
        If ``'Product ID'`` is missing, ``supplier_count < 1``, or
        ``safety_stock_policy`` is unsupported.
    """
    if "Product ID" not in df.columns:
        raise ValueError("Input data must contain 'Product ID'")
    if supplier_count < 1:
        raise ValueError("supplier_count must be at least 1")
    if safety_stock_policy not in _VALID_POLICY_MODES:
        raise ValueError(
            f"safety_stock_policy must be one of {_VALID_POLICY_MODES}, got {safety_stock_policy!r}"
        )

    rng = np.random.default_rng(seed)
    products = (
        df[["Product ID"]]
        .drop_duplicates()
        .sort_values("Product ID")
        .reset_index(drop=True)
    )
    n = len(products)

    lead_times = rng.integers(2, 11, n)
    reliability = np.round(rng.uniform(0.80, 0.99, n), 2)
    unit_costs = np.round(rng.uniform(5, 500, n), 2)
    service_levels = rng.choice([0.90, 0.95, 0.98], size=n)

    if safety_stock_policy == "mixed":
        policies = rng.choice(["fixed_days", "z_score"], size=n).tolist()
    else:
        policies = [safety_stock_policy] * n

    products["supplier_id"] = [f"SUP{i:03d}" for i in rng.integers(1, supplier_count + 1, n)]
    products["lead_time_days"] = lead_times
    products["supplier_reliability_score"] = reliability
    products["lead_time_std_days"] = np.round(
        np.maximum(0.1, (1.0 - reliability) * lead_times), 2
    )
    products["minimum_order_quantity"] = rng.integers(10, 101, n)
    products["unit_cost"] = unit_costs
    products["ordering_cost"] = np.round(rng.uniform(50, 250, n), 2)
    products["annual_holding_cost_per_unit"] = np.round(
        unit_costs * rng.uniform(0.15, 0.30, n), 2
    )
    products["storage_capacity_units"] = rng.integers(100, 2001, n)
    products["safety_stock_policy"] = policies
    products["safety_days"] = rng.choice([1.0, 1.5, 2.0, 2.5, 3.0], size=n)
    products["service_level_target"] = service_levels
    products["safety_z_score"] = [
        _SERVICE_LEVEL_TO_Z[float(sl)] for sl in service_levels
    ]
    products["operational_data_is_synthetic"] = True

    generated = [c for c in products.columns if c != "Product ID"]
    clean = df.drop(columns=[c for c in generated if c in df.columns], errors="ignore")
    return clean.merge(products, on="Product ID", how="left", validate="many_to_one")


def main() -> None:
    """CLI entry point for generating the synthetic operational dataset."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, help="Path to canonical retail inventory CSV")
    parser.add_argument("--output", required=True, help="Path to write enriched operational CSV")
    parser.add_argument("--seed", type=int, default=42, help="Random seed (default: 42)")
    parser.add_argument(
        "--supplier-count", type=int, default=8,
        help="Number of synthetic suppliers to assign (default: 8)",
    )
    parser.add_argument(
        "--safety-stock-policy",
        choices=list(_VALID_POLICY_MODES),
        default="mixed",
        help="Safety-stock policy mode across products (default: mixed)",
    )
    args = parser.parse_args()
    if not Path(args.input).exists():
        raise FileNotFoundError(args.input)
    df = pd.read_csv(args.input)
    result = generate_operational_data(
        df,
        seed=args.seed,
        supplier_count=args.supplier_count,
        safety_stock_policy=args.safety_stock_policy,
    )
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    result.to_csv(args.output, index=False)
    print(
        f"Saved {len(result):,} rows ({result['Product ID'].nunique()} products) "
        f"to {args.output}. Supplier/cost/policy fields are synthetic assumptions."
    )


if __name__ == "__main__":
    main()
