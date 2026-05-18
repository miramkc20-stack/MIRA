#!/usr/bin/env python3
"""
Train HBK stock models using scikit-learn and XGBoost:
- Risk classifier (Gradient Boosting / XGBoost)
- Demand forecaster (Random Forest Regressor)
- Anomaly detector (Isolation Forest)

Outputs versioned model artifact with metrics, feature importance, and confusion matrix.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np

try:
    from sklearn.ensemble import GradientBoostingClassifier, RandomForestRegressor, IsolationForest
    from sklearn.model_selection import train_test_split
    from sklearn.metrics import (
        accuracy_score, precision_score, recall_score, f1_score,
        confusion_matrix, mean_absolute_error, mean_squared_error,
    )
    from sklearn.preprocessing import StandardScaler
    HAS_SKLEARN = True
except ImportError:
    HAS_SKLEARN = False

try:
    from xgboost import XGBClassifier
    HAS_XGBOOST = True
except ImportError:
    HAS_XGBOOST = False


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
        if isinstance(row, dict):
            data.append({
                "code": str(row.get("code", "")),
                "name": str(row.get("name", "")),
                "qty": float(row.get("qty", 0)),
                "date": parse_date(str(row.get("date", ""))),
                "family": code_family(str(row.get("code", ""))),
                "category": str(row.get("category", "")),
            })
        elif isinstance(row, list) and len(row) >= 4:
            code, name, qty, date_s = row[0], row[1], row[2], row[3]
            data.append({
                "code": str(code),
                "name": str(name),
                "qty": float(qty),
                "date": parse_date(str(date_s)),
                "family": code_family(str(code)),
                "category": f"Cat.{str(code)[:3]}",
            })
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


FEATURE_NAMES = [
    "qty_normalized", "days_since_move", "orders_count_normalized",
    "family_code_normalized", "is_zero", "is_low", "is_critical",
    "log_qty", "days_squared",
]


def build_features(item: Dict, orders_count: int) -> List[float]:
    now = datetime.now()
    days_since_move = max((now - item["date"]).days, 0)
    qty = max(item["qty"], 0.0)
    ords = float(orders_count)
    family = float(item["family"])

    is_zero = 1.0 if qty == 0 else 0.0
    is_low = 1.0 if 0 < qty <= 3 else 0.0
    is_critical = 1.0 if 0 < qty <= 5 else 0.0
    log_qty = math.log1p(qty)
    days_squared = min((days_since_move / 365.0) ** 2, 25.0)

    return [
        safe_float(qty / 100.0),
        safe_float(days_since_move / 365.0),
        safe_float(ords / 10.0),
        safe_float(family / 1000.0),
        is_zero,
        is_low,
        is_critical,
        safe_float(log_qty),
        safe_float(days_squared),
    ]


def build_training_data(inventory: List[Dict], orders_by_code: Dict[str, int]):
    random.seed(42)
    now = datetime.now()

    X = []
    y_risk = []
    y_demand = []

    for item in inventory:
        days_since_move = max((now - item["date"]).days, 0)
        base_qty = max(item["qty"], 0.0)
        ord_count = float(orders_by_code.get(item["code"], 0))

        for _ in range(8):
            augmented_item = dict(item)
            augmented_item["qty"] = max(base_qty + random.randint(-3, 3), 0.0)
            aug_days = max(days_since_move + random.randint(-25, 25), 0)
            augmented_item["date"] = datetime.now() - __import__("datetime").timedelta(days=aug_days)
            aug_ords = max(int(ord_count) + random.randint(0, 2), 0)

            features = build_features(augmented_item, aug_ords)
            X.append(features)

            qty = augmented_item["qty"]
            is_zero = 1.0 if qty == 0 else 0.0
            is_low = 1.0 if 0 < qty <= 3 else 0.0
            old_factor = min(aug_days / 365.0, 5.0)
            risk_score = (1.8 * is_zero) + (0.9 * is_low) + (0.35 * old_factor) + (0.25 * aug_ords)
            risk_score += random.uniform(-0.25, 0.25)
            y_risk.append(1 if risk_score > 0.95 else 0)

            demand = max(0.0, (3.5 * aug_ords) + (1.8 * is_low) + (4.0 * is_zero) + (0.15 * old_factor) + random.uniform(-1.2, 1.2))
            y_demand.append(demand)

    return np.array(X), np.array(y_risk), np.array(y_demand)


def train_sklearn_models(X, y_risk, y_demand):
    X_train, X_test, yr_train, yr_test, yd_train, yd_test = train_test_split(
        X, y_risk, y_demand, test_size=0.2, random_state=42
    )

    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    if HAS_XGBOOST:
        risk_model = XGBClassifier(
            n_estimators=150,
            max_depth=6,
            learning_rate=0.1,
            random_state=42,
            use_label_encoder=False,
            eval_metric="logloss",
        )
        risk_algo = "XGBClassifier"
    else:
        risk_model = GradientBoostingClassifier(
            n_estimators=150,
            max_depth=5,
            learning_rate=0.1,
            random_state=42,
        )
        risk_algo = "GradientBoostingClassifier"

    risk_model.fit(X_train_scaled, yr_train)
    yr_pred = risk_model.predict(X_test_scaled)

    risk_metrics = {
        "accuracy": round(accuracy_score(yr_test, yr_pred), 4),
        "precision": round(precision_score(yr_test, yr_pred, zero_division=0), 4),
        "recall": round(recall_score(yr_test, yr_pred, zero_division=0), 4),
        "f1": round(f1_score(yr_test, yr_pred, zero_division=0), 4),
        "confusion_matrix": confusion_matrix(yr_test, yr_pred).tolist(),
    }

    risk_importance = dict(zip(FEATURE_NAMES, [round(float(x), 4) for x in risk_model.feature_importances_]))

    forecast_model = RandomForestRegressor(
        n_estimators=100,
        max_depth=8,
        random_state=42,
    )
    forecast_model.fit(X_train_scaled, yd_train)
    yd_pred = forecast_model.predict(X_test_scaled)

    forecast_metrics = {
        "mae": round(mean_absolute_error(yd_test, yd_pred), 4),
        "rmse": round(float(np.sqrt(mean_squared_error(yd_test, yd_pred))), 4),
    }

    forecast_importance = dict(zip(FEATURE_NAMES, [round(float(x), 4) for x in forecast_model.feature_importances_]))

    anomaly_model = IsolationForest(
        n_estimators=100,
        contamination=0.05,
        random_state=42,
    )
    anomaly_model.fit(X_train_scaled)
    anomaly_scores = anomaly_model.decision_function(X_test_scaled)
    anomaly_labels = anomaly_model.predict(X_test_scaled)
    anomaly_rate = round(float(np.mean(anomaly_labels == -1)), 4)

    return {
        "risk_model": risk_model,
        "forecast_model": forecast_model,
        "anomaly_model": anomaly_model,
        "scaler": scaler,
        "risk_metrics": risk_metrics,
        "forecast_metrics": forecast_metrics,
        "risk_importance": risk_importance,
        "forecast_importance": forecast_importance,
        "risk_algo": risk_algo,
        "anomaly_rate": anomaly_rate,
        "train_size": len(X_train),
        "test_size": len(X_test),
    }


def train_fallback_models(X, y_risk, y_demand):
    """Fallback: train from-scratch models if sklearn is unavailable."""
    n = len(X)
    split = int(n * 0.8)
    indices = list(range(n))
    random.seed(42)
    random.shuffle(indices)

    x_train = [X[i].tolist() for i in indices[:split]]
    yr_train = [int(y_risk[i]) for i in indices[:split]]
    yd_train = [float(y_demand[i]) for i in indices[:split]]
    x_test = [X[i].tolist() for i in indices[split:]]
    yr_test = [int(y_risk[i]) for i in indices[split:]]
    yd_test = [float(y_demand[i]) for i in indices[split:]]

    n_features = len(x_train[0])
    rw = [0.0] * n_features
    lr = 0.002
    for _ in range(1200):
        grad = [0.0] * n_features
        for x, y in zip(x_train, yr_train):
            z = sum(wi * xi for wi, xi in zip(rw, x))
            pred = 1.0 / (1.0 + math.exp(-max(min(z, 35.0), -35.0)))
            err = pred - float(y)
            for i in range(n_features):
                grad[i] += err * x[i]
        for i in range(n_features):
            rw[i] -= lr * (grad[i] / len(x_train))

    tp = fp = tn = fn = 0
    for x, y in zip(x_test, yr_test):
        z = sum(wi * xi for wi, xi in zip(rw, x))
        p = 1.0 / (1.0 + math.exp(-max(min(z, 35.0), -35.0)))
        yp = 1 if p >= 0.5 else 0
        if yp == 1 and y == 1: tp += 1
        elif yp == 1 and y == 0: fp += 1
        elif yp == 0 and y == 0: tn += 1
        else: fn += 1

    precision = tp / (tp + fp) if (tp + fp) else 0
    recall = tp / (tp + fn) if (tp + fn) else 0
    acc = (tp + tn) / max(tp + tn + fp + fn, 1)
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0

    fw = [0.0] * n_features
    lr2 = 0.00008
    for _ in range(1800):
        grad = [0.0] * n_features
        for x, y in zip(x_train, yd_train):
            pred = sum(wi * xi for wi, xi in zip(fw, x))
            if not math.isfinite(pred): pred = 0.0
            err = pred - y
            for i in range(n_features):
                grad[i] += err * x[i]
        for i in range(n_features):
            fw[i] -= lr2 * (grad[i] / len(x_train))

    errors = []
    for x, y in zip(x_test, yd_test):
        pred = sum(wi * xi for wi, xi in zip(fw, x))
        errors.append(abs(pred - y))
    mae = sum(errors) / max(len(errors), 1)
    rmse = math.sqrt(sum(e * e for e in errors) / max(len(errors), 1))

    return {
        "risk_weights": rw,
        "forecast_weights": fw,
        "risk_metrics": {"accuracy": round(acc, 4), "precision": round(precision, 4), "recall": round(recall, 4), "f1": round(f1, 4)},
        "forecast_metrics": {"mae": round(mae, 4), "rmse": round(rmse, 4)},
        "train_size": len(x_train),
        "test_size": len(x_test),
    }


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

    X, y_risk, y_demand = build_training_data(inventory, orders_by_code)

    if HAS_SKLEARN:
        result = train_sklearn_models(X, y_risk, y_demand)

        import pickle
        pkl_path = output_path.with_suffix(".pkl")
        with open(pkl_path, "wb") as f:
            pickle.dump({
                "risk_model": result["risk_model"],
                "forecast_model": result["forecast_model"],
                "anomaly_model": result["anomaly_model"],
                "scaler": result["scaler"],
            }, f)

        model_doc = {
            "meta": {
                "model_name": "HBK-Combo-RiskForecast-v2",
                "trained_at": datetime.now(timezone.utc).isoformat(),
                "training_samples": result["train_size"],
                "test_samples": result["test_size"],
                "features": FEATURE_NAMES,
                "algo": {
                    "risk": result["risk_algo"],
                    "forecast": "RandomForestRegressor",
                    "anomaly": "IsolationForest",
                },
                "sklearn_version": True,
                "pickle_path": str(pkl_path),
            },
            "risk_model": {
                "metrics": result["risk_metrics"],
                "feature_importance": result["risk_importance"],
            },
            "forecast_model": {
                "metrics": result["forecast_metrics"],
                "feature_importance": result["forecast_importance"],
            },
            "anomaly_model": {
                "anomaly_rate": result["anomaly_rate"],
            },
        }
    else:
        result = train_fallback_models(X, y_risk, y_demand)
        model_doc = {
            "meta": {
                "model_name": "HBK-Combo-RiskForecast-v1-fallback",
                "trained_at": datetime.now(timezone.utc).isoformat(),
                "training_samples": result["train_size"],
                "test_samples": result["test_size"],
                "features": FEATURE_NAMES,
                "algo": {
                    "risk": "LogisticRegressionScratch",
                    "forecast": "LinearRegressionScratch",
                },
                "sklearn_version": False,
            },
            "risk_model": {
                "weights": result["risk_weights"],
                "metrics": result["risk_metrics"],
            },
            "forecast_model": {
                "weights": result["forecast_weights"],
                "metrics": result["forecast_metrics"],
            },
        }

    with output_path.open("w", encoding="utf-8") as f:
        json.dump(model_doc, f, ensure_ascii=False, indent=2)

    print(json.dumps({
        "ok": True,
        "output": str(output_path),
        "sklearn": HAS_SKLEARN,
        "xgboost": HAS_XGBOOST,
        "risk_metrics": model_doc["risk_model"]["metrics"],
        "forecast_metrics": model_doc["forecast_model"]["metrics"],
    }))


if __name__ == "__main__":
    main()
