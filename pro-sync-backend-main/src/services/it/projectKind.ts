/**
 * IT projects come in two kinds, both stored in `itprojects` and both worked on as IT tasks (`ittasks`):
 *   - "support"     IT Support: hardware, network, servers, access, general IT help (the default for every existing project)
 *   - "development" Development: ProSync / app / software development projects
 * A project without the field counts as support, so older data needs no migration.
 */
export type ProjectKind = "support" | "development";

export const normalizeKind = (v: unknown): ProjectKind => (String(v ?? "").trim().toLowerCase() === "development" ? "development" : "support");

/** Mongo filter for a kind; any other value (or none) returns {} = every kind. */
export function kindFilter(kind: unknown): Record<string, any> {
    const k = String(kind ?? "").trim().toLowerCase();
    if (k === "development") return { projectKind: "development" };
    if (k === "support") return { projectKind: { $ne: "development" } };
    return {};
}
