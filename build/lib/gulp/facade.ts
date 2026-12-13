/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Single entry-point for all gulp-related modules used in `./build`.
// All files under `./build` must import gulp and any `gulp-*` plugin from
// this facade rather than from the underlying packages directly. This is
// enforced by the `local/code-no-direct-gulp-import` ESLint rule.
// This allows us to keep track of the gulp plugins we actually use.

/* eslint-disable local/code-no-direct-gulp-import */

import filter_ from 'gulp-filter';
import minimatch from 'minimatch';
import path from 'path';
import { Transform } from 'stream';
import File from 'vinyl';
import rename_ from 'gulp-rename';
import replace_ from 'gulp-replace';
import plumber_ from 'gulp-plumber';
import sourcemaps_ from 'gulp-sourcemaps';
import flatmap_ from 'gulp-flatmap';
import gunzip_ from 'gulp-gunzip';
import gzip_ from 'gulp-gzip';
import jsonEditor_ from 'gulp-json-editor';
import azureStorage_ from 'gulp-azure-storage';
import bom_ from 'gulp-bom';
import buffer_ from 'gulp-buffer';
import vinylZip_ from '@vscode/gulp-vinyl-zip';
import g from 'gulp';

/**
 * gulp-filter, with glob patterns compiled once rather than for every file. Matches like gulp-filter does, which
 * applies the patterns in order: a pattern adds a matching file and a negated pattern removes it.
 */
export function filter(pattern: string | string[] | filter_.FileFunction, options?: filter_.Options): filter_.Filter {
	return filter_(typeof pattern === 'function' ? pattern : compileFilterPattern(pattern, options), options);
}

function compileFilterPattern(pattern: string | readonly string[], options: minimatch.IOptions = {}): filter_.FileFunction {
	const matchers = (typeof pattern === 'string' ? [pattern] : pattern).map(glob => {
		const negated = glob[0] === '!';
		return { negated, matcher: new minimatch.Minimatch(negated ? glob.slice(1) : glob, options) };
	});
	return (file: File) => {
		let relativePath = path.relative(file.cwd, file.path);
		if (/^\.\.[\\/]/.test(relativePath)) {
			relativePath = path.resolve(relativePath);
		}
		let matched = false;
		for (const { negated, matcher } of matchers) {
			if (matched === negated && matcher.match(relativePath)) {
				matched = !negated;
			}
		}
		return matched;
	};
}

export type { FileFunction } from 'gulp-filter';
export const rename = rename_;
export const replace = replace_;
export const plumber = plumber_;
export const sourcemaps = sourcemaps_;
export const flatmap = flatmap_;
export const gunzip = gunzip_;
export const gzip = gzip_;
export const jsonEditor = jsonEditor_;

/**
 * Merge every JSON file in the stream into one file named `options.fileName`.
 * Replaces the unmaintained `gulp-merge-json` package: deep-merges objects and
 * optionally concatenates arrays.
 */
export function mergeJson(options: {
	fileName: string;
	jsonSpace?: string | number;
	concatArrays?: boolean;
	/**
	 * Transform one parsed file before it is merged; `undefined` drops it.
	 * The shape is caller-defined JSON, so the callback stays untyped (`any`),
	 * matching the `gulp-merge-json` API this replaces.
	 */
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	edit?: (parsedJson: any, file: File) => any;
}): NodeJS.ReadWriteStream {
	const merged: Record<string, unknown> = {};

	const mergeInto = (target: Record<string, unknown>, source: Record<string, unknown>): void => {
		for (const key of Object.keys(source)) {
			const value = source[key];
			if (Array.isArray(value)) {
				if (options.concatArrays && Array.isArray(target[key])) {
					target[key] = (target[key] as unknown[]).concat(value);
				} else {
					target[key] = value;
				}
			} else if (value !== null && typeof value === 'object') {
				const current = target[key];
				if (current === null || typeof current !== 'object' || Array.isArray(current)) {
					target[key] = {};
				}
				mergeInto(target[key] as Record<string, unknown>, value as Record<string, unknown>);
			} else {
				target[key] = value;
			}
		}
	};

	return new Transform({
		objectMode: true,
		transform(file: File, _encoding, callback) {
			try {
				const parsed = JSON.parse(file.contents!.toString('utf8')) as unknown;
				const edited = options.edit ? options.edit(parsed, file) : parsed;
				if (edited !== undefined && edited !== null) {
					mergeInto(merged, edited as Record<string, unknown>);
				}
				callback();
			} catch (error) {
				callback(error as Error);
			}
		},
		flush(callback) {
			this.push(new File({
				path: options.fileName,
				contents: Buffer.from(JSON.stringify(merged, null, options.jsonSpace ?? 2)),
			}));
			callback();
		},
	});
}

export const azureStorage = azureStorage_;
export const bom = bom_;
export const buffer = buffer_;
export const vinylZip = vinylZip_;

/**
 * Buffer every file and emit them in sorted order. Stands in for `gulp-sort`
 * (an unmaintained plugin) so NLS metadata generation stays deterministic.
 */
export function sort(comparator: (a: File, b: File) => number = (a, b) => a.path.localeCompare(b.path)): NodeJS.ReadWriteStream {
	const files: File[] = [];
	return new Transform({
		objectMode: true,
		transform(file: File, _encoding, callback) {
			files.push(file);
			callback();
		},
		flush(callback) {
			for (const file of files.sort(comparator)) {
				this.push(file);
			}
			callback();
		},
	});
}

export const gulp = {
	// Import task, sequence and parallel from "../lib/task"!
	src: g.src,
	dest: g.dest
};
