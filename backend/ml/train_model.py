#!/usr/bin/env python3
"""
Train HBK stock models on local dataset:
- Rupture risk classifier (logistic regression from scratch)
- Demand forecasting regressor (linear regression from scratch)
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple


def safe_float(value: float, minimum: float = -1e9, maximum: float = 1e9) -> float:
    return max(min(float(value), maximum), minimum)


def parse_date(date_str: str) -> datetime:
    try:
        return datetime.strptime(date_str[:10], "%Y-%m-%d")
    except Exception:
        return datetime.now()


def code_family(code: str) -> int:
    if not code:
        return 0
    digits = "".join(ch for ch in code if ch.isdigit())
    if len(digits) >= 3:
        return int(digits[:3])
    return 0


def load_inventory(path: Path) -> List[Dict]:
    with path.open("r", encoding="utf-8") as f:
        rows = json.load(f)
    data = []
    for row in rows:
        if not isinstance(row, list) or len(row) < 4:
            continue
        code, name, qty, date_s = row[0], row[1], row[2], row[3]
        data.append(
            {
                "code": str(code),
                "name": str(name),
                "qty": float(qty),
                "date": parse_date(str(date_s)),
                "family": code_family(str(code)),
            }
        )
    return data


def load_orders(path: Path) -> Dict[str, int]:
    if not path.exists():
        return {}
    with path.open("r", encoding="utf-8") as f:
        rows = json.load(f)
    order_count: Dict[str, int] = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        code = str(row.get("code", "")).strip()
        if not code:
            continue
        order_count[code] = order_count.get(code, 0) + 1
    return order_count


def build_training_rows(inventory: List[Dict], orders_by_code: Dict[str, int]) -> Tuple[List[List[float]], List[int], List[float]]:
    random.seed(42)
    now = datetime.now()

    x_rows: List[List[float]] = []
    y_risk: List[int] = []
    y_demand: List[float] = []

    for item in inventory:
        days_since_move = max((now - item["date"]).days, 0)
        base_qty = max(item["qty"], 0.0)
        ord_count = float(orders_by_code.get(item["code"], 0))
        family = float(item["family"])

        # Data augmentation for simple training set expansion.
        for _ in range(24):
            qty = max(base_qty + random.randint(-3, 3), 0.0)
            days = max(days_since_move + random.randint(-25, 25), 0)
            ords = max(ord_count + random.randint(0, 2), 0.0)

            is_zero = 1.0 if qty == 0 else 0.0
            is_low = 1.0 if 0 < qty <= 3 else 0.0
            old_factor = min(days / 365.0, 5.0)
            risk_score = (1.8 * is_zero) + (0.9 * is_low) + (0.35 * old_factor) + (0.25 * ords)
            risk_score += random.uniform(-0.25, 0.25)

            risk_target = 1 if risk_score > 0.95 else 0
            demand_target = max(0.0, (3.5 * ords) + (1.8 * is_low) + (4.0 * is_zero) + (0.15 * old_factor) + random.uniform(-1.2, 1.2))

            features = [
                1.0,  # bias
                safe_float(qty / 100.0),
                safe_float(days / 365.0),
                safe_float(ords / 10.0),
                safe_float(family / 1000.0),
                safe_float(is_zero),
                safe_float(is_low),
            ]
            x_rows.append(features)
            y_risk.append(risk_target)
            y_demand.append(demand_target)

    return x_rows, y_risk, y_demand


def train_logistic_regression(x_rows: List[List[float]], y_rows: List[int], lr: float = 0.002, epochs: int = 1200) -> List[float]:
    n_features = len(x_rows[0])
    w = [0.0] * n_features
    n = float(len(x_rows))

    for _ in range(epochs):
        grad = [0.0] * n_features
        for x, y in zip(x_rows, y_rows):
            z = sum(wi * xi for wi, xi in zip(w, x))
            pred = 1.0 / (1.0 + math.exp(-max(min(z, 35.0), -35.0)))
            err = pred - float(y)
            for i in range(n_features):
                grad[i] += err * x[i]
        for i in range(n_features):
            w[i] -= lr * (grad[i] / n)
    return w


def train_linear_regression(x_rows: List[List[float]], y_rows: List[float], lr: float = 0.00008, epochs: int = 1800) -> List[float]:
    n_features = len(x_rows[0])
    w = [0.0] * n_features
    n = float(len(x_rows))

    for _ in range(epochs):
        grad = [0.0] * n_features
        for x, y in zip(x_rows, y_rows):
            pred = sum(wi * xi for wi, xi in zip(w, x))
            if not math.isfinite(pred):
                pred = 0.0
            err = pred - y
            for i in range(n_features):
                grad[i] += err * x[i]
        for i in range(n_features):
            w[i] -= lr * (grad[i] / n)
    return w


def evaluate_logistic(x_rows: List[List[float]], y_rows: List[int], weights: List[float]) -> Dict[str, float]:
    tp = fp = tn = fn = 0
    for x, y in zip(x_rows, y_rows):
        z = sum(wi * xi for wi, xi in zip(weights, x))
        p = 1.0 / (1.0 + math.exp(-max(min(z, 35.0), -35.0)))
        yp = 1 if p >= 0.5 else 0
        if yp == 1 and y == 1:
            tp += 1
        elif yp == 1 and y == 0:
            fp += 1
        elif yp == 0 and y == 0:
            tn += 1
        else:
            fn += 1

    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    acc = (tp + tn) / max(tp + tn + fp + fn, 1)
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0
    return {"accuracy": round(acc, 4), "precision": round(precision, 4), "recall": round(recall, 4), "f1": round(f1, 4)}


def evaluate_linear(x_rows: List[List[float]], y_rows: List[float], weights: List[float]) -> Dict[str, float]:
    errors = []
    sq_errors = []
    for x, y in zip(x_rows, y_rows):
        pred = sum(wi * xi for wi, xi in zip(weights, x))
        if not math.isfinite(pred):
            pred = 0.0
        e = pred - y
        errors.append(abs(e))
        sq_errors.append(e * e)
    mae = sum(errors) / max(len(errors), 1)
    rmse = math.sqrt(sum(sq_errors) / max(len(sq_errors), 1))
    return {"mae": round(mae, 4), "rmse": round(rmse, 4)}


def split_dataset(x_rows: List[List[float]], y_risk: List[int], y_demand: List[float], train_ratio: float = 0.8):
    n = len(x_rows)
    idx = list(range(n))
    random.seed(7)
    random.shuffle(idx)
    split = int(n * train_ratio)
    train_idx = idx[:split]
    test_idx = idx[split:]

    def pick(source, ids):
        return [source[i] for i in ids]

    return (
        pick(x_rows, train_idx),
        pick(y_risk, train_idx),
        pick(y_demand, train_idx),
        pick(x_rows, test_idx),
        pick(y_risk, test_idx),
        pick(y_demand, test_idx),
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--inventory", required=True)
    parser.add_argument("--orders", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()

    inventory_path = Path(args.inventory)
    orders_path = Path(args.orders)
    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    inventory = load_inventory(inventory_path)
    orders_by_code = load_orders(orders_path)

    x_rows, y_risk, y_demand = build_training_rows(inventory, orders_by_code)
    x_train, y_risk_train, y_demand_train, x_test, y_risk_test, y_demand_test = split_dataset(x_rows, y_risk, y_demand)

    risk_weights = train_logistic_regression(x_train, y_risk_train)
    demand_weights = train_linear_regression(x_train, y_demand_train)

    risk_metrics = evaluate_logistic(x_test, y_risk_test, risk_weights)
    demand_metrics = evaluate_linear(x_test, y_demand_test, demand_weights)

    model_doc = {
        "meta": {
            "model_name": "HBK-Combo-RiskForecast-v1",
            "trained_at": datetime.now(timezone.utc).isoformat(),
            "training_samples": len(x_train),
            "test_samples": len(x_test),
            "features": ["bias", "qty", "days_since_move", "orders_count", "family_code_norm", "is_zero", "is_low"],
            "algo": {
                "risk": "LogisticRegressionScratch",
                "forecast": "LinearRegressionScratch",
            },
        },
        "risk_model": {"weights": risk_weights, "metrics": risk_metrics},
        "forecast_model": {"weights": demand_weights, "metrics": demand_metrics},
    }

    with output_path.open("w", encoding="utf-8") as f:
        json.dump(model_doc, f, ensure_ascii=False, indent=2)

    print(
        json.dumps(
            {
                "ok": True,
                "output": str(output_path),
                "risk_metrics": risk_metrics,
                "forecast_metrics": demand_metrics,
            }
        )
    )


if __name__ == "__main__":
    main()
