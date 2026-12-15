"""Compare production-style single-image inference with saved test results."""
import argparse
import csv
from pathlib import Path

from retinal_validator import decide, load_validator


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('experiment', type=Path, help='retinal_filter experiment directory')
    args = parser.parse_args()
    validator = load_validator()
    assert decide(validator.low, validator.low, validator.high) == 'non_retinal'
    assert decide(validator.high, validator.low, validator.high) == 'retinal'
    assert decide((validator.low + validator.high) / 2, validator.low, validator.high) == 'uncertain'
    for bad in (float('nan'), float('inf'), -1.0, 2.0):
        try:
            decide(bad, validator.low, validator.high)
        except ValueError:
            pass
        else:
            raise AssertionError('Invalid score accepted')
    with (args.experiment / 'results/test_predictions.csv').open(newline='', encoding='utf-8') as f:
        rows = list(csv.DictReader(f))
    if not rows:
        raise ValueError('Empty test predictions CSV')
    mismatches, max_diff = 0, 0.0
    for row in rows:
        result = validator.validate((args.experiment / row['file']).read_bytes())
        max_diff = max(max_diff, abs(result['retinal_score'] - float(row['score'])))
        if result['status'] != row['decision']:
            mismatches += 1
            print('MISMATCH:', row['file'], row['decision'], result)
    print(f'Decision agreement: {len(rows)-mismatches}/{len(rows)}')
    print(f'Maximum absolute score difference: {max_diff:.9g}')
    if mismatches:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
