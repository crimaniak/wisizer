#!/usr/bin/env rdmd
/**
 * Independent check of the page's hole positions with a transfer-matrix model
 * (the D version of tmm_check.py; the model is in tmm.d).
 *
 * Usage: rdmd tools/tmm_check.d designs.json [--tr 0.71] [--lossless]
 * (designs.json from: node tools/export-designs.js > designs.json)
 *
 * The window or embouchure is not modelled (it is the length the page adds
 * above the opening), so the top is first moved until the bottom note (all
 * holes closed) is in tune, as a maker trims the length; the other notes are
 * then reported in cents from their targets.
 */
import std.getopt : getopt, defaultGetoptPrinter;
import std.stdio : writeln, writefln;
import tmm;

int main(string[] args) {
	Model model;
	auto help = getopt(args,
		"tr", "hole radiation correction / hole radius (default 0.71)", &model.tr,
		"lossless", "leave out the bore wall losses", &model.lossless);
	if (help.helpWanted || args.length != 2) {
		defaultGetoptPrinter("Usage: rdmd tools/tmm_check.d designs.json [options]", help.options);
		return help.helpWanted ? 0 : 1;
	}
	const fing = fingerings();
	writeln("cents from target; bottom note as calculated, top shift that tunes it, then holes with it tuned");
	writefln("%-18s %6s %7s   holes 6..0 (bottom to top, hole 1 = thumb)", "design", "bottom", "shift");
	foreach (des; loadDesigns(args[1])) {
		const target = des.freqs;
		immutable shift = model.tuneTop(des, target[HOLES]);
		immutable untuned = cents(model.resonance(target[HOLES], des, fing[HOLES], 0), target[HOLES]);
		double[] devs;
		foreach_reverse (i; 0 .. HOLES)
			if (des.holeD[i] > 0) devs ~= cents(model.resonance(target[i], des, fing[i], shift), target[i]);
		writefln("%-18s %+6.0f %+6.1fmm   %s", des.name, untuned, shift, row(devs, "%+4.0f"));
	}
	return 0;
}
