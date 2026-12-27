"""JSON stdin/stdout bridge. Keep the team's evaluation pipeline unchanged."""
import json
from pathlib import Path
import sys
from datetime import date, timedelta
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def forecast(series):
    from src.arima_forecasting import ARIMA, CANDIDATE_CONFIGS
    order = (1, 0, 0)
    assert order in CANDIDATE_CONFIGS
    results = []
    for x in series:
        model = ARIMA(x["units"], order=order).fit()
        if not model.mle_retvals["converged"]:
            raise ValueError("Fit failed for " + x["item"])
        steps = max(7, x["lead"])
        start = date.fromisoformat(x["cutoff"])
        values = [max(0, float(v)) for v in model.forecast(steps=steps)]
        targets = [str(start + timedelta(days=i+1)) for i in range(steps)]
        results.append(dict(values=values, targets=targets))
    return results


def run():
    payload = json.load(sys.stdin)
    result = forecast(payload) if sys.argv[1] == "forecast" else [decide(x) for x in payload]
    print(json.dumps(result, allow_nan=False))


def decide(x):
    import statistics as stats
    from src import inventory_formulas as inv
    policy, f, lead = x["policy"], x["prediction"], x["lead"]
    import math
    if not 1 <= lead <= 30 or len(f['values']) < max(7, lead):
        raise ValueError('Forecast horizon or lead time invalid')
    if any(not math.isfinite(n) or n < 0 for n in f['values']):
        raise ValueError('Invalid demand path')
    values = [n * (1 + x["lift"]/100) for n in f["values"]]
    sales = x["sales"]
    daily = stats.mean(values)
    safety = inv.calculate_safety_stock(
        daily, policy=inv.SafetyStockPolicy(policy["safety_stock_policy"]),
        safety_days=float(policy["safety_days"]), z_score=float(policy["safety_z_score"]),
        sigma_demand=stats.stdev(values), lead_time_days=lead,
        sigma_lead_time=float(policy["lead_time_std_days"]))
    point = inv.calculate_reorder_point(inv.expected_lead_time_demand(values, lead), safety)
    eoq = inv.calculate_eoq(daily*365, float(policy["ordering_cost"]),
                            float(policy["annual_holding_cost_per_unit"]))
    position = inv.calculate_inventory_position(x["stock"], x["pending"])
    result = inv.recommend_order_quantity(
        inventory_position=position, reorder_point=point, eoq_units=eoq,
        minimum_order_quantity=x["moq"], storage_capacity_units=x["cap"],
        on_hand_units=position)

    def health(stock, history):
        if daily == 0:
            return 0
        cover = stock / daily
        if cover < 1:
            return 2
        if cover < 2:
            return 1
        return 3 if cover >= x["limit"] and stats.mean(history[-14:]) < daily else 0

    status = health(x["stock"], sales)
    stale = f["revision"] != x["salesRevision"]
    required = daily > 0 and result["replenishment_required"] and not (x["pending"] or status == 3 or stale)
    week = [stats.mean(sales[-56:][i::7]) for i in range(7)]
    base = stats.mean(week)
    heuristic = [daily*(.65+.35*n/base if base else 1) for n in week]
    trend = []
    for i in range(14, 0, -1):
        stock = x["levels"][-1-i]
        past = health(stock, sales[:-i])
        trend.append([stock, sales[-i], int(past == 2), int(past == 3)])
    return dict(status=status, daily=daily, rate=stats.mean(f["values"]), avg=stats.mean(sales[-14:]),
                point=point, safety=safety, position=position, eoq=eoq, cover=x["stock"]/daily if daily else None,
                leadDemand=sum(values[:lead]), uplift=x["lift"], threshold=x["limit"],
                required=required, qty=result["recommended_order_quantity"] if required else 0,
                stale=stale, future=values[:7], heuristic=heuristic, trend=trend,
                generated=f["generated"], targets=f["targets"], model=f["model"],
                start=f["start"], cutoff=f["cutoff"], rawForecast=f["values"])


if __name__ == "__main__":
    run()

