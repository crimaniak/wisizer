#!/usr/bin/env rdmd
/**
 * Places the holes with the transfer-matrix model so that every note is
 * exactly in tune, and prints how far that is from the page's positions
 * (the D version of tmm_solve.py; the model is in tmm.d).
 *
 * Usage: rdmd tools/tmm_solve.d designs.json [--tr 0.71] [--lossless]
 *
 * The hole sizes, the bore and the bottom end stay as the page has them; the
 * top is moved to tune the bottom note, then each hole, bottom up, is moved
 * until its note is in tune. A few sweeps settle the small effect of the
 * closed holes above.
 */
import std.getopt : getopt, defaultGetoptPrinter;
import std.numeric : findRoot;
import std.stdio : writeln, writefln, stdout;
import tmm;

enum SWEEPS = 4;

Design solve(const Model model, const ref Design des) {
	auto d = des.dup;
	const fing = fingerings();
	const target = d.freqs;
	foreach (sweep; 0 .. SWEEPS) {
		immutable shift = model.tuneTop(d, target[HOLES]);
		foreach_reverse (i; 0 .. HOLES) {
			if (d.holeD[i] <= 0) continue;
			auto err = (double p) {
				d.pos[i] = p;
				return cents(model.resonance(target[i], d, fing[i], shift), target[i]);
			};
			immutable p0 = d.pos[i];
			d.pos[i] = findRoot(err, p0 - 25, p0 + 25);
		}
	}
	return d;
}

int main(string[] args) {
	Model model;
	auto help = getopt(args,
		"tr", "hole radiation correction / hole radius (default 0.71)", &model.tr,
		"lossless", "leave out the bore wall losses", &model.lossless);
	if (help.helpWanted || args.length != 2) {
		defaultGetoptPrinter("Usage: rdmd tools/tmm_solve.d designs.json [options]", help.options);
		return help.helpWanted ? 0 : 1;
	}
	writeln("exact position minus page position, mm (negative: the hole belongs higher, towards the top)");
	writefln("%-18s holes 6..0 (bottom to top, hole 1 = thumb)", "design");
	foreach (des; loadDesigns(args[1])) {
		const exact = solve(model, des);
		double[] diff;
		foreach_reverse (i; 0 .. HOLES)
			if (des.holeD[i] > 0) diff ~= exact.pos[i] - des.pos[i];
		writefln("%-18s %s", des.name, row(diff, "%+5.1f"));
		stdout.flush();
	}
	return 0;
}
