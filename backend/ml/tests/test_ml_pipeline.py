#!/usr/bin/env python3
"""
Unit tests for the HBK ML pipeline.
Tests cover: feature engineering, model training, prediction, and output validation.
"""

import json
import math
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from train_model import (
    safe_float,
    parse_date,
    code_family,
    build_features,
    build_training_data,
    load_inventory,
    load_orders,
    FEATURE_NAMES,
)

from predict import (
    sigmoid,
    dot,
    build_features as predict_build_features,
    make_story,
)


class TestFeatureEngineering(unittest.TestCase):
    def test_safe_float_clamps(self):
        self.assertEqual(safe_float(5.0, 0.0, 10.0), 5.0)
        self.assertEqual(safe_float(-100.0, 0.0, 10.0), 0.0)
        self.assertEqual(safe_float(100.0, 0.0, 10.0), 10.0)
        self.assertEqual(safe_float(float('inf'), -1e9, 1e9), 1e9)

    def test_parse_date_valid(self):
        from datetime import datetime
        d = parse_date("2025-08-15")
        self.assertEqual(d.year, 2025)
        self.assertEqual(d.month, 8)
        self.assertEqual(d.day, 15)

    def test_parse_date_invalid_returns_now(self):
        from datetime import datetime
        d = parse_date("invalid-date")
        self.assertEqual(d.year, datetime.now().year)

    def test_code_family(self):
        self.assertEqual(code_family("705H170187"), 705)
        self.assertEqual(code_family("538Y030905"), 538)
        self.assertEqual(code_family("AB"), 0)
        self.assertEqual(code_family(""), 0)

    def test_build_features_returns_correct_length(self):
        from datetime import datetime
        item = {
            "code": "705H170187",
            "name": "TEST ARTICLE",
            "qty": 5.0,
            "date": datetime(2025, 8, 15),
            "family": 705,
            "category": "Cat.705",
        }
        features = build_features(item, 3)
        self.assertEqual(len(features), len(FEATURE_NAMES))
        self.assertEqual(len(features), 9)

    def test_build_features_zero_qty(self):
        from datetime import datetime
        item = {
            "code": "100A000001",
            "name": "ZERO ITEM",
            "qty": 0.0,
            "date": datetime(2025, 1, 1),
            "family": 100,
            "category": "Cat.100",
        }
        features = build_features(item, 0)
        self.assertEqual(features[4], 1.0)  # is_zero
        self.assertEqual(features[5], 0.0)  # is_low
        self.assertEqual(features[7], 0.0)  # log_qty of 0 -> log1p(0) = 0

    def test_build_features_low_qty(self):
        from datetime import datetime
        item = {
            "code": "200B000001",
            "name": "LOW ITEM",
            "qty": 2.0,
            "date": datetime(2025, 6, 1),
            "family": 200,
            "category": "Cat.200",
        }
        features = build_features(item, 1)
        self.assertEqual(features[4], 0.0)  # is_zero
        self.assertEqual(features[5], 1.0)  # is_low
        self.assertEqual(features[6], 1.0)  # is_critical (qty <= 5)

    def test_feature_names_count(self):
        self.assertEqual(len(FEATURE_NAMES), 9)
        self.assertIn("qty_normalized", FEATURE_NAMES)
        self.assertIn("is_zero", FEATURE_NAMES)
        self.assertIn("log_qty", FEATURE_NAMES)


class TestPredictFunctions(unittest.TestCase):
    def test_sigmoid_bounds(self):
        self.assertAlmostEqual(sigmoid(0), 0.5, places=5)
        self.assertGreater(sigmoid(10), 0.99)
        self.assertLess(sigmoid(-10), 0.01)
        self.assertAlmostEqual(sigmoid(100), 1.0, places=5)
        self.assertAlmostEqual(sigmoid(-100), 0.0, places=5)

    def test_dot_product(self):
        self.assertEqual(dot([1, 2, 3], [4, 5, 6]), 32)
        self.assertEqual(dot([0, 0], [1, 1]), 0)
        self.assertAlmostEqual(dot([0.5, 0.5], [2.0, 3.0]), 2.5)

    def test_predict_build_features(self):
        features = predict_build_features("705H170187", 5.0, "2025-08-15", 2)
        self.assertEqual(len(features), 9)
        self.assertIsInstance(features[0], float)

    def test_make_story_rupture(self):
        risks = [{"code": "AAA"}, {"code": "BBB"}]
        story = make_story("analyse des ruptures", risks, 1000.0, 0.45)
        self.assertIn("risque moyen", story)
        self.assertIn("AAA", story)

    def test_make_story_forecast(self):
        risks = [{"code": "CCC"}]
        story = make_story("prevision demande", risks, 5000.0, 0.3)
        self.assertIn("prevision court terme", story)

    def test_make_story_empty_risks(self):
        story = make_story("analyse", [], 0.0, 0.0)
        self.assertIn("aucun", story)


class TestDataLoading(unittest.TestCase):
    def test_load_inventory_dict_format(self):
        with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False) as f:
            json.dump([
                {"code": "AAA111", "name": "Test", "qty": 5, "date": "2025-01-01"},
                {"code": "BBB222", "name": "Test2", "qty": 0, "date": "2025-06-01"},
            ], f)
            f.flush()
            inventory = load_inventory(Path(f.name))
        self.assertEqual(len(inventory), 2)
        self.assertEqual(inventory[0]["code"], "AAA111")
        self.assertEqual(inventory[1]["qty"], 0.0)
        os.unlink(f.name)

    def test_load_inventory_list_format(self):
        with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False) as f:
            json.dump([
                ["AAA111", "Test Article", 10, "2025-01-01"],
            ], f)
            f.flush()
            inventory = load_inventory(Path(f.name))
        self.assertEqual(len(inventory), 1)
        self.assertEqual(inventory[0]["code"], "AAA111")
        self.assertEqual(inventory[0]["qty"], 10.0)
        os.unlink(f.name)

    def test_load_orders_counts(self):
        with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False) as f:
            json.dump([
                {"code": "AAA", "qty": 1},
                {"code": "AAA", "qty": 2},
                {"code": "BBB", "qty": 1},
            ], f)
            f.flush()
            orders = load_orders(Path(f.name))
        self.assertEqual(orders["AAA"], 2)
        self.assertEqual(orders["BBB"], 1)
        os.unlink(f.name)

    def test_load_orders_missing_file(self):
        orders = load_orders(Path("/nonexistent/path.json"))
        self.assertEqual(orders, {})


class TestTrainingPipeline(unittest.TestCase):
    def test_build_training_data_shapes(self):
        from datetime import datetime
        inventory = [
            {"code": "AAA111", "name": "T1", "qty": 0, "date": datetime(2025, 1, 1), "family": 100, "category": "Cat.100"},
            {"code": "BBB222", "name": "T2", "qty": 5, "date": datetime(2025, 6, 1), "family": 200, "category": "Cat.200"},
        ]
        orders = {"AAA111": 3}
        X, y_risk, y_demand = build_training_data(inventory, orders)

        self.assertEqual(X.shape[0], y_risk.shape[0])
        self.assertEqual(X.shape[0], y_demand.shape[0])
        self.assertEqual(X.shape[1], 9)
        self.assertGreater(len(X), len(inventory))  # augmentation

    def test_risk_labels_binary(self):
        from datetime import datetime
        inventory = [
            {"code": "AAA", "name": "T", "qty": 0, "date": datetime(2025, 1, 1), "family": 100, "category": "Cat.100"},
        ]
        _, y_risk, _ = build_training_data(inventory, {})
        unique = set(y_risk.tolist())
        self.assertTrue(unique.issubset({0, 1}))

    def test_demand_non_negative(self):
        from datetime import datetime
        inventory = [
            {"code": "AAA", "name": "T", "qty": 10, "date": datetime(2025, 1, 1), "family": 100, "category": "Cat.100"},
        ]
        _, _, y_demand = build_training_data(inventory, {})
        self.assertTrue(all(d >= 0 for d in y_demand))


class TestModelArtifact(unittest.TestCase):
    def test_model_json_structure(self):
        model_path = Path(__file__).resolve().parent.parent / "artifacts" / "combo_model.json"
        if not model_path.exists():
            self.skipTest("combo_model.json not found (run train_model.py first)")

        with open(model_path) as f:
            model = json.load(f)

        self.assertIn("meta", model)
        self.assertIn("risk_model", model)
        self.assertIn("forecast_model", model)

        meta = model["meta"]
        self.assertIn("model_name", meta)
        self.assertIn("trained_at", meta)
        self.assertIn("features", meta)
        self.assertIn("algo", meta)

        risk = model["risk_model"]
        self.assertIn("metrics", risk)
        risk_m = risk["metrics"]
        self.assertIn("accuracy", risk_m)
        self.assertIn("precision", risk_m)
        self.assertIn("recall", risk_m)
        self.assertIn("f1", risk_m)

        if meta.get("sklearn_version"):
            self.assertIn("feature_importance", risk)
            self.assertIn("confusion_matrix", risk_m)

    def test_model_metrics_reasonable(self):
        model_path = Path(__file__).resolve().parent.parent / "artifacts" / "combo_model.json"
        if not model_path.exists():
            self.skipTest("combo_model.json not found")

        with open(model_path) as f:
            model = json.load(f)

        risk_m = model["risk_model"]["metrics"]
        self.assertGreater(risk_m["accuracy"], 0.7)
        self.assertGreater(risk_m["precision"], 0.5)
        self.assertGreater(risk_m["recall"], 0.5)
        self.assertGreater(risk_m["f1"], 0.5)
        self.assertLessEqual(risk_m["accuracy"], 1.0)

        forecast_m = model["forecast_model"]["metrics"]
        self.assertGreater(forecast_m["mae"], 0)
        self.assertGreater(forecast_m["rmse"], 0)
        self.assertLess(forecast_m["mae"], 10)


if __name__ == "__main__":
    unittest.main()
