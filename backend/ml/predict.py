#!/usr/bin/env python3
"""
Inference for HBK combo model:
- Predict rupture risk per item
- Forecast short-term demand
- Generate concise operational storytelling
"""

from __future__ import annotations

import argparse
import json
import math
from datetime import datetime
from pathlib import Path
from typing import Dict, List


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


def dot(a: List[float], b: List[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


def build_features(code: str, qty: float, date_s: str, orders_count: int) -> List[float]:
    days = max((datetime.now() - parse_date(date_s)).days, 0)
    fam = code_family(code)
    is_zero = 1.0 if qty == 0 else 0.0
    is_low = 1.0 if 0 < qty <= 3 else 0.0
    return [1.0, float(qty / 100.0), float(days / 365.0), float(orders_count / 10.0), float(fam / 1000.0), is_zero, is_low]


def make_story(question: str, high_risk: List[Dict], total_forecast: float, avg_risk: float) -> str:
    q = (question or "").lower()
    top = high_risk[:3]
    top_codes = ", ".join(item["code"] for item in top) if top else "aucun"
    avg_pct = round(avg_risk * 100, 1)
    total_f = int(round(total_forecast))

    if "rupture" in q or "risque" in q:
        return (
            f"Le modèle entraîné détecte un risque moyen de {avg_pct}% sur le stock analysé. "
            f"Les articles les plus exposés sont {top_codes}. "
            f"Recommandation: lancer un réapprovisionnement prioritaire sur ces références et fixer des seuils minimum dynamiques."
        )
    if "tendance" in q or "forecast" in q or "prevision" in q or "prévision" in q:
        return (
            f"La prévision court terme estime une demande totale d'environ {total_f} unités. "
            f"Le modèle signale {len(high_risk)} articles à risque élevé, dont {top_codes}. "
            "Action recommandée: aligner commandes fournisseurs et disponibilité logistique avant le prochain cycle."
        )
    return (
        f"Analyse IA entraînée terminée: risque moyen {avg_pct}%, demande prévisionnelle {total_f} unités. "
        f"Top risques: {top_codes}. "
        "Plan d'action: prioriser les articles à risque élevé, puis ajuster les volumes de commande selon la prévision."
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--inventory", required=True)
    parser.add_argument("--orders", required=True)
    parser.add_argument("--question", default="")
    args = parser.parse_args()

    model = load_json(Path(args.model), {})
    inventory = load_json(Path(args.inventory), [])
    orders = load_json(Path(args.orders), [])

    risk_w = model.get("risk_model", {}).get("weights", [])
    fc_w = model.get("forecast_model", {}).get("weights", [])
    if not risk_w or not fc_w:
        raise RuntimeError("Model weights missing. Train model first.")

    orders_by_code: Dict[str, int] = {}
    for row in orders:
        code = str(row.get("code", "")).strip() if isinstance(row, dict) else ""
        if code:
            orders_by_code[code] = orders_by_code.get(code, 0) + 1

    predictions: List[Dict] = []
    for row in inventory:
        if not isinstance(row, list) or len(row) < 4:
            continue
        code, name, qty, date_s = str(row[0]), str(row[1]), float(row[2]), str(row[3])
        features = build_features(code, qty, date_s, orders_by_code.get(code, 0))
        risk = sigmoid(dot(risk_w, features))
        forecast = max(0.0, dot(fc_w, features))
        predictions.append(
            {
                "code": code,
                "name": name,
                "qty": qty,
                "risk_score": round(risk, 4),
                "risk_label": "HIGH" if risk >= 0.45 else ("MEDIUM" if risk >= 0.3 else "LOW"),
                "forecast_qty_30d": round(forecast, 2),
            }
        )

    predictions.sort(key=lambda x: x["risk_score"], reverse=True)
    high_risk = [x for x in predictions if x["risk_label"] == "HIGH"][:10]
    total_forecast = sum(x["forecast_qty_30d"] for x in predictions)
    avg_risk = sum(x["risk_score"] for x in predictions) / max(len(predictions), 1)

    story = make_story(args.question, high_risk, total_forecast, avg_risk)
    insights = [
        f"Articles à risque élevé: {len([x for x in predictions if x['risk_label'] == 'HIGH'])}",
        f"Risque moyen du portefeuille: {round(avg_risk * 100, 1)}%",
        f"Prévision de demande (30 jours): {int(round(total_forecast))} unités",
        f"Top article à risque: {high_risk[0]['code'] if high_risk else 'N/A'}",
    ]

    print(
        json.dumps(
            {
                "success": True,
                "model": model.get("meta", {}).get("model_name", "HBK-Combo-RiskForecast"),
                "trained_at": model.get("meta", {}).get("trained_at"),
                "metrics": {
                    "risk": model.get("risk_model", {}).get("metrics", {}),
                    "forecast": model.get("forecast_model", {}).get("metrics", {}),
                },
                "story": story,
                "insights": insights,
                "top_risks": high_risk,
                "summary": {
                    "avg_risk_score": round(avg_risk, 4),
                    "total_forecast_30d": round(total_forecast, 2),
                    "high_risk_count": len([x for x in predictions if x["risk_label"] == "HIGH"]),
                },
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
