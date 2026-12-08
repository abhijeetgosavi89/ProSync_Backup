/**
 * Reports leave IT work out unless asked ("Include IT work" switch → includeIT=1).
 *
 * IT tasks are normal Task documents with `domain: "it"`. Instead of editing every report query, report
 * requests run inside a small async scope (reportScopeMiddleware, mounted on /report, /quality/employees and
 * /analytics). While that scope says "exclude IT", read queries on the Task model get `domain ≠ "it"` added.
 *
 *  - Only reads are scoped (find / findOne / count / distinct / aggregate) — never updates or deletes.
 *  - A query that already mentions `domain` is left alone.
 *  - `domain ≠ "it"` matches documents without the field, so every existing task (no domain) is still
 *    counted: report numbers stay exactly as they are until IT tasks exist.
 */
import { AsyncLocalStorage } from "async_hooks";
import type { NextFunction, Request, Response } from "express";
import type { Schema } from "mongoose";

const store = new AsyncLocalStorage<{ excludeIT: boolean }>();

export const truthy = (v: unknown) => v === true || v === 1 || v === "1" || v === "true" || v === "yes";

/** Express middleware: reads includeIT from the query string or JSON body. */
export function reportScopeMiddleware(req: Request, _res: Response, next: NextFunction) {
    const include = truthy((req.query as any)?.includeIT) || truthy((req.body as any)?.includeIT);
    store.run({ excludeIT: !include }, () => next());
}

/** Run `fn` with IT excluded or included (scripts, digests, tests). */
export const withReportScope = <T>(excludeIT: boolean, fn: () => T): T => store.run({ excludeIT }, fn);

export const excludeITNow = () => store.getStore()?.excludeIT === true;

export const IT_FILTER = { domain: { $ne: "it" } };

const mentionsDomain = (x: unknown) => JSON.stringify(x ?? null).includes('"domain"');

/** Pipeline with the IT filter first (pure — unit tested). */
export function scopePipeline(pipeline: any[]): any[] {
    if (!Array.isArray(pipeline)) return pipeline;
    const first = pipeline[0] || {};
    if (first.$geoNear || first.$search || first.$searchMeta || first.$vectorSearch) return pipeline;
    if (mentionsDomain(pipeline)) return pipeline;
    return [{ $match: { ...IT_FILTER } }, ...pipeline];
}

/** Should a find-style filter get the IT filter? (pure — unit tested) */
export const needsFilter = (filter: unknown) => !mentionsDomain(filter);

/** Adds the hooks to a schema (Task). */
export function applyDomainScope(schema: Schema) {
    const onQuery = function (this: any) {
        if (!excludeITNow()) return;
        if (needsFilter(this.getFilter())) this.where(IT_FILTER);
    };
    schema.pre(["find", "findOne", "countDocuments", "distinct"] as any, onQuery);
    schema.pre("aggregate", function (this: any) {
        if (!excludeITNow()) return;
        const p = this.pipeline();
        const scoped = scopePipeline(p);
        if (scoped !== p) p.unshift(scoped[0]);
    });
}
