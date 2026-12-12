"""Checks on the study analysis: the fit against a standard library, recovery of known weights,
and the Holm correction."""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from study import fit, holm, sigmoid  # noqa: E402


def make(n=1500, d=6, seed=1):
    rng = np.random.default_rng(seed)
    w = rng.normal(0, 1.2, d)
    X = rng.uniform(0, 1, (n, d)) - rng.uniform(0, 1, (n, d))
    y = (rng.uniform(size=n) < sigmoid(0.2 + X @ w)).astype(float)
    return X, y, w


def test_fit_matches_scikit_learn():
    from sklearn.linear_model import LogisticRegression
    X, y, _ = make()
    b, w = fit(X, y, lam=1.0)
    ref = LogisticRegression(C=1.0, tol=1e-10, max_iter=5000).fit(X, y)  # penalty 0.5*|w|^2 / C, intercept free
    assert np.allclose(w, ref.coef_[0], atol=2e-4)
    assert abs(b - ref.intercept_[0]) < 2e-4


def test_recovers_known_weights():
    X, y, w_true = make(n=20000, seed=3)
    _, w = fit(X, y, lam=1.0)
    assert np.corrcoef(w, w_true)[0, 1] > 0.99
    assert np.all(np.sign(w) == np.sign(w_true))


def test_bias_is_not_penalised():
    rng = np.random.default_rng(5)
    X = rng.normal(0, 0.01, (4000, 3))
    y = (rng.uniform(size=4000) < 0.8).astype(float)
    b, _ = fit(X, y, lam=1000.0)
    assert abs(sigmoid(b) - y.mean()) < 0.01


def test_holm():
    adj = holm(np.array([0.01, 0.04, 0.03, 0.5]))
    assert np.allclose(adj, [0.04, 0.09, 0.09, 0.5])
