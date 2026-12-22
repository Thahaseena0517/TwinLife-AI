"""Shared training utilities: small CV hyper-parameter search and JSON model cards."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone

import numpy as np
from sklearn.calibration import calibration_curve
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import GridSearchCV, StratifiedKFold

GRID = {"max_depth": [8, 10, 12], "min_samples_leaf": [10, 20, 40], "max_features": ["sqrt", 0.5]}


def tune_forest(X, y, base_params: dict, random_state: int = 42) -> tuple[dict, float]:
    """3-fold stratified grid search on ROC-AUC; returns the best params merged into ``base_params``."""
    fixed = {k: v for k, v in base_params.items() if k not in GRID and k not in ("n_estimators", "random_state", "n_jobs")}
    search = GridSearchCV(
        RandomForestClassifier(n_estimators=150, random_state=random_state, n_jobs=-1, **fixed),
        GRID, scoring="roc_auc", cv=StratifiedKFold(3, shuffle=True, random_state=random_state), n_jobs=1, verbose=1,
    )
    search.fit(X, y)
    print(f"  Best CV ROC-AUC {search.best_score_:.4f} with {search.best_params_}")
    return {**base_params, **search.best_params_}, float(search.best_score_)


def write_model_card(name: str, path: str, features: list[str], params: dict, y_test, y_prob, extra: dict | None = None) -> str:
    prob_true, prob_pred = calibration_curve(y_test, y_prob, n_bins=10, strategy="quantile")
    card = {
        "model": name,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "algorithm": "RandomForestClassifier (scikit-learn)",
        "features": list(features),
        "params": {k: (v if isinstance(v, (int, float, str, bool, type(None), list)) else str(v)) for k, v in params.items()},
        "test_size": int(len(y_test)),
        "positive_rate": round(float(np.mean(y_test)), 4),
        "metrics": {
            "roc_auc": round(float(roc_auc_score(y_test, y_prob)), 4),
            "pr_auc": round(float(average_precision_score(y_test, y_prob)), 4),
            "brier": round(float(brier_score_loss(y_test, y_prob)), 4),
        },
        "calibration": [{"predicted": round(float(p), 4), "observed": round(float(t), 4)} for p, t in zip(prob_pred, prob_true)],
        **(extra or {}),
    }
    card_path = os.path.splitext(path)[0] + "_card.json"
    with open(card_path, "w", encoding="utf-8") as fh:
        json.dump(card, fh, indent=2)
    print(f"Model card saved to {card_path}")
    return card_path
