#!/usr/bin/env python3
"""Independent check of the page's hole positions with a transfer-matrix model.

Usage: python3 tools/tmm_check.py designs.json [--tr 0.71] [--lossless]
(designs.json from: node tools/export-designs.js > designs.json)

Each design, as the page calculated it, is built as a 1-D acoustic network:
a cylindrical bore with wall (visco-thermal) losses, tone holes as T-sections
with shunt and series length corrections, and a radiating open bottom end. The
playing frequency of each fingering is the impedance minimum seen from the
acoustic top, where the page's embouchure correction places the top of the air
column. The window or embouchure itself is not modelled (it is the length the
page adds above the opening), so the top is first moved until the bottom
note (all holes closed) is in tune, as a maker trims the length; the other
notes are then reported in cents from their targets.

Models used:
- bore losses: Keefe, JASA 75 (1984), large-radius approximation
- tone holes: series length ta and inner length ti from Dubos et al., Acta
  Acustica 85 (1999) and Nederveen (1998); matching length tm from Keefe,
  JASA 88 (1990); radiation length tr = TR x hole radius (0.61 unflanged ..
  0.82 flanged; default 0.71)
- bottom end: Levine & Schwinger, Phys. Rev. 73 (1948): 0.6133 x radius

Requires numpy and scipy.
"""
import argparse
import json

import numpy as np
from scipy.optimize import brentq

RHO = 1.184      # kg/m^3, air at 25 C
ETA = 1.85e-5    # Pa s, viscosity
END = 0.6133     # bottom end correction / bore radius


class Model:
    def __init__(self, tr=0.71, lossless=False):
        self.tr = tr                # hole radiation correction / hole radius
        self.lossless = lossless

    def gamma(self, w, a, c):
        """propagation constant of a cylinder of radius a (e^{jwt} convention)"""
        e = 0.0 if self.lossless else 1.045 / (a * np.sqrt(RHO * w / ETA))
        return w / c * e + 1j * w / c * (1 + e)

    def tube(self, w, length, a, c):
        g = self.gamma(w, a, c) * length
        z0 = RHO * c / (np.pi * a * a)
        return np.array([[np.cosh(g), z0 * np.sinh(g)], [np.sinh(g) / z0, np.cosh(g)]])

    def hole(self, w, b, a, t, c, is_open):
        """T-section of a side hole of radius b, height t, in a bore of radius a"""
        k = w / c
        d = b / a
        zh = RHO * c / (np.pi * b * b)
        z0 = RHO * c / (np.pi * a * a)
        ti = b * (0.82 - 0.193 * d - 1.09 * d**2 + 1.27 * d**3 - 0.71 * d**4)
        if is_open:
            ta = -b * d * d / (1.78 / np.tanh(1.84 * t / b) + 0.940 + 0.540 * d + 0.285 * d * d)
            tm = b * d * (1 + 0.207 * d**3) / 8
            zr = 1j * k * self.tr * b + 0.25 * (k * b) ** 2
            zin = (zr + 1j * np.tan(k * t)) / (1 + 1j * zr * np.tan(k * t))
            zs = zh * (zin + 1j * k * (ti + tm))
        else:   # covered by a finger: a closed side branch
            ta = -b * d * d / (1.78 * np.tanh(1.84 * t / b) + 0.940 + 0.540 * d + 0.285 * d * d)
            zs = zh * (1j * k * ti - 1j / np.tan(k * t))
        half = np.array([[1, 1j * z0 * k * ta / 2], [0, 1]])
        return half @ np.array([[1, 0], [1 / zs, 1]]) @ half

    def zin(self, f, des, open_holes, top_shift):
        """input impedance at the acoustic top, moved up by top_shift mm"""
        w = 2 * np.pi * f
        a = des['bore'] / 2000
        c = des['c']
        t = des['wall'] / 1000
        m = np.eye(2)
        x = -top_shift / 1000
        for p, i in sorted((p / 1000, i) for i, p in enumerate(des['pos']) if des['holeD'][i] > 0):
            m = m @ self.tube(w, p - x, a, c) @ self.hole(w, des['holeD'][i] / 2000, a, t, c, i in open_holes)
            x = p
        m = m @ self.tube(w, des['tubeLength'] / 1000 - x, a, c)
        k = w / c
        zr = RHO * c / (np.pi * a * a) * (0.25 * (k * a) ** 2 + 1j * k * END * a)
        return (m[0, 0] * zr + m[0, 1]) / (m[1, 0] * zr + m[1, 1])

    def resonance(self, f0, des, open_holes, top_shift):
        """the impedance minimum nearest to f0 (Im Z crosses zero upwards)"""
        g = lambda f: self.zin(f, des, open_holes, top_shift).imag
        fs = np.geomspace(f0 * 0.8, f0 * 1.25, 160)
        v = [g(f) for f in fs]
        roots = [brentq(g, fs[j], fs[j + 1]) for j in range(len(fs) - 1) if v[j] < 0 < v[j + 1]]
        if not roots:
            raise ValueError(f'no resonance near {f0:.1f} Hz')
        return min(roots, key=lambda r: abs(np.log(r / f0)))

    def tune_top(self, des, target):
        """top shift (mm) that puts the all-closed note on target"""
        return brentq(lambda s: cents(self.resonance(target, des, set(), s), target), -25, 25)


def cents(f, ref):
    return 1200 * np.log2(f / ref)


def fingerings():
    """note index -> open holes (0 top .. 6 bottom, 1 the thumb hole); 7 = all closed.
    Hole i sounds with every hole below it open; the top hole sounds with the
    thumb hole closed, as the page places it."""
    f = {7: set()}
    for i in range(6, 0, -1):
        f[i] = set(range(i, 7))
    f[0] = {0} | set(range(2, 7))
    return f


def check(model, des):
    fing = fingerings()
    target = des['freqs']
    shift = model.tune_top(des, target[7])
    untuned = cents(model.resonance(target[7], des, fing[7], 0), target[7])
    devs = [cents(model.resonance(target[i], des, fing[i], shift), target[i])
            for i in range(7) if des['holeD'][i] > 0]
    return untuned, shift, devs


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('designs')
    ap.add_argument('--tr', type=float, default=0.71, help='hole radiation correction / hole radius')
    ap.add_argument('--lossless', action='store_true', help='leave out the bore wall losses')
    args = ap.parse_args()
    model = Model(args.tr, args.lossless)
    print('cents from target; bottom note as calculated, top shift that tunes it, then holes with it tuned')
    print(f"{'design':18s} {'bottom':>6s} {'shift':>7s}   holes 6..0 (bottom to top, hole 1 = thumb)")
    for des in json.load(open(args.designs)):
        untuned, shift, devs = check(model, des)
        holes = ' '.join(f'{d:+4.0f}' for d in reversed(devs))
        print(f"{des['name']:18s} {untuned:+6.0f} {shift:+6.1f}mm   {holes}")


if __name__ == '__main__':
    main()
