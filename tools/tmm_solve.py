#!/usr/bin/env python3
"""Places the holes with the transfer-matrix model of tmm_check.py so that every
note is exactly in tune, and prints how far that is from the page's positions.

Usage: python3 tools/tmm_solve.py designs.json [--tr 0.71] [--lossless]

The hole sizes, the bore and the bottom end stay as the page has them; the top
is moved to tune the bottom note, then each hole, bottom up, is moved until its
note is in tune. A few sweeps settle the small effect of the closed holes above.
Slow: 10-15 seconds per design.
"""
import argparse
import copy
import json
import os
import sys

from scipy.optimize import brentq

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tmm_check import Model, cents, fingerings  # noqa: E402

SWEEPS = 4


def solve(model, des):
    d = copy.deepcopy(des)
    fing = fingerings()
    target = d['freqs']
    holes = [i for i in range(6, -1, -1) if d['holeD'][i] > 0]
    for _ in range(SWEEPS):
        shift = model.tune_top(d, target[7])
        for i in holes:
            def err(p):
                d['pos'][i] = p
                return cents(model.resonance(target[i], d, fing[i], shift), target[i])
            p0 = d['pos'][i]
            d['pos'][i] = brentq(err, p0 - 25, p0 + 25)
    return d


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('designs')
    ap.add_argument('--tr', type=float, default=0.71, help='hole radiation correction / hole radius')
    ap.add_argument('--lossless', action='store_true', help='leave out the bore wall losses')
    args = ap.parse_args()
    model = Model(args.tr, args.lossless)
    print('exact position minus page position, mm (negative: the hole belongs higher, towards the top)')
    print(f"{'design':18s} holes 6..0 (bottom to top, hole 1 = thumb)")
    for des in json.load(open(args.designs)):
        exact = solve(model, des)
        diff = [exact['pos'][i] - des['pos'][i] for i in range(6, -1, -1) if des['holeD'][i] > 0]
        print(f"{des['name']:18s} " + ' '.join(f'{x:+5.1f}' for x in diff), flush=True)


if __name__ == '__main__':
    main()
