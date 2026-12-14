#!/usr/bin/env python3
"""Prepare the SweetEyes SCRUM-59 dataset. Default: preview only."""
import argparse
import csv
import hashlib
import random
import re
import shutil
from collections import Counter
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
DATASET = ROOT / 'dataset'
DOWNLOADS = DATASET / 'downloads'
RAW = DATASET / 'raw' / 'non_retinal'
SPRINT1 = ROOT.parents[1] / 'test_data' / 'images'
SEED = 42
SPLITS = ('train', 'val', 'test')
CLASSES = ('non_retinal', 'retinal')
EXTENSIONS = {'.jpg', '.jpeg', '.png', '.bmp', '.webp', '.tif', '.tiff'}
QUOTAS = {
    'ordinary': (40, 14, 26),
    'external_eyes': (20, 7, 13),
    'oct': (15, 5, 10),
    'medical': (10, 4, 6),
    'similar_objects': (15, 5, 10),
}
HRF_PATTERN = re.compile(r'\d+_(h|dr|g)', re.I)
IDRID_PATTERN = re.compile(r'IDRiD_\d+', re.I)
OCT_PATTERN = re.compile(r'([A-Za-z0-9]+)_([A-Za-z0-9-]+)_\d+')


def images(folder):
    """Find supported files recursively in deterministic order."""
    return sorted(p for p in folder.rglob('*')
                  if p.is_file() and p.suffix.lower() in EXTENSIONS
                  and not any(x.startswith('.') or x == '__MACOSX'
                              for x in p.relative_to(folder).parts))


def sha256(path):
    digest = hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()


def fingerprint(path):
    """Decode image and compute a 64-bit difference hash."""
    with Image.open(path) as im:
        im.load()  # force decoding: opening a header alone is not enough
        if min(im.size) < 64:
            raise ValueError('image smaller than 64 pixels on one side')
        if getattr(im, 'n_frames', 1) != 1:
            raise ValueError('multi-frame image')
        small = ImageOps.exif_transpose(im).convert('L').resize(
            (9, 8), Image.Resampling.LANCZOS)
        pixels = (small.get_flattened_data() if hasattr(small, 'get_flattened_data')
                  else list(small.getdata()))
        value = 0
        for row in range(8):
            for col in range(8):
                i = row * 9 + col
                value = (value << 1) | int(pixels[i] > pixels[i + 1])
        width, height = im.size
    return sha256(path), value, width, height


def relative(path):
    return path.relative_to(ROOT).as_posix() if path.is_relative_to(ROOT) else str(path)


class Builder:
    def __init__(self):
        self.rng = random.Random(SEED)
        self.seen = []  # (sha256, dhash, original path, split)
        self.groups = set()
        self.rows = []
        self.skipped = []
        self.near_duplicates = []

    def skip(self, path, reason):
        self.skipped.append({'source_path': relative(path), 'reason': reason})

    def inspect(self, path):
        try:
            return fingerprint(path)
        except (OSError, ValueError, Image.DecompressionBombError) as e:
            self.skip(path, f'invalid image: {e}')
            return None

    def reserve(self, path):
        info = self.inspect(path)
        if info is None:
            raise RuntimeError(f'Cannot inspect reserved Sprint 1 image: {path}')
        self.seen.append((info[0], info[1], path, 'reserved'))

    def add(self, path, label, category, source, split, group=None):
        if group is not None and group in self.groups:
            self.skip(path, f'group already selected: {group}')
            return False
        info = self.inspect(path)
        if info is None:
            return False
        digest, perceptual, width, height = info
        # Reject exact duplicates, but only flag perceptual similarities.
        for old_digest, old_hash, old_path, old_split in self.seen:
            if digest == old_digest:
                self.skip(path, f'exact duplicate of {relative(old_path)}')
                return False
        for old_digest, old_hash, old_path, old_split in self.seen:
            distance = (perceptual ^ old_hash).bit_count()
            if distance <= 4:
                self.near_duplicates.append({
                    'image_a': relative(old_path), 'split_a': old_split,
                    'image_b': relative(path), 'split_b': split,
                    'hamming_distance': distance,
                    'cross_split': int(old_split != split),
                })
        self.seen.append((digest, perceptual, path, split))
        if group is not None:
            self.groups.add(group)
        # Preserve the original encoding when supported by Keras.
        suffix = path.suffix.lower()
        if suffix not in {'.jpg', '.jpeg', '.png', '.bmp'}:
            suffix = '.png'
        name = f'{source}_{category}_{len(self.rows)+1:04d}{suffix}'
        dest = DATASET / split / label / name
        self.rows.append({
            'path': path, 'source_path': relative(path), 'file': relative(dest),
            'split': split, 'label': label, 'label_id': int(label == 'retinal'),
            'source': source, 'category': category, 'group': group or '',
            'sha256': digest, 'dhash': f'{perceptual:016x}',
            'width': width, 'height': height,
        })
        return True

    def take(self, pool, count, label, category, source, split, group_fn=None):
        selected = 0
        skip_start = len(self.skipped)
        for path in pool:
            # source may be a function when raw and downloaded files are mixed.
            actual_source = source(path) if callable(source) else source
            group = group_fn(path) if group_fn else None
            if self.add(path, label, category, actual_source, split, group):
                selected += 1
                if selected == count:
                    return
        print('Rejections in this selection:')
        for row in self.skipped[skip_start:]:
            print('SKIP:', row['source_path'], row['reason'])
        raise RuntimeError(f'{source if isinstance(source,str) else category}: '
                           f'{split} needs {count}, only {selected} usable. '
                           'Add more distinct images or check the folders.')

    def shuffled(self, pool):
        pool = sorted(set(pool))
        self.rng.shuffle(pool)
        return pool


def oct_group(path):
    # Published OCTDL convention: disease_patientID_sequence.jpg.
    # Only trust that convention for files in the OCTDL download directory.
    if path.is_relative_to(DOWNLOADS / 'octdl'):
        match = OCT_PATTERN.fullmatch(path.stem)
        if not match:
            raise RuntimeError(f'Unrecognized OCTDL patient filename: {path}')
        return 'OCTDL:' + match.group(2)
    # Raw OCT images require manual provenance/patient review.
    return None


def negative_pool(category):
    # Prefer downloaded files as their dataset provenance is known.
    if category == 'ordinary':
        return images(DOWNLOADS / 'coco128' / 'images') + images(RAW / category)
    if category == 'oct':
        return images(DOWNLOADS / 'octdl') + images(RAW / category)
    return images(RAW / category)


def negative_source(path):
    if path.is_relative_to(DOWNLOADS / 'coco128'):
        return 'coco128'
    if path.is_relative_to(DOWNLOADS / 'octdl'):
        return 'octdl'
    return 'manual'


def build(excluded=None):
    b = Builder()
    excluded = excluded or set()

    def allowed(pool):
        return [p for p in pool if relative(p) not in excluded]
    reserved = images(SPRINT1)
    if not reserved:
        raise RuntimeError(f'No Sprint 1 images found at {SPRINT1}')
    reserved_names = {p.stem.lower() for p in reserved}
    for p in reserved:
        b.reserve(p)
    print(f'Reserved Sprint 1 images: {len(reserved)}')

    # The original HRF image names are 01_h.jpg, 01_dr.jpg, 01_g.jpg, etc.
    hrf = [p for p in images(DOWNLOADS)
           if HRF_PATTERN.fullmatch(p.stem)
           and not p.is_relative_to(DOWNLOADS / 'idrid')
           and not p.is_relative_to(DOWNLOADS / 'octdl')
           and not p.is_relative_to(DOWNLOADS / 'coco128')]
    if len(hrf) != 45:
        raise RuntimeError(f'Expected 45 HRF source images, found {len(hrf)}. '
                           'Check extracted folders and filenames.')
    b.take(allowed(hrf), 45, 'retinal', 'fundus', 'hrf', 'test')

    idrid = [p for p in images(DOWNLOADS / 'idrid')
             if IDRID_PATTERN.fullmatch(p.stem) and p.stem.lower() not in reserved_names]
    idrid = allowed(idrid)
    original_train = [p for p in idrid if any('training set' in x.lower() for x in p.parts)]
    original_test = [p for p in idrid if any('testing set' in x.lower() for x in p.parts)]
    print(f'IDRiD candidates: train={len(original_train)}, test={len(original_test)}')
    if len(original_train) + len(original_test) != len(idrid):
        raise RuntimeError('Some IDRiD images have an unrecognized original split folder.')
    b.take(b.shuffled(original_test), 20, 'retinal', 'fundus', 'idrid', 'test')
    train_pool = b.shuffled(original_train)
    b.take(train_pool, 35, 'retinal', 'fundus', 'idrid', 'val')
    used = {r['path'] for r in b.rows}
    b.take([p for p in train_pool if p not in used], 100,
           'retinal', 'fundus', 'idrid', 'train')

    for category, quotas in QUOTAS.items():
        pool = allowed(negative_pool(category))
        print(f'{category}: {len(pool)} candidate files')
        # Select test first, then validation and training; no file reuse.
        pool = b.shuffled(pool)
        if category == 'oct':
            # Known patient identifiers are preferred over ungrouped manual OCTs.
            pool.sort(key=lambda p: not p.is_relative_to(DOWNLOADS / 'octdl'))
        for index in (2, 1, 0):
            used = {r['path'] for r in b.rows}
            b.take([p for p in pool if p not in used], quotas[index],
                   'non_retinal', category, negative_source, SPLITS[index],
                   oct_group if category == 'oct' else None)
    return b


def write_csv(path, rows, fields):
    with path.open('x', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=fields, extrasaction='ignore')
        writer.writeheader()
        writer.writerows(rows)


def write_dataset(builder):
    manifest = ROOT / 'dataset_manifest.csv'
    skipped = ROOT / 'dataset_skipped.csv'
    if manifest.exists() or skipped.exists():
        raise RuntimeError('Existing CSV found; refusing to overwrite it.')
    for split in SPLITS:
        folder = DATASET / split
        if folder.exists() and any(p.is_file() for p in folder.rglob('*')):
            raise RuntimeError(f'{folder} is not empty; refusing to overwrite data.')
    for row in builder.rows:
        source = row['path']
        dest = ROOT / row['file']
        dest.parent.mkdir(parents=True, exist_ok=True)
        if source.suffix.lower() == dest.suffix.lower():
            shutil.copy2(source, dest)
        else:
            with Image.open(source) as im:
                ImageOps.exif_transpose(im).convert('RGB').save(dest, 'PNG')
        row['output_sha256'] = sha256(dest)
    fields = [k for k in builder.rows[0] if k != 'path']
    write_csv(manifest, builder.rows, fields)
    write_csv(skipped, builder.skipped, ['source_path', 'reason'])
    print(f'Wrote {len(builder.rows)} images, {manifest.name}, {skipped.name}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='actually copy files and write CSVs')
    parser.add_argument('--review-report', action='store_true',
                        help='write possible duplicate pairs to a review CSV even in preview mode')
    parser.add_argument('--reviewed-near-duplicates', action='store_true',
                        help='confirm manual review of flagged pairs for the current selection')
    parser.add_argument('--exclude-list', type=Path,
                        help='text file with one source path per line, relative to the script directory')
    args = parser.parse_args()
    excluded = set()
    if args.exclude_list:
        excluded = {line.strip() for line in args.exclude_list.read_text(encoding='utf-8').splitlines()
                    if line.strip() and not line.lstrip().startswith('#')}
        for name in excluded:
            candidate = ROOT / name
            if Path(name).is_absolute() or not candidate.resolve().is_relative_to(DATASET.resolve()) or not candidate.is_file():
                raise RuntimeError(f'Invalid exclusion path: {name}')
    builder = build(excluded)
    counts = Counter((r['split'], r['label']) for r in builder.rows)
    print('\nSplit        retinal   non_retinal')
    for split in SPLITS:
        print(f'{split:12} {counts[split, "retinal"]:7} {counts[split, "non_retinal"]:13}')
    print(f'Total: {len(builder.rows)}; skipped attempts: {len(builder.skipped)}')
    for row in builder.skipped[:10]:
        print('SKIP:', row['source_path'], row['reason'])
    manual_oct = sum(r['category'] == 'oct' and r['source'] == 'manual' for r in builder.rows)
    if manual_oct:
        print(f'WARNING: {manual_oct} manually sourced OCT images lack patient grouping; review provenance.')
    pairs = sorted(builder.near_duplicates,
                   key=lambda row: (-row['cross_split'], row['hamming_distance'], row['image_a'], row['image_b']))
    cross_split = sum(row['cross_split'] for row in pairs)
    print(f'Possible visual duplicate pairs: {len(pairs)} ({cross_split} across splits or reserved images)')
    if args.review_report:
        report = ROOT / 'dataset_near_duplicates.csv'
        with report.open('w', encoding='utf-8', newline='') as f:
            writer = csv.DictWriter(f, fieldnames=['image_a', 'split_a', 'image_b', 'split_b',
                                                    'hamming_distance', 'cross_split'])
            writer.writeheader()
            writer.writerows(pairs)
        print(f'Wrote review report: {report.name}')
    if args.write:
        if pairs and not args.reviewed_near_duplicates:
            raise RuntimeError('Review flagged image pairs first using --review-report. '
                               'After resolving confirmed duplicates and reviewing the resulting selection, '
                               'use --write --reviewed-near-duplicates.')
        write_dataset(builder)
    else:
        print('Preview only: no prepared images written.')
        if pairs:
            print('Use --review-report to inspect similar image pairs before writing.')
        else:
            print('Run with --write to create the dataset.')


if __name__ == '__main__':
    try:
        main()
    except RuntimeError as e:
        raise SystemExit(f'ERROR: {e}')
