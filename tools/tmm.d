/**
 * Transfer-matrix model of a whistle or flute: the shared part of
 * tmm_check.d and tmm_solve.d (D versions of tmm_check.py and tmm_solve.py,
 * giving the same results). Standard library only; rdmd finds this module
 * next to the scripts.
 *
 * A design (from export-designs.js) is built as a 1-D acoustic network: a
 * cylindrical bore with wall (visco-thermal) losses, tone holes as T-sections
 * with shunt and series length corrections, and a radiating open bottom end.
 * The playing frequency of a fingering is the impedance minimum seen from the
 * acoustic top.
 *
 * Models used:
 * - bore losses: Keefe, JASA 75 (1984), large-radius approximation
 * - tone holes: series length ta and inner length ti from Dubos et al., Acta
 *   Acustica 85 (1999) and Nederveen (1998); matching length tm from Keefe,
 *   JASA 88 (1990); radiation length tr = TR x hole radius (0.61 unflanged ..
 *   0.82 flanged; default 0.71)
 * - bottom end: Levine & Schwinger, Phys. Rev. 73 (1948): 0.6133 x radius
 */
module tmm;

import std.algorithm : map, sort, minElement;
import std.array : array;
import std.complex : Complex, complex;
import std.conv : to;
import std.exception : enforce;
import std.file : readText;
import std.format : format;
import std.json : JSONValue, JSONType, parseJSON;
import std.math : PI_R = PI, sqrt, log, log2, pow, cos, sin, cosh, sinh, tan, tanh, abs;
import std.numeric : findRoot;

alias C = Complex!double;
enum double PI = PI_R;   // double, so that complex results stay Complex!double

enum RHO = 1.184;      // kg/m^3, air at 25 C
enum ETA = 1.85e-5;    // Pa s, viscosity
enum END = 0.6133;     // bottom end correction / bore radius
enum HOLES = 7;

/// A design as export-designs.js writes it: lengths in mm, positions from the
/// acoustic top, holes 0..6 from the top (1 is the thumb hole).
struct Design {
	string name;
	double bore, wall, c, tubeLength;   // c in m/s
	double[] holeD, freqs, pos;         // freqs: 7 holes, then the end note

	Design dup() const {
		return Design(name, bore, wall, c, tubeLength, holeD.dup, freqs.dup, pos.dup);
	}
}

private double num(const JSONValue v) {
	switch (v.type) {
		case JSONType.float_: return v.floating;
		case JSONType.integer: return v.integer;
		case JSONType.uinteger: return v.uinteger;
		default: throw new Exception("number expected, got " ~ v.toString);
	}
}

private double[] nums(const JSONValue v) { return v.array.map!num.array; }

Design[] loadDesigns(string path) {
	Design[] result;
	foreach (d; parseJSON(readText(path)).array)
		result ~= Design(d["name"].str, num(d["bore"]), num(d["wall"]), num(d["c"]), num(d["tubeLength"]),
			nums(d["holeD"]), nums(d["freqs"]), nums(d["pos"]));
	return result;
}

/// 2x2 complex transfer matrix [[a, b], [c, d]]
struct Matrix {
	C a, b, c, d;

	static Matrix identity() { return Matrix(C(1, 0), C(0, 0), C(0, 0), C(1, 0)); }

	Matrix opBinary(string op : "*")(const Matrix m) const {
		return Matrix(a * m.a + b * m.c, a * m.b + b * m.d, c * m.a + d * m.c, c * m.b + d * m.d);
	}
}

private C ccosh(C z) { return C(cosh(z.re) * cos(z.im), sinh(z.re) * sin(z.im)); }
private C csinh(C z) { return C(sinh(z.re) * cos(z.im), cosh(z.re) * sin(z.im)); }
private C j(double x) { return C(0, x); }

/// Open holes for each note: index 0..6 is the note of that hole, 7 the end
/// note (all closed). Hole i sounds with every hole below it open; the top
/// hole sounds with the thumb hole closed, as the page places it.
bool[HOLES][HOLES + 1] fingerings() {
	bool[HOLES][HOLES + 1] f;
	foreach (i; 1 .. HOLES)
		foreach (h; i .. HOLES) f[i][h] = true;
	f[0][0] = true;
	foreach (h; 2 .. HOLES) f[0][h] = true;
	return f;
}

double cents(double f, double reference) { return 1200 * log2(f / reference); }

struct Model {
	double tr = 0.71;        // hole radiation correction / hole radius
	bool lossless = false;

	/// propagation constant of a cylinder of radius a (e^{jwt} convention)
	C gamma(double w, double a, double c) const {
		immutable e = lossless ? 0.0 : 1.045 / (a * sqrt(RHO * w / ETA));
		return C(w / c * e, w / c * (1 + e));
	}

	Matrix tube(double w, double length, double a, double c) const {
		immutable g = gamma(w, a, c) * length;
		immutable z0 = RHO * c / (PI * a * a);
		return Matrix(ccosh(g), csinh(g) * z0, csinh(g) / z0, ccosh(g));
	}

	/// T-section of a side hole of radius b, height t, in a bore of radius a
	Matrix hole(double w, double b, double a, double t, double c, bool isOpen) const {
		immutable k = w / c, d = b / a;
		immutable zh = RHO * c / (PI * b * b), z0 = RHO * c / (PI * a * a);
		immutable ti = b * (0.82 - 0.193 * d - 1.09 * d ^^ 2 + 1.27 * d ^^ 3 - 0.71 * d ^^ 4);
		double ta;
		C zs;
		if (isOpen) {
			ta = -b * d * d / (1.78 / tanh(1.84 * t / b) + 0.940 + 0.540 * d + 0.285 * d * d);
			immutable tm = b * d * (1 + 0.207 * d ^^ 3) / 8;
			immutable zr = C(0.25 * (k * b) ^^ 2, k * tr * b);
			immutable tn = tan(k * t);
			immutable zin = (zr + j(tn)) / (C(1, 0) + j(1) * zr * tn);
			zs = (zin + j(k * (ti + tm))) * zh;
		} else {   // covered by a finger: a closed side branch
			ta = -b * d * d / (1.78 * tanh(1.84 * t / b) + 0.940 + 0.540 * d + 0.285 * d * d);
			zs = j(k * ti - 1 / tan(k * t)) * zh;
		}
		immutable half = Matrix(C(1, 0), j(z0 * k * ta / 2), C(0, 0), C(1, 0));
		return half * Matrix(C(1, 0), C(0, 0), C(1, 0) / zs, C(1, 0)) * half;
	}

	/// input impedance at the acoustic top, moved up by topShift mm
	C zin(double f, const ref Design des, const bool[HOLES] open, double topShift) const {
		immutable w = 2 * PI * f, a = des.bore / 2000, c = des.c, t = des.wall / 1000;
		size_t[] order;
		foreach (i; 0 .. HOLES)
			if (des.holeD[i] > 0) order ~= i;
		order.sort!((p, q) => des.pos[p] < des.pos[q]);
		auto m = Matrix.identity;
		double x = -topShift / 1000;
		foreach (i; order) {
			immutable p = des.pos[i] / 1000;
			m = m * tube(w, p - x, a, c) * hole(w, des.holeD[i] / 2000, a, t, c, open[i]);
			x = p;
		}
		m = m * tube(w, des.tubeLength / 1000 - x, a, c);
		immutable k = w / c;
		immutable zr = C(0.25 * (k * a) ^^ 2, k * END * a) * (RHO * c / (PI * a * a));
		return (m.a * zr + m.b) / (m.c * zr + m.d);
	}

	/// the impedance minimum nearest to f0 (Im Z crosses zero upwards)
	double resonance(double f0, const ref Design des, const bool[HOLES] open, double topShift) const {
		enum POINTS = 160;
		auto g = (double f) => zin(f, des, open, topShift).im;
		double[] fs, v;
		foreach (n; 0 .. POINTS) {
			fs ~= f0 * 0.8 * pow(1.25 / 0.8, n / (POINTS - 1.0));
			v ~= g(fs[$ - 1]);
		}
		double[] roots;
		foreach (n; 0 .. POINTS - 1)
			if (v[n] < 0 && 0 < v[n + 1]) roots ~= findRoot(g, fs[n], fs[n + 1]);
		enforce(roots.length, format("no resonance near %.1f Hz", f0));
		return roots.minElement!(r => abs(log(r / f0)));
	}

	/// top shift (mm) that puts the all-closed note on target
	double tuneTop(const ref Design des, double target) const {
		bool[HOLES] closed;
		return findRoot((double s) => cents(resonance(target, des, closed, s), target), -25.0, 25.0);
	}
}

/// "+4 -3 ..." for values listed bottom hole first
string row(const double[] values, string fmt) {
	string s;
	foreach (n, x; values) s ~= (n ? " " : "") ~ format(fmt, x);
	return s;
}
