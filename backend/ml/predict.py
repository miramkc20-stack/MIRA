#!/usr/bin/env python3
"""
Inference for HBK combo model:
- Predict rupture risk per item (sklearn or fallback)
- Forecast short-term demand
- Anomaly detection
- Smart reorder recommendations
- Predictive alerting
- Generate concise operational storytelling
"""

from __future__ import annotations

import argparse
import json
import math
import pickle
from datetime import datetime
from pathlib import Path
from typing import Dict, List

import numpy as np

try:
    from sklearn.preprocessing import StandardScaler
    HAS_SKLEARN = True
except ImportError:
    HAS_SKLEARN = False


FEATURE_NAMES = [
    "qty_normalized", "days_since_move", "orders_count_normalized",
    "family_code_normalized", "is_zero", "is_low", "is_critical",
    "log_qty", "days_squared",
]


def parse_date(date_str: str) -> datetime:
    try:
        return datetime.strptime(date_str[:10], "%Y-%m-%d")
    except Exception:
        return datetime.now()


def code_family(code: str) -> int:
    digits = "".join(ch for ch in str(code) if ch.isdigit())
    return int(digits[:3]) if len(digits) >= 3 else 0


def load_json(path: Path, default):
    if not path.exists():
        return default
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def sigmoid(z: float) -> float:
    z = max(min(z, 35.0), -35.0)
    return 1.0 / (1.0 + math.exp(-z))


def dot(a, b) -> float:
    return sum(x * y for x, y in zip(a, b))


def safe_float(value, minimum=-1e9, maximum=1e9):
    return max(min(float(value), maximum), minimum)


def build_features(code: str, qty: float, date_s: str, orders_count: int) -> List[float]:
    days = max((datetime.now() - parse_date(date_s)).days, 0)
    fam = code_family(code)
    is_zero = 1.0 if qty == 0 else 0.0
    is_low = 1.0 if 0 < qty <= 3 else 0.0
    is_critical = 1.0 if 0 < qty <= 5 else 0.0
    log_qty = math.log1p(max(qty, 0))
    days_squared = min((days / 365.0) ** 2, 25.0)

    return [
        safe_float(qty / 100.0),
        safe_float(days / 365.0),
        safe_float(orders_count / 10.0),
        safe_float(fam / 1000.0),
        is_zero,
        is_low,
        is_critical,
        safe_float(log_qty),
        safe_float(days_squared),
    ]


def make_story(question: str, high_risk: List[Dict], total_forecast: float, avg_risk: float) -> str:
    q = (question or "").lower()
    top = high_risk[:3]
    top_codes = ", ".join(item["code"] for item in top) if top else "aucun"
    avg_pct = round(avg_risk * 100, 1)
    total_f = int(round(total_forecast))

    if "rupture" in q or "risque" in q:
        return (
            f"Le modele detecte un risque moyen de {avg_pct}% sur le stock analyse. "
            f"Les articles les plus exposes sont {top_codes}. "
            f"Recommandation: lancer un reapprovisionnement prioritaire sur ces references."
        )
    if "tendance" in q or "forecast" in q or "prevision" in q:
        return (
            f"La prevision court terme estime une demande totale d'environ {total_f} unites. "
            f"Le modele signale {len(high_risk)} articles a risque eleve, dont {top_codes}. "
            "Action: aligner commandes fournisseurs et disponibilite logistique."
        )
    if "anomal" in q:
        return (
            f"Analyse des anomalies: {len(high_risk)} mouvements inhabituels detectes. "
            f"Articles concernes: {top_codes}. "
            "Verifiez les mouvements suspects et validez les ecarts d'inventaire."
        )
    if "reorder" in q or "commande" in q:
        return (
            f"Recommandations de reapprovisionnement: {len(high_risk)} articles necessitent une action. "
            f"Priorites: {top_codes}. "
            "Suggestion: passer les commandes dans les 48h pour eviter les ruptures."
        )
    return (
        f"Analyse IA terminee: risque moyen {avg_pct}%, demande previsionnelle {total_f} unites. "
        f"Top risques: {top_codes}. "
        "Plan d'action: prioriser les articles a risque, ajuster les volumes de commande."
    )


def predict_sklearn(model_data, pkl_path, inventory, orders_by_code, question, mode):
    with open(pkl_path, "rb") as f:
        models = pickle.load(f)

    risk_model = models["risk_model"]
    forecast_model = models["forecast_model"]
    anomaly_model = models["anomaly_model"]
    scaler = models["scaler"]

    all_features = []
    items_info = []
    for row in inventory:
        if isinstance(row, dict):
            code = str(row.get("code", ""))
            name = str(row.get("name", ""))
            qty = float(row.get("qty", 0))
            date_s = str(row.get("date", ""))
        elif isinstance(row, list) and len(row) >= 4:
            code, name, qty, date_s = str(row[0]), str(row[1]), float(row[2]), str(row[3])
        else:
            continue

        features = build_features(code, qty, date_s, orders_by_code.get(code, 0))
        all_features.append(features)
        items_info.append({"code": code, "name": name, "qty": qty, "date": date_s})

    if not all_features:
        return {"success": True, "story": "Aucune donnee disponible.", "predictions": []}

    X = np.array(all_features)
    X_scaled = scaler.transform(X)

    risk_probs = risk_model.predict_proba(X_scaled)[:, 1]
    risk_preds = risk_model.predict(X_scaled)
    forecast_preds = forecast_model.predict(X_scaled)
    anomaly_scores = anomaly_model.decision_function(X_scaled)
    anomaly_preds = anomaly_model.predict(X_scaled)

    predictions = []
    for i, item in enumerate(items_info):
        risk = float(risk_probs[i])
        forecast = max(0.0, float(forecast_preds[i]))
        is_anomaly = int(anomaly_preds[i]) == -1
        predictions.append({
            "code": item["code"],
            "name": item["name"],
            "qty": item["qty"],
            "risk_score": round(risk, 4),
            "risk_label": "HIGH" if risk >= 0.45 else ("MEDIUM" if risk >= 0.3 else "LOW"),
            "forecast_qty_30d": round(forecast, 2),
            "is_anomaly": is_anomaly,
            "anomaly_score": round(float(anomaly_scores[i]), 4),
        })

    predictions.sort(key=lambda x: x["risk_score"], reverse=True)
    high_risk = [x for x in predictions if x["risk_label"] == "HIGH"][:10]
    total_forecast = sum(x["forecast_qty_30d"] for x in predictions)
    avg_risk = sum(x["risk_score"] for x in predictions) / max(len(predictions), 1)
    anomalies = [x for x in predictions if x["is_anomaly"]]

    if mode == "forecast":
        forecast_items = sorted(predictions, key=lambda x: x["forecast_qty_30d"], reverse=True)[:30]
        return {
            "success": True,
            "forecasts": forecast_items,
            "totalForecast30d": round(total_forecast, 2),
        }

    if mode == "anomalies":
        return {
            "success": True,
            "anomalies": [
                {
                    "code": a["code"],
                    "description": a["name"],
                    "anomalyType": "unusual_pattern",
                    "severity": "high" if a["anomaly_score"] < -0.2 else "medium",
                    "anomalyScore": a["anomaly_score"],
                    "stockValue": a["qty"],
                    "physicalStock": a["qty"],
                }
                for a in anomalies[:20]
            ],
            "totalAnomalies": len(anomalies),
        }

    if mode == "reorder":
        reorder_items = [p for p in predictions if p["qty"] <= 3]
        reorder_items.sort(key=lambda x: x["risk_score"], reverse=True)
        return {
            "success": True,
            "recommendations": [
                {
                    "code": r["code"],
                    "name": r["name"],
                    "currentQty": r["qty"],
                    "suggestedReorderQty": max(5, int(r["forecast_qty_30d"] * 1.5)),
                    "urgency": "immediate" if r["qty"] == 0 else ("urgent" if r["qty"] <= 1 else "planned"),
                    "riskScore": r["risk_score"],
                    "reason": "Rupture" if r["qty"] == 0 else "Stock critique",
                }
                for r in reorder_items[:30]
            ],
        }

    if mode == "predictive":
        at_risk = [p for p in predictions if p["qty"] > 0 and p["qty"] <= 10 and p["risk_score"] >= 0.3]
        at_risk.sort(key=lambda x: x["risk_score"], reverse=True)
        return {
            "success": True,
            "predictions": [
                {
                    "code": p["code"],
                    "name": p["name"],
                    "currentQty": p["qty"],
                    "predictedStockoutDays": max(1, int(p["qty"] / max(p["forecast_qty_30d"] / 30, 0.1))),
                    "confidence": min(95, int(p["risk_score"] * 100 + 10)),
                    "riskLevel": p["risk_label"].lower(),
                }
                for p in at_risk[:25]
            ],
        }

    story = make_story(question, high_risk, total_forecast, avg_risk)
    insights = [
        f"Articles a risque eleve: {len([x for x in predictions if x['risk_label'] == 'HIGH'])}",
        f"Risque moyen du portefeuille: {round(avg_risk * 100, 1)}%",
        f"Prevision de demande (30 jours): {int(round(total_forecast))} unites",
        f"Anomalies detectees: {len(anomalies)}",
        f"Top article a risque: {high_risk[0]['code'] if high_risk else 'N/A'}",
    ]

    return {
        "success": True,
        "model": model_data.get("meta", {}).get("model_name", "HBK-Combo-v2"),
        "trained_at": model_data.get("meta", {}).get("trained_at"),
        "metrics": {
            "risk": model_data.get("risk_model", {}).get("metrics", {}),
            "forecast": model_data.get("forecast_model", {}).get("metrics", {}),
        },
        "feature_importance": {
            "risk": model_data.get("risk_model", {}).get("feature_importance", {}),
            "forecast": model_data.get("forecast_model", {}).get("feature_importance", {}),
        },
        "story": story,
        "insights": insights,
        "top_risks": high_risk,
        "anomalies": anomalies[:5],
        "summary": {
            "avg_risk_score": round(avg_risk, 4),
            "total_forecast_30d": round(total_forecast, 2),
            "high_risk_count": len([x for x in predictions if x["risk_label"] == "HIGH"]),
            "anomaly_count": len(anomalies),
        },
    }


def predict_fallback(model_data, inventory, orders_by_code, question, mode):
    risk_w = model_data.get("risk_model", {}).get("weights", [])
    fc_w = model_data.get("forecast_model", {}).get("weights", [])

    predictions = []
    for row in inventory:
        if isinstance(row, dict):
            code = str(row.get("code", ""))
            name = str(row.get("name", ""))
            qty = float(row.get("qty", 0))
            date_s = str(row.get("date", ""))
        elif isinstance(row, list) and len(row) >= 4:
            code, name, qty, date_s = str(row[0]), str(row[1]), float(row[2]), str(row[3])
        else:
            continue

        features = build_features(code, qty, date_s, orders_by_code.get(code, 0))

        if risk_w:
            used_features = features[:len(risk_w)] if len(features) > len(risk_w) else features + [0.0] * (len(risk_w) - len(features))
            risk = sigmoid(dot(risk_w, used_features))
        else:
            risk = 0.5 if qty == 0 else (0.3 if qty <= 3 else 0.1)

        if fc_w:
            used_features_fc = features[:len(fc_w)] if len(features) > len(fc_w) else features + [0.0] * (len(fc_w) - len(features))
            forecast = max(0.0, dot(fc_w, used_features_fc))
        else:
            forecast = max(0.0, 3.0 - qty * 0.5)

        predictions.append({
            "code": code,
            "name": name,
            "qty": qty,
            "risk_score": round(risk, 4),
            "risk_label": "HIGH" if risk >= 0.45 else ("MEDIUM" if risk >= 0.3 else "LOW"),
            "forecast_qty_30d": round(forecast, 2),
            "is_anomaly": False,
            "anomaly_score": 0,
        })

    predictions.sort(key=lambda x: x["risk_score"], reverse=True)
    high_risk = [x for x in predictions if x["risk_label"] == "HIGH"][:10]
    total_forecast = sum(x["forecast_qty_30d"] for x in predictions)
    avg_risk = sum(x["risk_score"] for x in predictions) / max(len(predictions), 1)

    story = make_story(question, high_risk, total_forecast, avg_risk)
    insights = [
        f"Articles a risque eleve: {len([x for x in predictions if x['risk_label'] == 'HIGH'])}",
        f"Risque moyen: {round(avg_risk * 100, 1)}%",
        f"Prevision de demande (30j): {int(round(total_forecast))} unites",
    ]

    return {
        "success": True,
        "model": model_data.get("meta", {}).get("model_name", "HBK-Fallback"),
        "trained_at": model_data.get("meta", {}).get("trained_at"),
        "metrics": {
            "risk": model_data.get("risk_model", {}).get("metrics", {}),
            "forecast": model_data.get("forecast_model", {}).get("metrics", {}),
        },
        "story": story,
        "insights": insights,
        "top_risks": high_risk,
        "summary": {
            "avg_risk_score": round(avg_risk, 4),
            "total_forecast_30d": round(total_forecast, 2),
            "high_risk_count": len([x for x in predictions if x["risk_label"] == "HIGH"]),
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--inventory", required=True)
    parser.add_argument("--orders", required=True)
    parser.add_argument("--question", default="")
    parser.add_argument("--mode", default="analyze")
    args = parser.parse_args()

    model_path = Path(args.model)
    model_data = load_json(model_path, {})
    inventory = load_json(Path(args.inventory), [])
    orders = load_json(Path(args.orders), [])

    orders_by_code: Dict[str, int] = {}
    for row in orders:
        code = str(row.get("code", "")).strip() if isinstance(row, dict) else ""
        if code:
            orders_by_code[code] = orders_by_code.get(code, 0) + 1

    is_sklearn = model_data.get("meta", {}).get("sklearn_version", False)
    pkl_path = model_data.get("meta", {}).get("pickle_path", "")

    if is_sklearn and pkl_path and Path(pkl_path).exists() and HAS_SKLEARN:
        result = predict_sklearn(model_data, pkl_path, inventory, orders_by_code, args.question, args.mode)
    else:
        result = predict_fallback(model_data, inventory, orders_by_code, args.question, args.mode)

    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
