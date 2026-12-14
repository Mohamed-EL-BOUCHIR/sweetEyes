"""Evaluate the SweetEyes MobileNetV2 filter. Run validation before test."""
import argparse
import csv
import hashlib
import json
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
MODEL = ROOT / 'models' / 'mobilenetv2_filter.keras'
RESULTS = ROOT / 'results'
CONFIG = RESULTS / 'filter_thresholds.json'
CLASSES = ['non_retinal', 'retinal']


def decide(scores, low, high):
    return np.where(scores >= high, 'retinal',
                    np.where(scores <= low, 'non_retinal', 'uncertain'))


def counts(labels, scores, low, high):
    decisions = decide(scores, low, high)
    return {name: {d: int(np.sum((labels == i) & (decisions == d)))
                   for d in ('retinal', 'non_retinal', 'uncertain')}
            for i, name in enumerate(CLASSES)}


def choose_thresholds(labels, scores):
    # Prefer fewer incorrect accepts, then more correct accepts.
    highs = np.arange(50, 100) / 100
    lows = np.arange(1, 50) / 100
    high = max(highs, key=lambda h: (
        -int(np.sum((labels == 0) & (scores >= h))),
        int(np.sum((labels == 1) & (scores >= h))), h))
    # Prefer fewer incorrect definite rejections, then more correct rejections.
    low = max(lows, key=lambda l: (
        -int(np.sum((labels == 1) & (scores <= l))),
        int(np.sum((labels == 0) & (scores <= l))), -l))
    return float(low), float(high)


def ratio(n, d):
    return f'{n}/{d} ({n/d:.1%})' if d else 'N/A'


def summarize(labels, scores, low, high):
    c = counts(labels, scores, low, high)
    pos, neg = c['retinal'], c['non_retinal']
    print(f'Binary accuracy at 0.50: {np.mean((scores >= .5) == labels):.2%}')
    print(f'Acceptance threshold: {high:.2f}; rejection threshold: {low:.2f}')
    print(f'{"Actual":14} {"Retinal":>9} {"Non-retinal":>13} {"Uncertain":>11}')
    for name in ('retinal', 'non_retinal'):
        r = c[name]
        print(f'{name:14} {r["retinal"]:9} {r["non_retinal"]:13} {r["uncertain"]:11}')
    print('Invalid images accepted:', ratio(neg['retinal'], sum(neg.values())))
    print('Valid images accepted:', ratio(pos['retinal'], sum(pos.values())))
    print('Valid images definitely rejected:', ratio(pos['non_retinal'], sum(pos.values())))
    print('Uncertain:', ratio(pos['uncertain'] + neg['uncertain'], len(labels)))
    print('Coverage:', ratio(len(labels) - pos['uncertain'] - neg['uncertain'], len(labels)))
    return c


def infer(split):
    from tensorflow import keras
    model = keras.models.load_model(MODEL, compile=False)
    ds = keras.utils.image_dataset_from_directory(
        ROOT / 'dataset' / split, class_names=CLASSES,
        label_mode='binary', color_mode='rgb', image_size=(224, 224),
        batch_size=16, shuffle=False)
    paths = list(ds.file_paths)
    labels, scores = [], []
    for images, _ in ds.take(1):
        model(images, training=False).numpy()
    elapsed = 0.0
    for images, y in ds:
        start = time.perf_counter()
        out = model(images, training=False).numpy()
        elapsed += time.perf_counter() - start
        if out.shape != (len(y), 1):
            raise ValueError(f'Unexpected output shape: {out.shape}')
        labels.extend(y.numpy().reshape(-1).astype(int))
        scores.extend(out.reshape(-1))
    labels, scores = np.array(labels), np.array(scores, dtype=float)
    if len(paths) != len(scores) or set(labels) != {0, 1}:
        raise ValueError('Unexpected dataset count or missing class')
    if not np.all(np.isfinite(scores) & (scores >= 0) & (scores <= 1)):
        raise ValueError('Invalid model scores')
    print(f'Average batched model inference: {1000*elapsed/len(scores):.2f} ms/image')
    return paths, labels, scores


def write_predictions(split, paths, labels, scores, low, high):
    manifest = ROOT / 'dataset_manifest.csv'
    info = {}
    if manifest.exists():
        with manifest.open(newline='', encoding='utf-8') as f:
            info = {r['file']: r for r in csv.DictReader(f)}
    rows = []
    for p, y, s, d in zip(paths, labels, scores, decide(scores, low, high)):
        relative = Path(p).relative_to(ROOT).as_posix()
        meta = info.get(relative, {})
        rows.append({'file': relative, 'actual': CLASSES[y],
                     'score': f'{s:.9f}', 'decision': d,
                     'source': meta.get('source', 'unknown'),
                     'category': meta.get('category', 'unknown')})
    output = RESULTS / f'{split}_predictions.csv'
    with output.open('w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader(); writer.writerows(rows)
    print('\nPer-source/category results (accepted / total, uncertain):')
    groups = sorted({(r['actual'], r['source'], r['category']) for r in rows})
    for group in groups:
        subset = [r for r in rows if (r['actual'], r['source'], r['category']) == group]
        accepted = sum(r['decision'] == 'retinal' for r in subset)
        uncertain = sum(r['decision'] == 'uncertain' for r in subset)
        print(' / '.join(group), ':', ratio(accepted, len(subset)), f'; uncertain={uncertain}')
    print('\nErrors and uncertain cases:')
    for r in rows:
        if r['decision'] != r['actual']:
            print(Path(r['file']).name, r['actual'], '->', r['decision'], r['score'])
    print('Saved:', output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--split', required=True, choices=['val', 'test'])
    args = parser.parse_args()
    RESULTS.mkdir(exist_ok=True)
    fingerprint = hashlib.sha256(MODEL.read_bytes()).hexdigest()
    if args.split == 'test':
        if not CONFIG.exists():
            parser.error('Evaluate validation first to select thresholds')
        config = json.loads(CONFIG.read_text())
        if config['model_sha256'] != fingerprint:
            parser.error('Model changed after threshold selection; evaluate validation again')
        low, high = config['low'], config['high']
    paths, labels, scores = infer(args.split)
    if args.split == 'val':
        low, high = choose_thresholds(labels, scores)
    c = summarize(labels, scores, low, high)
    write_predictions(args.split, paths, labels, scores, low, high)
    if args.split == 'val':
        CONFIG.write_text(json.dumps({'low': low, 'high': high,
                                      'model_sha256': fingerprint}, indent=2) + '\n')
        print('Saved proposed thresholds:', CONFIG)
        if c['retinal']['retinal'] == 0 or c['non_retinal']['retinal']:
            print('WARNING: no useful zero-false-accept operating point found on grid; review before testing.')
    print('Model size:', f'{MODEL.stat().st_size / 1024**2:.2f} MiB')


if __name__ == '__main__':
    main()
